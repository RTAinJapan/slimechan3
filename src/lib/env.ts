import "server-only";

const num = (v: string | undefined, fallback: number): number => {
	const n = Number(v);
	return Number.isFinite(n) && n > 0 ? n : fallback;
};

const editSpreadsheetId = process.env.EDIT_SPREADSHEET_ID ?? "";

// ヘッダの「スプレッドシートを開く」ボタン用URL。
// 書き戻し先と同じシートを開くため、編集用IDから組み立てる。
const spreadsheetUrl = editSpreadsheetId
	? `https://docs.google.com/spreadsheets/d/${editSpreadsheetId}/edit`
	: "";

export const env = {
	scheduleXlsxUrl: process.env.SCHEDULE_XLSX_URL ?? "",
	nodecgUrl: process.env.NODECG_URL ?? "http://localhost:9090",
	nodecgBundle: process.env.NODECG_BUNDLE ?? "rtainjapan-layouts",
	nodecgToken: process.env.NODECG_TOKEN || undefined,
	xlsxPollMs: num(process.env.XLSX_POLL_MS, 60000),
	trackerApiBase: (
		process.env.TRACKER_API_BASE ?? "https://tracker.rtain.jp"
	).replace(/\/$/, ""),
	// 投票〆をTrackerへ反映するためのユーザー。クライアントへは一切渡さない。
	trackerUser: process.env.TRACKER_USER ?? "",
	trackerPassword: process.env.TRACKER_PASSWORD ?? "",
	bidCacheMs: num(process.env.BID_CACHE_MS, 7000),
	voteOverrideFile:
		process.env.VOTE_OVERRIDE_FILE ??
		`${process.cwd()}/.data/vote-overrides.json`,

	// 投票〆のスプレッドシート書き戻し（サービスアカウントでサーバーから書き込む）。
	// 鍵はクライアントへは一切渡さない。
	serviceAccountKeyJson: process.env.GOOGLE_SERVICE_ACCOUNT_KEY || "",
	serviceAccountKeyFile:
		process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE ||
		"secrets/service-account.json",
	editSpreadsheetId,
	spreadsheetUrl,
};
