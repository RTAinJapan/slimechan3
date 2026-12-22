// 取得時刻などの表示用フォーマッタ。閲覧者のローカル時刻（HH:MM:SS）で表示する。
export const formatTime = (epochMs: number): string =>
	new Date(epochMs).toLocaleTimeString("ja-JP", {hour12: false});

// 予定時刻と見比べるための時計（HH:MM）。schedule に合わせて常に日本時間で表示する。
export const formatClock = (epochMs: number): string =>
	new Date(epochMs).toLocaleTimeString("ja-JP", {
		timeZone: "Asia/Tokyo",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	});
