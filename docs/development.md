# 開発ガイド

slimechan3 の開発・リリースを行う人向けの文書。利用方法と設定値の説明は
[README](../README.md) を参照。

## 開発環境のセットアップ

Node.js 24（CI・コンテナイメージと同じ版）を使う。VS Code の Dev Container
（`.devcontainer/`）も用意している。

```bash
npm ci
cp .env.sample .env.local
npm run dev
```

`.env.local` には少なくとも `SCHEDULE_XLSX_URL` を設定し、`http://localhost:3000` を開く。
`.env.sample` の初期値は Docker 向けなので、次の 2 つも変更する。

- `NODECG_URL`: `http://localhost:9090` にする。Dev Container からホストの NodeCG に
  接続する場合は `http://host.docker.internal:9090` のままにする。
- `VOTE_OVERRIDE_FILE`: 行を削除する。既定の `.data/vote-overrides.json` に保存される。

投票〆の書き戻しを試す場合は、リポジトリ直下の `secrets/service-account.json` に鍵を置く
（手順は README を参照）。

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

CI（`.github/workflows/ci.yml`）は `format:check`・`lint`・`typecheck`・`test`・`build` を
順に実行し、standalone 版を Actions のアーティファクト `slimechan3-standalone` として
保存する。アーティファクトは保持期限で消えるため、本番運用には Release の zip を使う。

## アーキテクチャ

Next.js（App Router）で構成する。

- **スプレッドシート**: サーバーサイドで公開 xlsx を取得・解析し、`pk`（tracker run の
  主キー）をキーに各シート（schedule / 投票 / ゲームごとのメモ / タイマータイミング /
  解説 / 走者Discord …）を集約する。
- **NodeCG**: サーバーから socket.io（v4）で接続する。現在のゲームの判定に使うのは
  `current-run` replicant の `pk` のみで、次・次の次のゲームの順序は xlsx 側を正として
  算出する。
- **クライアント**: ゲーム情報（`/api/games`）を SWR でポーリングする。NodeCG のゲーム
  切り替えは SSE（`/api/pointer/stream`）で即時受信し、不通時は `/api/pointer` の
  低頻度ポーリングにフォールバックする。
- **投票の進捗**: 投票項目は 1 ゲームに複数ありえ、それぞれ Tracker の bid に対応する。
  説明・目標金額・現在額・受付状態を Tracker API から約 7 秒間隔で取得する。開始前に
  〆ることがあるため、次・次の次のゲームの分も取得する。
- **投票〆**: 即時に表示するためサーバーのローカルファイル（`VOTE_OVERRIDE_FILE`）に
  保存し、続けてサーバーからサービスアカウントでスプレッドシートへ書き戻す。表示では
  ローカルの状態をシートの「投票〆た」より優先し、書き戻しに失敗してもローカルの状態は
  保持する。

## 開発上の制約

### 秘密情報

- スプレッドシートの URL は**サーバー専用の環境変数**で渡し、リポジトリにもクライアント
  バンドルにも露出させない。`NEXT_PUBLIC_` を付けない。
- `.env` と `secrets/` はコミットしない（`.gitignore` と `.dockerignore` に登録済み）。
  サービスアカウントの鍵はイメージにも含めず、実行時にマウントする。
- テスト用の fixture には実データ・実 URL を含めない。`src/test/fixtures/sample.xlsx` は
  `node scripts/make-fixture.mjs` で架空のデータから生成する。

### スプレッドシート

- イベント中に値の変更や行の追加が起こりうるため、**行番号に依存しない**。毎回全件を
  再解析し、`pk` で突き合わせる。
- シート名と見出しは `src/lib/xlsx/sheets.ts` の定数で管理する。「投票」シートは読み取りと
  書き戻しで同じ列を見るため、両方から同じ定数を参照し、片方だけを変えられるようにしない。
- 書き戻しでは該当の「投票〆た」**1 セルのみ**を更新し、ほかのセルには触れない。

### ビルドと配布

- `next.config.mjs` の `serverExternalPackages` から `socket.io-client` を外さない。
  バンドルすると WebSocket の送信に失敗し、接続中のまま `current-run` を取得できなくなる。
