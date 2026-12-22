# slimechan3

RTA in Japan の配信席で、**今のゲーム / 次のゲーム / 次の次のゲーム**の情報を一画面に
集約表示するビューア（Next.js / App Router）。

イベント用スプレッドシートは情報がシートを横断して記載されており、確認のたびに
シートを行き来する必要がある。slimechan3 はそれらを `pk`（tracker run の主キー）で
突き合わせて 1 画面にまとめる。「現在どのゲームか」は同 PC で動く NodeCG（bundle
`rtainjapan-layouts`）の `current-run` replicant から取得する。

## アーキテクチャ

- **サーバーサイド**で公開スプレッドシート（xlsx）を取得・解析し、`pk` をキーに
  各シート（schedule / 投票 / ゲームごとのメモ / タイマータイミング / 解説 / 走者Discord …）を
  集約する。スプレッドシートはイベント中に値変更・行追加が起こりうるため、
  **行番号に依存せず毎回全件を再解析**して `pk` で突き合わせる。
- **NodeCG** へは socket.io（v4）でサーバーから接続し、`current-run` の `pk` のみを取得する。
  next / next-next の順序は xlsx 側を正として算出する。
- クライアントはゲーム情報（`/api/games`）を SWR でポーリングし、NodeCG の
  ゲーム切り替えは SSE（`/api/pointer/stream`）で即時受信する（不通時は
  `/api/pointer` の低頻度ポーリングにフォールバック）。
- スプレッドシート URL は**サーバー専用の環境変数**で渡し、リポジトリにもクライアント
  バンドルにも露出させない。

## セットアップ

```bash
npm ci
cp .env.sample .env.local   # SCHEDULE_XLSX_URL などを設定（ローカル開発は NODECG_URL を localhost に）
npm run dev                 # http://localhost:3000
```

主な環境変数（詳細は `.env.sample`）:

| 変数                 | 説明                                               |
| -------------------- | -------------------------------------------------- |
| `SCHEDULE_XLSX_URL`  | 公開スプレッドシート(xlsx)の URL。**サーバー専用** |
| `NODECG_URL`         | NodeCG の URL（既定 `http://localhost:9090`）      |
| `NODECG_BUNDLE`      | NodeCG bundle 名（既定 `rtainjapan-layouts`）      |
| `NODECG_TOKEN`       | NodeCG ログインセキュリティ有効時のみ              |
| `XLSX_POLL_MS`       | xlsx 再取得間隔（ミリ秒、既定 60000）              |
| `TRACKER_API_BASE`   | 投票進捗を取得する Tracker のベース URL            |
| `BID_CACHE_MS`       | bid 進捗のサーバー側キャッシュ（既定 7000）        |
| `VOTE_OVERRIDE_FILE` | 投票〆トグルの永続ファイルパス                     |
| `PORT`               | 待ち受けポート（既定 3000）                        |

### 投票項目（投票）

- 投票項目は 1 ゲームに複数ありうる。各項目は Tracker の bid に対応する。
- 進捗（説明・目標金額・現在額・受付状態）は Tracker API から ~7 秒間隔で取得し、
  現在/次/次の次のゲームに表示する（開始前に〆ることがあるため次以降も表示）。
- 「投票〆」チェックは配信席以外からも確認できるよう、**スプレッドシートの
  「投票〆た」セルへ書き戻す**。書き込みは slimechan3 のサーバーが
  **サービスアカウント**で行い、該当の **1 セルのみ**を更新する（他セルには触れない）。
  画面をどの URL・ポートで開いても書き戻せ、ブラウザ側の Google ログインも不要。
- 表示の即時性のためローカルにも override を持つ（`VOTE_OVERRIDE_FILE`、Docker は
  `/app/data`）。シートの「投票〆た」を初期値とし、トグルが優先される。
- 書き戻しに失敗した場合（共有設定の漏れなど）は画面下に警告を出し、
  ローカルの状態は保持する。

#### 書き戻しのセットアップ

1. Google Cloud のプロジェクトで **Google Sheets API** を有効にする。
2. **サービスアカウント**を作成し、「鍵」→「鍵を追加」→「新しい鍵を作成」→ JSON で
   鍵ファイルをダウンロードする。
3. 対象のスプレッドシートを、サービスアカウントのメールアドレス
   （`xxx@<project>.iam.gserviceaccount.com`）に **編集者** として共有する。
