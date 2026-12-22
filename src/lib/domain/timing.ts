// 予定時刻を「あと N 分」のような相対表現にする純関数。
// 時計と予定の引き算を頭の中でさせないためのもの。

import {parseScheduleDateTime} from "./pointer";
import type {Game} from "./types";

export type Timing = {text: string; late: boolean};

const MINUTE_MS = 60_000;
// これ以上離れた予定（別日のデータなど）は相対表現にしても役に立たない。
const MAX_RELATIVE_MIN = 24 * 60;

// "1:10:00" / "0:45:00" → ミリ秒。
export const parseEstMs = (est: string | undefined): number | null => {
	const m = est?.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
	if (!m) return null;
	return (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000;
};

export const formatMinutes = (min: number): string => {
	const h = Math.floor(min / 60);
	const m = min % 60;
	if (h === 0) return `${m}分`;
	return m === 0 ? `${h}時間` : `${h}時間${m}分`;
};

const relative = (
	targetMs: number,
	nowMs: number,
	label: string,
): Timing | null => {
	// 残りは切り上げ、超過は切り捨て（予定時刻から 1 分間は「ちょうど」扱い）。
	const diff = Math.ceil((targetMs - nowMs) / MINUTE_MS);
	if (Math.abs(diff) > MAX_RELATIVE_MIN) return null;
	if (diff > 0)
		return {text: `${label}まであと${formatMinutes(diff)}`, late: false};
	if (diff === 0) return {text: `${label}の時刻`, late: false};
	return {text: `${label}を${formatMinutes(-diff)}超過`, late: true};
};

// 開始予定までの残り（まだ始めていない手順向け）。nowMs=0 は時刻未取得。
export const startTiming = (
	step: {date?: string; time?: string},
	nowMs: number,
): Timing | null => {
	const start = parseScheduleDateTime(step.date, step.time);
	if (!start || !nowMs) return null;
	return relative(start.getTime(), nowMs, "開始予定");
};

// 終了予定（開始予定 + EST）までの残り（進行中のゲーム向け）。
export const endTiming = (game: Game, nowMs: number): Timing | null => {
	const start = parseScheduleDateTime(game.date, game.time);
	const est = parseEstMs(game.est);
	if (!start || est === null || !nowMs) return null;
	return relative(start.getTime() + est, nowMs, "終了予定");
};
