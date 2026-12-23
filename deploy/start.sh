#!/bin/sh
# slimechan3起動スクリプト（macOS / Linux用）
# Next.js standaloneサーバ内部由来のDEP0169警告を抑止して起動する。
cd "$(dirname "$0")"

# --disable-warningはNode v20.11以降。未対応のNodeでは付けずに起動する。
if node --disable-warning=DEP0169 -e "" >/dev/null 2>&1; then
	export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--disable-warning=DEP0169"
fi

exec node server.js
