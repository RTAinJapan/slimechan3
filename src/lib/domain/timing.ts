// 予定時刻を「N 分後 / N 分遅れ」のような相対表現にする純関数。
// 時計と予定の引き算を頭の中でさせないためのもの。

import {parseScheduleDateTime} from "./pointer";
import type {Game, ScheduleEvent} from "./types";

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

// 残り（正）・超過（負）の分。nowMs=0 は時刻未取得。
// 残りは切り上げ、超過は切り捨て（予定時刻から 1 分間は 0 になる）。
const minutesUntil = (targetMs: number, nowMs: number): number | null => {
	if (!nowMs) return null;
	const diff = Math.ceil((targetMs - nowMs) / MINUTE_MS);
	return Math.abs(diff) > MAX_RELATIVE_MIN ? null : diff;
};

// まだ始めていない手順: 開始予定との差。
export const startTiming = (
	step: Pick<ScheduleEvent, "date" | "time">,
	nowMs: number,
): string | null => {
	const start = parseScheduleDateTime(step.date, step.time);
	const diff = start && minutesUntil(start.getTime(), nowMs);
	if (diff === null) return null;
	if (diff > 0) return `${formatMinutes(diff)}後`;
	return diff < 0 ? `${formatMinutes(-diff)}遅れ` : "予定時刻";
};

// 時刻の書かれていない進行（MSF 動画など）: 続くゲームの開始予定までの猶予。
export const deadlineTiming = (
	nextGame: Pick<Game, "date" | "time">,
	nowMs: number,
): string | null => {
	const start = parseScheduleDateTime(nextGame.date, nextGame.time);
	const diff = start && minutesUntil(start.getTime(), nowMs);
	if (diff === null) return null;
	if (diff > 0) return `あと${formatMinutes(diff)}`;
	return diff < 0 ? `${formatMinutes(-diff)}超過` : "開始予定時刻";
};

// 終了予定の実時刻（開始予定 + EST）。
export const endTimeMs = (game: Game): number | null => {
	const start = parseScheduleDateTime(game.date, game.time);
	const est = parseEstMs(game.est);
	return start && est !== null ? start.getTime() + est : null;
};

// 進行中のゲーム: 終了予定との差。
export const endTiming = (game: Game, nowMs: number): string | null => {
	const end = endTimeMs(game);
	const diff = end === null ? null : minutesUntil(end, nowMs);
	if (diff === null) return null;
	if (diff > 0) return `残り${formatMinutes(diff)}`;
	return diff < 0 ? `${formatMinutes(-diff)}超過` : "終了予定時刻";
};
