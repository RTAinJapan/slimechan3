// 進行イベント（CM・立て直し等）とゲームを 1 本の「手順の列」に並べ、
// 未処理のものへ先頭から順位（0=今 / 1=次 / 2=その次 / 3 以降=この先）を振る純関数。

import type {Trio} from "./pointer";
import type {Game, ScheduleEvent} from "./types";

export type FlowEvent = {
	key: string; // 「済んだ」の記録に使う安定キー
	event: ScheduleEvent;
	rank: number | null; // null = 済み
};

// ゲームと、その直前に行う進行イベントのまとまり。
// 最終ゲーム以降の進行は game を持たないセグメントになる。
export type FlowSegment = {
	key: string;
	events: FlowEvent[];
	game?: Game;
	gameRank?: number;
};

// 時刻は当日に押し引きで書き換わりうるため、キーには含めない。
// 同じ区間に同名の進行が複数ある場合は出現順で区別する。
const withKeys = (segmentKey: string, events: ScheduleEvent[]) => {
	const seen = new Map<string, number>();
	return events.map((event) => {
		const n = seen.get(event.title) ?? 0;
		seen.set(event.title, n + 1);
		return {key: `${segmentKey}|${event.title}|${n}`, event};
	});
};

export const buildFlow = (
	trio: Trio,
	trailingEvents: ScheduleEvent[],
	done: ReadonlySet<string>,
): FlowSegment[] => {
	const games = [trio.current, trio.next, trio.nextNext].filter(
		(g): g is Game => g !== undefined,
	);
	if (!games.length) return [];

	const sources: {key: string; events: ScheduleEvent[]; game?: Game}[] =
		games.map((game) => ({
			key: String(game.pk),
			events: game.precedingEvents,
			game,
		}));
	// 最終ゲームまで見えているときだけ、その後の進行（ED 等）を続ける。
	// schedule に無いゲームは位置が分からないので続きを出さない。
	const reachesEnd =
		!trio.currentNotInSchedule && (!trio.next || !trio.nextNext);
	if (reachesEnd && trailingEvents.length > 0) {
		sources.push({key: "end", events: trailingEvents});
	}

	let rank = 0;
	return sources.map(({key, events, game}) => ({
		key,
		events: withKeys(key, events).map((e) => ({
			...e,
			rank: done.has(e.key) ? null : rank++,
		})),
		game,
		gameRank: game ? rank++ : undefined,
	}));
};