4. 鍵ファイルを `secrets/service-account.json` に置き、`.env` に編集可能な
   `EDIT_SPREADSHEET_ID`（公開 xlsx の URL とは別物）を設定する。
   両方そろったときだけ書き戻しが有効になる。
   - standalone 版: 展開したフォルダの `secrets/` に置く
   - Docker 版: `production.yaml`（開発時は `compose.yaml`）と同じ場所の `secrets/` に置く
     （コンテナに読み取り専用でマウントされる）
   - 場所を変える場合は `GOOGLE_SERVICE_ACCOUNT_KEY_FILE`、ファイルを置けない場合は
     鍵 JSON を 1 行にして `GOOGLE_SERVICE_ACCOUNT_KEY` で直接指定できる

鍵はパスワードと同じ扱いにする。`secrets/` は `.gitignore` と `.dockerignore` に入れてあり、
リポジトリにもイメージにも含まれない。シートの編集履歴にはサービスアカウント名で記録される。

## Docker での起動

用途に応じて 2 つの定義を使い分ける。どちらも同じフォルダの `.env` を読み込む
（`.env` はコミットせず、テンプレートとして `.env.sample` をコミットしている）。

| ファイル          | 用途                                                           |
| ----------------- | -------------------------------------------------------------- |
| `compose.yaml`    | 開発用。リポジトリのディレクトリでイメージをビルドして起動する |
| `production.yaml` | 本番用。ビルド済みイメージを `ghcr.io` から取得して起動する    |

```bash
cp .env.sample .env   # 値を設定

# 開発用（リポジトリでビルド）
docker compose up -d --build

# 本番用（ghcr.io のイメージを取得）
docker compose -f production.yaml up -d
```

- ブラウザで `http://localhost:3000` を開く。ポートを変える場合は `.env` の
  `PORT` を変更する（ホスト側の公開ポートになる。コンテナ内は 3000 固定）。
- 同 PC（ホスト）で動く NodeCG へは `host.docker.internal` で到達する
  （`.env` の `NODECG_URL=http://host.docker.internal:9090`）。compose は
  `host-gateway` を設定済みなので Linux でも解決できる。
- 投票〆トグルの状態は volume（`slimechan3-data`）に保存され、再起動・更新後も残る。
- イメージは Next.js の `output: "standalone"` をマルチステージビルドした
  最小構成（linux/amd64）。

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

## 配信 PC での起動

GitHub の **Releases** に添付された `slimechan3-vX.Y.Z.zip`（推奨）、または
Actions の `slimechan3-standalone` アーティファクトは、**展開してそのまま実行できる構成**
になっている。Actions のアーティファクトは保持期限で消えるため、本番運用には Release の
zip を使う。

1. Releases から `slimechan3-vX.Y.Z.zip` をダウンロードし、任意の場所に展開する
2. 展開先で `.env.sample` をコピーして `.env` を作成し、値を設定する（最低限 `SCHEDULE_XLSX_URL`）
3. 同梱の起動スクリプトで起動し、ブラウザで `http://localhost:3000` を開く
   - Windows: `start.cmd`
   - macOS / Linux: `sh start.sh`

```bash
cd <展開先>
cp .env.sample .env   # 値を設定
sh start.sh
```

- 起動スクリプトは Next.js 内部由来の無害な非推奨警告（DEP0169 / `url.parse()`）を
  抑止して `node server.js` を実行する。直接 `node server.js` でも動作は同じ
  （警告が表示されるだけ）。
- `.env` は展開先直下（`server.js` と同じ場所）に置けば自動で読み込まれる。
- ただし待受ポートだけは `.env` では変わらない。変更する場合は
  `PORT=3001 sh start.sh` のように環境変数で指定する
  （`NODE_OPTIONS` も同様に `.env` では効かない）。
- 同梱の `START.md` にも同じ手順を記載している。

### 手元でビルドする場合

`npm run build` 後、組み立てスクリプトで同じ構成を作れる
（`.next/static` と `public` は **standalone の中に** 配置する必要があるため）:

```bash
npm run build
sh scripts/assemble-dist.sh dist
cd dist && sh start.sh
```

## リリース

リリース用ワークフロー（`.github/workflows/release.yml`）が、テスト後に次を行う。

- コンテナイメージをビルドし、`ghcr.io/rtainjapan/slimechan3:<版>` に push
  （正式版のみ `latest` タグも更新）
- GitHub Release を作成し、次の 2 つの zip を添付

