/** @type {import('next').NextConfig} */
const nextConfig = {
	// 配信 PC へコピーして `node server.js` で起動できる自己完結ビルドを出力する。
	output: "standalone",
	reactStrictMode: true,
	// ws（socket.io-client の依存）を webpack でバンドルすると、任意依存の bufferutil が
	// 空モジュールに置き換わり WebSocket の送信が失敗する。NodeCG に「接続中」のまま
	// current-run を取得できなくなるため、バンドルせず node_modules から読み込む。
	serverExternalPackages: ["socket.io-client"],
};

export default nextConfig;
