// サービスアカウントで Google Sheets の「投票〆た」セルだけを書き換える。
// fetch と現在時刻を引数で受け取り、I/O を差し替えて単体テストできるようにしている
// （server-only を import しないこと）。

import {createSign} from "node:crypto";
import {locateVoteCell, type VoteCellConfig} from "./locate";

const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";

export type ServiceAccountKey = {
	client_email: string;
	private_key: string;
	token_uri?: string;
};

export type SheetTarget = VoteCellConfig & {
	spreadsheetId: string;
	sheetName: string;
};

type FetchLike = typeof fetch;

// Google Cloud からダウンロードした鍵 JSON を検証して取り出す。
export const parseServiceAccountKey = (json: string): ServiceAccountKey => {
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch {
		throw new Error("サービスアカウントの鍵が JSON として読めません");
	}
	const k = parsed as Partial<ServiceAccountKey> & {type?: string};
	if (
		!k ||
		typeof k.client_email !== "string" ||
		typeof k.private_key !== "string" ||
		!k.private_key.includes("PRIVATE KEY")
	) {
		throw new Error(
			"サービスアカウントの鍵に client_email / private_key がありません",
		);
	}
	return {
		client_email: k.client_email,
		private_key: k.private_key,
		token_uri: typeof k.token_uri === "string" ? k.token_uri : undefined,
	};
};

const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

// OAuth 2.0 JWT Bearer フロー用の署名付きアサーション（RS256）を作る。
export const buildJwtAssertion = (
	key: ServiceAccountKey,
	nowSec: number,
): string => {
	const header = b64url(JSON.stringify({alg: "RS256", typ: "JWT"}));
	const claims = b64url(
		JSON.stringify({
			iss: key.client_email,
			scope: SCOPE,
			aud: key.token_uri ?? DEFAULT_TOKEN_URI,
			iat: nowSec,
			exp: nowSec + 3600,
		}),
	);
	const signer = createSign("RSA-SHA256");
	signer.update(`${header}.${claims}`);
	const signature = signer.sign(key.private_key).toString("base64url");
	return `${header}.${claims}.${signature}`;
};

const describe = async (res: Response): Promise<string> => {
	try {
		const body = (await res.json()) as {
			error?: {message?: string} | string;
			error_description?: string;
		};
		if (typeof body.error === "object" && body.error?.message) {
			return body.error.message;
		}
		return body.error_description ?? String(body.error ?? res.statusText);
	} catch {
		return res.statusText;
	}
};

export const createSheetsWriter = (
	key: ServiceAccountKey,
	fetchImpl: FetchLike = fetch,
	now: () => number = Date.now,
) => {
	let cached: {token: string; expiresAt: number} | null = null;

	const getToken = async (): Promise<string> => {
		if (cached && cached.expiresAt - 60_000 > now()) return cached.token;
		const assertion = buildJwtAssertion(key, Math.floor(now() / 1000));
		const res = await fetchImpl(key.token_uri ?? DEFAULT_TOKEN_URI, {
			method: "POST",
			headers: {"Content-Type": "application/x-www-form-urlencoded"},
			body: new URLSearchParams({
				grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
				assertion,
			}).toString(),
		});
		if (!res.ok) {
			throw new Error(
				`認証に失敗しました (${res.status}: ${await describe(res)})`,
			);
		}
		const json = (await res.json()) as {
			access_token: string;
			expires_in?: number;
		};
		cached = {
			token: json.access_token,
			expiresAt: now() + (json.expires_in ?? 3600) * 1000,
		};
		return cached.token;
	};

	// 「投票」シートを読んで対象行を特定し、その「投票〆た」セル 1 つだけを更新する。
	const writeVoteClosed = async (
		target: SheetTarget,
		voteKey: string,
		closed: boolean,
	): Promise<void> => {
		const token = await getToken();
		const auth = {Authorization: `Bearer ${token}`};
		const base = `${SHEETS_API}/${encodeURIComponent(target.spreadsheetId)}/values`;
		const quotedSheet = `'${target.sheetName.replace(/'/g, "''")}'`;

		const readRes = await fetchImpl(
			`${base}/${encodeURIComponent(quotedSheet)}?majorDimension=ROWS`,
			{headers: auth, cache: "no-store"},
		);
		if (!readRes.ok) {
			throw new Error(
				`シートを読めません (${readRes.status}: ${await describe(readRes)})`,
			);
		}
		const data = (await readRes.json()) as {values?: string[][]};
		const loc = locateVoteCell(data.values ?? [], voteKey, target);
		if (!loc) throw new Error("書き戻し対象の行が見つかりません");

		const a1 = `${quotedSheet}!${loc.a1Column}${loc.rowNumber}`;
		const writeRes = await fetchImpl(
			`${base}/${encodeURIComponent(a1)}?valueInputOption=USER_ENTERED`,
			{
				method: "PUT",
				headers: {...auth, "Content-Type": "application/json"},
				body: JSON.stringify({values: [[closed ? "TRUE" : "FALSE"]]}),
			},
		);
		if (!writeRes.ok) {
			throw new Error(
				`シートに書き込めません (${writeRes.status}: ${await describe(writeRes)})`,
			);
		}
	};

	return {writeVoteClosed};
};
