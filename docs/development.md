# 開発ガイド

slimechan3の開発・リリースを行う人向けの文書。利用方法と設定値の説明は[README](../README.md)を参照。

## 開発環境のセットアップ

Node.js 24（CI・コンテナイメージと同じ版）を使う。VS CodeのDev Container（`.devcontainer/`）も用意している。

```bash
npm ci
cp .env.sample .env.local
npm run dev
```

`.env.local`には少なくとも`SCHEDULE_XLSX_URL`を設定し、`http://localhost:3000`を開く。`.env.sample`の初期値はDocker向けなので、次の2つも変更する。

- `NODECG_URL`: `http://localhost:9090`にする。Dev ContainerからホストのNodeCGに接続する場合は`http://host.docker.internal:9090`のままにする。
- `VOTE_OVERRIDE_FILE`: 行を削除する。既定の`.data/vote-overrides.json`に保存される。

投票〆の書き戻しを試す場合は、リポジトリ直下の`secrets/service-account.json`に鍵を置く（手順はREADMEを参照）。

## スクリプト

| コマンド                          | 内容                               |
| --------------------------------- | ---------------------------------- |
| `npm run dev`                     | 開発サーバー                       |
| `npm run build`                   | 本番ビルド（`output: standalone`） |
| `npm start`                       | 本番起動                           |
| `npm run lint`                    | ESLint                             |
| `npm run format` / `format:check` | Prettier                           |
| `npm run typecheck`               | 型チェック                         |
| `npm test`                        | Vitest                             |

CI（`.github/workflows/ci.yml`）は`format:check`・`lint`・`typecheck`・`test`・`build`を順に実行し、standalone版をActionsのアーティファクト`slimechan3-standalone`として保存する。アーティファクトは保持期限で消えるため、本番運用にはReleaseのzipを使う。

## アーキテクチャ

Next.js（App Router）で構成する。

- **スプレッドシート**: サーバーサイドで公開xlsxを取得・解析し、`pk`（tracker runの主キー）をキーに各シート（schedule / 投票 / ゲームごとのメモ / タイマータイミング / 解説 / 走者Discord …）を集約する。
- **NodeCG**: サーバーからsocket.io（v4）で接続する。現在のゲームの判定に使うのは`current-run` replicantの`pk`のみで、次・次の次のゲームの順序はxlsx側を正として算出する。
- **クライアント**: ゲーム情報（`/api/games`）をSWRでポーリングする。NodeCGのゲーム切り替えはSSE（`/api/pointer/stream`）で即時受信し、不通時は`/api/pointer`の低頻度ポーリングにフォールバックする。
- **投票の進捗**: 投票項目は1ゲームに複数ありえ、それぞれTrackerのbidに対応する。説明・目標金額・現在額・受付状態をTracker APIから約7秒間隔で取得する。開始前に〆ることがあるため、次・次の次のゲームの分も取得する。
- **投票〆**: 即時に表示するためサーバーのローカルファイル（`VOTE_OVERRIDE_FILE`）に保存し、続けてサーバーからサービスアカウントでスプレッドシートへ書き戻し、Trackerの受付状態も切り替える（それぞれ設定時のみ）。表示ではローカルの状態をシートの「投票〆た」より優先し、どちらかに失敗してもローカルの状態は保持する。

## 開発上の制約

### 秘密情報

- スプレッドシートのURLは**サーバー専用の環境変数**で渡し、リポジトリにもクライアントバンドルにも露出させない。`NEXT_PUBLIC_`を付けない。
- `.env`と`secrets/`はコミットしない（`.gitignore`と`.dockerignore`に登録済み）。サービスアカウントの鍵はイメージにも含めず、実行時にマウントする。
- テスト用のfixtureには実データ・実URLを含めない。`src/test/fixtures/sample.xlsx`は`node scripts/make-fixture.mjs`で架空のデータから生成する。

### スプレッドシート

- イベント中に値の変更や行の追加が起こりうるため、**行番号に依存しない**。毎回全件を再解析し、`pk`で突き合わせる。
- シート名と見出しは`src/lib/xlsx/sheets.ts`の定数で管理する。「投票」シートは読み取りと書き戻しで同じ列を見るため、両方から同じ定数を参照し、片方だけを変えられるようにしない。
- 書き戻しでは該当の「投票〆た」**1セルのみ**を更新し、ほかのセルには触れない。
- 非表示の行も読み取りの対象にする（`sheet_to_json`の`skipHidden`を有効にしない）。運用中に、終わったゲームの行をシート側で非表示にするため。

### Trackerへの書き込み

