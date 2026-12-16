import "server-only";

import {existsSync, readFileSync} from "node:fs";
import {resolve} from "node:path";
import {env} from "@/lib/env";
import {
	createSheetsWriter,
	parseServiceAccountKey,
	type ServiceAccountKey,
} from "./serviceAccount";

// 投票〆のスプレッドシート書き戻し（サービスアカウント、サーバー側）。
// 鍵は GOOGLE_SERVICE_ACCOUNT_KEY（JSON 文字列）か、
// GOOGLE_SERVICE_ACCOUNT_KEY_FILE（既定 secrets/service-account.json）から読む。

export type SyncResult =
	{sync: "ok"} | {sync: "disabled"} | {sync: "error"; syncError: string};

let writer: ReturnType<typeof createSheetsWriter> | null = null;

const loadKey = (): ServiceAccountKey | null => {
	if (env.serviceAccountKeyJson) {
		return parseServiceAccountKey(env.serviceAccountKeyJson);
	}
	const path = resolve(process.cwd(), env.serviceAccountKeyFile);
	if (!existsSync(path)) return null;
	return parseServiceAccountKey(readFileSync(path, "utf8"));
};

const getWriter = () => {
	if (writer) return writer;
	const key = loadKey();
	if (!key) return null;
	writer = createSheetsWriter(key);
	return writer;
};

// 書き戻しが設定されているか（スプレッドシート ID と鍵の両方があるか）。
export const isSheetWriteEnabled = (): boolean => {
	if (!env.editSpreadsheetId) return false;
	if (env.serviceAccountKeyJson) return true;
	return existsSync(resolve(process.cwd(), env.serviceAccountKeyFile));
};

export const writeVoteClosedToSheet = async (
	voteKey: string,
	closed: boolean,
): Promise<SyncResult> => {
	if (!env.editSpreadsheetId) return {sync: "disabled"};
	try {
		const w = getWriter();
		if (!w) return {sync: "disabled"};
		await w.writeVoteClosed(
			{
				spreadsheetId: env.editSpreadsheetId,
				sheetName: env.votingSheetName,
				linkHeader: env.votingLinkHeader,
				runPkHeader: env.votingRunPkHeader,
				closedHeader: env.votingClosedHeader,
			},
			voteKey,
			closed,
		);
		return {sync: "ok"};
	} catch (e) {
		const message = e instanceof Error ? e.message : "不明なエラー";
		console.error(`[sheet writeback] ${voteKey}: ${message}`);
		return {sync: "error", syncError: message};
	}
};
