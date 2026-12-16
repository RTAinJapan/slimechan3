import {createVerify, generateKeyPairSync} from "node:crypto";
import {describe, expect, it} from "vitest";
import {
	buildJwtAssertion,
	createSheetsWriter,
	parseServiceAccountKey,
} from "@/lib/sheets/serviceAccount";

const {privateKey, publicKey} = generateKeyPairSync("rsa", {
	modulusLength: 2048,
	privateKeyEncoding: {type: "pkcs8", format: "pem"},
	publicKeyEncoding: {type: "spki", format: "pem"},
});

const key = {
	client_email: "writer@example.iam.gserviceaccount.com",
	private_key: privateKey,
};

const decode = (part: string) =>
	JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

describe("parseServiceAccountKey", () => {
	it("鍵 JSON から client_email / private_key を取り出す", () => {
		const parsed = parseServiceAccountKey(
			JSON.stringify({type: "service_account", ...key, token_uri: "https://t"}),
		);
		expect(parsed.client_email).toBe(key.client_email);
		expect(parsed.token_uri).toBe("https://t");
	});
	it("不正な JSON や項目欠落はエラー", () => {
		expect(() => parseServiceAccountKey("{")).toThrow();
		expect(() => parseServiceAccountKey(JSON.stringify({foo: 1}))).toThrow();
	});
});

describe("buildJwtAssertion", () => {
	it("RS256 で署名され、iss / scope / aud / 有効期限を含む", () => {
		const jwt = buildJwtAssertion(key, 1_700_000_000);
		const [h, c, s] = jwt.split(".");
		expect(decode(h!)).toEqual({alg: "RS256", typ: "JWT"});
		expect(decode(c!)).toEqual({
			iss: key.client_email,
			scope: "https://www.googleapis.com/auth/spreadsheets",
			aud: "https://oauth2.googleapis.com/token",
			iat: 1_700_000_000,
			exp: 1_700_003_600,
		});
		const verifier = createVerify("RSA-SHA256");
		verifier.update(`${h}.${c}`);
		expect(verifier.verify(publicKey, Buffer.from(s!, "base64url"))).toBe(true);
	});
});

describe("createSheetsWriter", () => {
	const rows = [
		["日付", "runPk", "RTA", "Trackerへのリンク", "公開", "投票〆た"],
		[
			"2025-08-09",
			"970",
			"A",
			"https://tracker.rtain.jp/bid/2983",
			"TRUE",
			"FALSE",
		],
		[
			"2025-08-09",
			"970",
			"A",
			"https://tracker.rtain.jp/bid/2980",
			"TRUE",
			"FALSE",
		],
	];
	const target = {
		spreadsheetId: "SHEET_ID",
		sheetName: "投票",
		linkHeader: "Trackerへのリンク",
		runPkHeader: "runPk",
		closedHeader: "投票〆た",
	};

	const fakeFetch = (calls: {url: string; init?: RequestInit}[]) =>
		(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			calls.push({url, init});
			if (url.startsWith("https://oauth2.googleapis.com/token")) {
				return Response.json({access_token: "TOKEN", expires_in: 3600});
			}
			if (init?.method === "PUT") return Response.json({updatedCells: 1});
			return Response.json({values: rows});
		}) as typeof fetch;

	it("対象行の「投票〆た」セル 1 つだけを PUT する", async () => {
		const calls: {url: string; init?: RequestInit}[] = [];
		const writer = createSheetsWriter(key, fakeFetch(calls));
		await writer.writeVoteClosed(target, "bid:2980", true);

		const put = calls.filter((c) => c.init?.method === "PUT");
		expect(put).toHaveLength(1);
		// 3 行目（bid/2980）の F 列 = 投票〆た
		expect(decodeURIComponent(put[0]!.url)).toContain("/values/'投票'!F3?");
		expect(JSON.parse(String(put[0]!.init!.body))).toEqual({
			values: [["TRUE"]],
		});
		expect(
			(put[0]!.init!.headers as Record<string, string>).Authorization,
		).toBe("Bearer TOKEN");
	});

	it("アクセストークンは有効期限内なら再利用する", async () => {
		const calls: {url: string; init?: RequestInit}[] = [];
		const writer = createSheetsWriter(key, fakeFetch(calls));
		await writer.writeVoteClosed(target, "bid:2980", true);
		await writer.writeVoteClosed(target, "bid:2983", false);
		expect(calls.filter((c) => c.url.includes("oauth2"))).toHaveLength(1);
	});

	it("対象行が無ければ書き込まずにエラー", async () => {
		const calls: {url: string; init?: RequestInit}[] = [];
		const writer = createSheetsWriter(key, fakeFetch(calls));
		await expect(
			writer.writeVoteClosed(target, "bid:9999", true),
		).rejects.toThrow("書き戻し対象の行が見つかりません");
		expect(calls.some((c) => c.init?.method === "PUT")).toBe(false);
	});

	it("権限不足などの API エラーは内容付きで失敗する", async () => {
		const failing = (async (input: RequestInfo | URL) => {
			if (String(input).includes("oauth2")) {
				return Response.json({access_token: "TOKEN"});
			}
			return Response.json(
				{error: {message: "The caller does not have permission"}},
				{status: 403},
			);
		}) as typeof fetch;
		const writer = createSheetsWriter(key, failing);
		await expect(
			writer.writeVoteClosed(target, "bid:2980", true),
		).rejects.toThrow("403: The caller does not have permission");
	});
});
