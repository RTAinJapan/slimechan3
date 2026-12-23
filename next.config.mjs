/** @type {import('next').NextConfig} */
const nextConfig = {
	// 配信PCへコピーして`node server.js`で起動できる自己完結ビルドを出力する。
	output: "standalone",
	reactStrictMode: true,
	// ws（socket.io-clientの依存）をwebpackでバンドルすると、任意依存のbufferutilが
	// 空モジュールに置き換わりWebSocketの送信が失敗する。NodeCGに「接続中」のまま
	// current-runを取得できなくなるため、バンドルせずnode_modulesから読み込む。
	serverExternalPackages: ["socket.io-client"],
};

export default nextConfig;