- standalone 版では `.next/static` と `public` を **standalone の中に**配置する必要がある
  （`scripts/assemble-dist.sh` が行う）。
- `deploy/start.cmd` は ASCII 文字だけで書く（cmd.exe で文字化けすることがあるため）。
- コンテナ内の待受ポートは 3000 に固定し、`.env` の `PORT` はホスト側の公開ポートとして
  使う。
- `production.yaml` のプロジェクト名 `slimechan3` を変えない。変えると、更新時に旧版の
  コンテナが置き換わらず、volume も引き継がれない。

### 画面

- 平常時に色を付けるのは「今」だけにする。橙・赤は、NodeCG 未接続やデータ取得失敗などの
  異常時にだけ使う。
- 書体は BIZ UDPゴシック（本文）と B612（時刻・数字）。どちらも OFL で、オフラインでも
  使えるようビルドに同梱する。

## 本番構成での動作確認

### standalone 版

`npm run build` 後、組み立てスクリプトで Release の zip と同じ構成を作れる。

```bash
npm run build
sh scripts/assemble-dist.sh dist
```

`dist/` に `.env` を作成し、起動する。

```bash
cd dist && sh start.sh
```

起動スクリプトは、Next.js 内部由来の無害な非推奨警告（DEP0169 / `url.parse()`）を抑止して
`node server.js` を実行する。直接 `node server.js` を実行しても動作は同じ。

### Docker 版

| ファイル          | 用途                                                           |
| ----------------- | -------------------------------------------------------------- |
| `compose.yaml`    | 開発用。リポジトリのディレクトリでイメージをビルドして起動する |
| `production.yaml` | 本番用。ビルド済みイメージを `ghcr.io` から取得して起動する    |

どちらも同じフォルダの `.env` を読み込む。

```bash
cp .env.sample .env
docker compose up -d --build
```

- ホストで動く NodeCG へは `host.docker.internal` で到達する。compose に `host-gateway` を
  設定しているので Linux でも解決できる。
- 投票〆の状態は volume（`slimechan3-data`、コンテナ内は `/app/data`）に保存する。
- イメージは standalone 出力をマルチステージビルドした最小構成（linux/amd64）。

## リリース

リリース用ワークフロー（`.github/workflows/release.yml`）が、テスト後に次を行う。

- コンテナイメージをビルドし、`ghcr.io/rtainjapan/slimechan3:<版>` に push
  （正式版のみ `latest` タグも更新）
- GitHub Release を作成し、次の 2 つの zip を添付

| 添付ファイル                   | 中身                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `slimechan3-vX.Y.Z.zip`        | standalone 版。展開して `start.cmd` / `start.sh` で起動                            |
| `slimechan3-docker-vX.Y.Z.zip` | Docker 版。その版のイメージに固定した `production.yaml`、`.env.sample`、`secrets/` |

起動方法は次の 2 通り。

- **GUI から**: Actions → `Release` → `Run workflow` で、ブランチと `version`
  （semver。例: `1.0.0`、プレリリースは `1.1.0-rc.1`）を入力して実行する。
  選択したブランチの最新コミットに `v1.0.0` タグが作成される。
- **タグの push で**:

  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```

補足:

- バージョンは `v` の有無どちらでも可。semver でない値はエラーで停止する。
- GUI 実行時に同名タグが既に存在する場合は、上書きせずエラーで停止する。
- `-rc.1` などハイフン付きの版は Pre-release として公開される。
- リリースノートは前回リリースからの変更（PR / コミット）から自動生成される。
- GUI の `Run workflow` ボタンは、ワークフローがデフォルトブランチ（main）に
  存在する場合のみ表示される。

### ghcr.io のパッケージの公開設定

ghcr.io のパッケージは、組織リポジトリから初めて push した時点では **非公開
（private）** になることが多い。非公開のままだと、利用者の PC で事前に
`docker login ghcr.io`（`read:packages` 権限のトークン）が必要になる。
ログイン不要にする場合は、初回リリース後に GitHub の組織の Packages →
`slimechan3` → Package settings で公開範囲を Public に変更する。