| 添付ファイル                   | 中身                                                                     |
| ------------------------------ | ------------------------------------------------------------------------ |
| `slimechan3-vX.Y.Z.zip`        | standalone 版。展開して `start.cmd` / `start.sh` で起動                  |
| `slimechan3-docker-vX.Y.Z.zip` | Docker 版。その版のイメージに固定した `production.yaml` と `.env.sample` |

起動方法は次の 2 通り。

- **GUI から**: Actions → `Release` → `Run workflow` で、ブランチと `version`
  （semver。例: `1.0.0`、プレリリースは `1.1.0-rc.1`）を入力して実行。
  選択したブランチの最新コミットに `v1.0.0` タグが作成される。
- **タグの push で**:

  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```

補足:

- バージョンは `v` の有無どちらでも可。semver でない値はエラーで停止する。
- GUI 実行時に同名タグが既に存在する場合は上書きせずエラーで停止する。
- `-rc.1` などハイフン付きの版は Pre-release として公開される。
- リリースノートは前回リリースからの変更（PR / コミット）から自動生成される。
- GUI の `Run workflow` ボタンは、ワークフローがデフォルトブランチ（main）に
  存在する場合のみ表示される。

### Docker 版の利用と更新

```bash
# slimechan3-docker-vX.Y.Z.zip を展開したフォルダで
cp .env.sample .env                      # 初回のみ。値を設定
docker compose -f production.yaml up -d
```

新しい版に更新するときは、新しい版のフォルダへ既存の `.env` をコピーし、
同じコマンドを実行する。`production.yaml` はプロジェクト名を `slimechan3` に
固定しているため、フォルダが変わっても旧版のコンテナが新版に置き換わり、
保存データ（volume）も引き継がれる。

### ghcr.io のパッケージの公開設定

ghcr.io のパッケージは、組織リポジトリから初めて push した時点では **非公開
（private）** になることが多い。非公開のままだと、取得する PC で事前に
`docker login ghcr.io`（`read:packages` 権限のトークン）が必要になる。
ログイン不要にする場合は、初回リリース後に GitHub の組織の Packages →
`slimechan3` → Package settings で公開範囲を Public に変更する。

## 画面

- メニューバー: 時計、**NodeCG連動 ON/OFF**（OFF 時は手動でゲームを選択）、シートの取得状態
  （マウスオーバーで最終取得時刻）、**ボランティア時間割**、**ゲーム一覧**、テーマ切替。
- 左 = **進行表**: 進行イベント（CM・配信枠の立て直しなど）とゲームを、RTA のタイマーの
  区間リストのように実施順の縦 1 本で並べる。未処理の先頭から**今 / 次 / その次**となり、
  「今」の行だけが青い帯になる。
  - 進行イベントは**「済んだ」**を押すと「今」の帯が次の行へ移る。押し間違いは「戻す」で
    復帰できる。前のゲーム中に先に済ませてもよい。
  - ゲームの切り替えは NodeCG に追従する。CM などを流す前に NodeCG で「次へ」を押しても、
    そのゲームの直前の進行は「済んだ」を押すまで「今」に残る。
  - 「済んだ」の記録は開いているブラウザに保存する（リロードしても残るが、別の PC とは
    共有しない）。リハーサルの記録が本番に残らないよう 12 時間で失効する。
  - NodeCG との接続が切れたときや連動 OFF にしたときは、最後に取得したゲームの表示を続ける。
  - 予定との差（N 分後 / N 分遅れ / 残り N 分）と、未〆の投票の件数も添える。残り時間は
    開始予定 + EST から計算する。
    時刻の書かれていない進行（MSF 動画など）は、続くゲームの開始予定までの猶予を出す。
- 右 = **手元の資料**: 現在のゲームのタイマータイミング・投票項目・走者/解説・メモを上に、
  次と次の次のゲームの資料を下に並べる。メモは担当ごとにすべて表示する。
- NodeCG の現在のゲームがシートに無いときは警告を出し、手動選択か、最後に取得したゲーム（無ければ時刻推定）で表示を続ける。
- 平常時に色が付くのは「今」だけ。橙・赤は NodeCG 未接続やデータ取得失敗などの
  異常時にだけ使う。
- 書体は BIZ UDPゴシック（本文）と B612（時刻・数字）。どちらも OFL で、オフラインでも
  使えるようビルドに同梱する。
- 標準のライト/ダークテーマに対応。
