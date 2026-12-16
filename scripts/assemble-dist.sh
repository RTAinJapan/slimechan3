#!/bin/sh
# `npm run build` 後の standalone 出力を「展開してそのまま実行できる」構成に組み立てる。
# .next/static と public は standalone 配下に置かないと配信されない。
# 使い方: sh scripts/assemble-dist.sh <出力ディレクトリ>
set -eu

OUT="${1:?出力ディレクトリを指定してください}"

if [ ! -f .next/standalone/server.js ]; then
	echo "error: .next/standalone/server.js がありません。先に npm run build を実行してください。" >&2
	exit 1
fi

rm -rf "$OUT"
mkdir -p "$OUT/.next"
cp -r .next/standalone/. "$OUT/"
cp -r .next/static "$OUT/.next/static"
cp -r public "$OUT/public"
cp .env.sample "$OUT/.env.sample"
cp deploy/START.md deploy/start.sh deploy/start.cmd "$OUT/"
# サービスアカウントの鍵の置き場所（鍵そのものは含めない）
mkdir -p "$OUT/secrets"
cp deploy/secrets-README.txt "$OUT/secrets/README.txt"
chmod +x "$OUT/start.sh"
