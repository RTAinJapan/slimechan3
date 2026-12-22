// NodeCG が指す現在の pk と、xlsx の並び順（games）から
// 今 / 次 / 次の次 を求める純関数。

import type {Game} from "./types";

export type Trio = {
	current?: Game;
	next?: Game;
	nextNext?: Game;
	// current が schedule 順に存在しない（例: バックアップ昇格直後）場合の警告。
	currentNotInSchedule?: boolean;
};

export const computeTrio = (
	games: Game[],
	currentPk: number | null | undefined,
	lookup?: Map<number, Game>,
): Trio => {
	if (currentPk === null || currentPk === undefined) {
		// 現在のゲーム未確定（イベント開始前など）。先頭ゲームを「次」として案内し、
		// その直前のゲーム外進行（開始前に流す動画など）を表示できるようにする。
		return {current: undefined, next: games[0], nextNext: games[1]};
	}
	const i = games.findIndex((g) => g.pk === currentPk);
	if (i === -1) {
		const current = lookup?.get(currentPk);
		return current ? {current, currentNotInSchedule: true} : {};
	}
	return {
		current: games[i],
		next: games[i + 1],
		nextNext: games[i + 2],
	};
};

// games + backups から pk 引きの Map を作る。
export const buildLookup = (...lists: Game[][]): Map<number, Game> => {
	const map = new Map<number, Game>();
	for (const list of lists) {
		for (const g of list) {
			if (!map.has(g.pk)) map.set(g.pk, g);
		}
	}
	return map;
};

// イベントのタイムゾーンは日本（JST = UTC+9、サマータイム無し）に固定する。
// 実行環境（ブラウザ/サーバー）の TZ に依存せず、schedule の時刻を JST として解釈する。
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

// schedule の日付文字列（2025/08/09 等）＋時刻（14:40 等）を、
// JST の実時刻として表す Date（絶対時刻）に変換する。
export const parseScheduleDateTime = (
	date: string | undefined,
	time: string | undefined,
): Date | null => {
	if (!date || !time) return null;
	const d = date.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
	const t = time.match(/(\d{1,2}):(\d{2})/);
	if (!d || !t) return null;
	// その壁時計時刻を JST とみなした絶対時刻（UTC 換算 − 9h）。
	const utcMs = Date.UTC(
		Number(d[1]),
		Number(d[2]) - 1,
		Number(d[3]),
		Number(t[1]),
		Number(t[2]),
	);
	return new Date(utcMs - JST_OFFSET_MS);
};

// NodeCG 未接続時、schedule の時刻から「今 now の時点で進行中のゲーム」を推定する。
// now 以前に開始する中で最も遅いものを現在とみなす（終了時刻は見ない）。
export const estimateCurrentPk = (games: Game[], now: Date): number | null => {
	const nowMs = now.getTime();
	let best: {pk: number; t: number} | null = null;
	for (const g of games) {
		const start = parseScheduleDateTime(g.date, g.time);
		if (!start) continue;
		const t = start.getTime();
		if (t <= nowMs && (!best || t > best.t)) best = {pk: g.pk, t};
	}
	return best?.pk ?? null;
};

export type CurrentSource =
	| "nodecg" // NodeCG の現在のゲーム
	| "lastKnown" // NodeCG から最後に取得できたゲーム
	| "manual"
	| "estimate"
	| "none";

// どのゲームを「現在」とみなすかを決める。
// 優先順位: NodeCG（接続中）> 手動選択 > NodeCG から最後に取得したゲーム > 時刻推定。
// 切断時や連動 OFF 時に時刻推定へ直行すると、進行が遅れているとき先のゲームへ飛び、
// まだ流していない CM などが画面から消えるため、直前のゲームに留まる。
export const resolveCurrent = ({
	pointer,
	manualPk,
	lastPk,
	estimatedPk,
	lookup,
}: {
	pointer: {currentPk: number | null; online: boolean} | undefined;
	manualPk: number | null;
	lastPk: number | null;
	estimatedPk: number | null;
	lookup: ReadonlyMap<number, Game>;
}): {pk: number | null; source: CurrentSource; missingPk: number | null} => {
	const pointedPk = pointer?.currentPk ?? null;
	const known = pointedPk !== null && lookup.has(pointedPk);
	// NodeCG のゲームがシートに無い（シート読み込み前は判定しない）。
	const missingPk =
		pointer?.online && pointedPk !== null && !known && lookup.size > 0
			? pointedPk
			: null;
	if (known && pointer?.online) {
		return {pk: pointedPk, source: "nodecg", missingPk};
	}
	if (manualPk !== null) return {pk: manualPk, source: "manual", missingPk};
	const lastKnownPk = known ? pointedPk : lastPk;
	if (lastKnownPk !== null && lookup.has(lastKnownPk)) {
		return {pk: lastKnownPk, source: "lastKnown", missingPk};
	}
	if (estimatedPk !== null) {
		return {pk: estimatedPk, source: "estimate", missingPk};
	}
	return {pk: null, source: "none", missingPk};
};