- 変更するのはbidの`state`だけで、`OPENED`と`CLOSED`の間でのみ切り替える。`HIDDEN`の投票を`CLOSED`にすると公開されてしまうため、触らない。
- 対象はスプレッドシートに載っている投票だけにする。slimechan3にはログインが無く、任意のbid idを受け付けるとイベント外の投票まで変更できてしまう。
- Trackerは200を返しても状態を変えないことがあるので、成否は応答の`state`で判断する。

### ビルドと配布

- `next.config.mjs`の`serverExternalPackages`から`socket.io-client`を外さない。バンドルするとWebSocketの送信に失敗し、接続中のまま`current-run`を取得できなくなる。
- standalone版では`.next/static`と`public`を**standaloneの中に**配置する必要がある（`scripts/assemble-dist.sh`が行う）。
- `deploy/start.cmd`はASCII文字だけで書く（cmd.exeで文字化けすることがあるため）。
- コンテナ内の待受ポートは3000に固定し、`.env`の`PORT`はホスト側の公開ポートとして使う。
- `production.yaml`のプロジェクト名`slimechan3`を変えない。変えると、更新時に旧版のコンテナが置き換わらず、volumeも引き継がれない。

### 画面

- 平常時に色を付けるのは「今」だけにする。橙・赤は、NodeCG未接続やデータ取得失敗などの異常時にだけ使う。
- 書体はBIZ UDPゴシック（本文）とB612（時刻・数字）。どちらもOFLで、オフラインでも使えるようビルドに同梱する。

## 本番構成での動作確認

### standalone版

`npm run build`後、組み立てスクリプトでReleaseのzipと同じ構成を作れる。

```bash
npm run build
sh scripts/assemble-dist.sh dist
```

`dist/`に`.env`を作成し、起動する。

```bash
cd dist && sh start.sh
```

起動スクリプトは、Next.js内部由来の無害な非推奨警告（DEP0169 / `url.parse()`）を抑止して`node server.js`を実行する。直接`node server.js`を実行しても動作は同じ。

### Docker版

| ファイル          | 用途                                                           |
| ----------------- | -------------------------------------------------------------- |
| `compose.yaml`    | 開発用。リポジトリのディレクトリでイメージをビルドして起動する |
| `production.yaml` | 本番用。ビルド済みイメージを`ghcr.io`から取得して起動する      |

どちらも同じフォルダの`.env`を読み込む。

```bash
cp .env.sample .env
docker compose up -d --build
```

- ホストで動くNodeCGへは`host.docker.internal`で到達する。composeに`host-gateway`を設定しているのでLinuxでも解決できる。
- 投票〆の状態はvolume（`slimechan3-data`、コンテナ内は`/app/data`）に保存する。
- イメージはstandalone出力をマルチステージビルドした最小構成（linux/amd64）。

## リリース

リリース用ワークフロー（`.github/workflows/release.yml`）が、テスト後に次を行う。

- コンテナイメージをビルドし、`ghcr.io/rtainjapan/slimechan3:<版>`にpush（正式版のみ`latest`タグも更新）
- GitHub Releaseを作成し、次の2つのzipを添付

| 添付ファイル                   | 中身                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------- |
| `slimechan3-vX.Y.Z.zip`        | standalone版。展開して`start.cmd` / `start.sh`で起動                             |
| `slimechan3-docker-vX.Y.Z.zip` | Docker版。その版のイメージに固定した`production.yaml`、`.env.sample`、`secrets/` |

起動方法は次の2通り。

- **GUIから**: Actions → `Release` → `Run workflow`で、ブランチと`version`（semver。例: `1.0.0`、プレリリースは`1.1.0-rc.1`）を入力して実行する。選択したブランチの最新コミットに`v1.0.0`タグが作成される。
- **タグのpushで**:

  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```

補足:

- バージョンは`v`の有無どちらでも可。semverでない値はエラーで停止する。
- GUI実行時に同名タグが既に存在する場合は、上書きせずエラーで停止する。
- `-rc.1`などハイフン付きの版はPre-releaseとして公開される。
- リリースノートは前回リリースからの変更（PR / コミット）から自動生成される。
- GUIの`Run workflow`ボタンは、ワークフローがデフォルトブランチ（main）に存在する場合のみ表示される。

### ghcr.ioのパッケージの公開設定

ghcr.ioのパッケージは、組織リポジトリから初めてpushした時点では**非公開**（private）になることが多い。非公開のままだと、利用者のPCで事前に`docker login ghcr.io`（`read:packages`権限のトークン）が必要になる。ログイン不要にする場合は、初回リリース後にGitHubの組織のPackages → `slimechan3` → Package settingsで公開範囲をPublicに変更する。
