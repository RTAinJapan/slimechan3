import {describe, expect, it} from "vitest";
import {
	buildLookup,
	computeTrio,
	estimateCurrentPk,
	parseScheduleDateTime,
	resolveCurrent,
} from "@/lib/domain/pointer";
import type {Game} from "@/lib/domain/types";

const mk = (
	pk: number,
	order: number,
	title: string,
	date?: string,
	time?: string,
): Game => ({
	pk,
	scheduleOrder: order,
	title,
	date,
	time,
	runners: [],
	commentators: [],
	votings: [],
	memos: [],
	precedingEvents: [],
});

const games = [mk(101, 0, "A"), mk(102, 1, "B"), mk(103, 2, "C")];
const backups = [mk(201, 0, "Backup")];
const lookup = buildLookup(games, backups);

describe("computeTrio", () => {
	it("現在/次/次の次を返す", () => {
		const t = computeTrio(games, 101, lookup);
		expect(t.current?.pk).toBe(101);
		expect(t.next?.pk).toBe(102);
		expect(t.nextNext?.pk).toBe(103);
	});

	it("末尾では next-next が無い", () => {
		const t = computeTrio(games, 103, lookup);
		expect(t.current?.pk).toBe(103);
		expect(t.next).toBeUndefined();
		expect(t.nextNext).toBeUndefined();
	});

	it("currentPk が null なら先頭ゲームを次として案内する（開始前）", () => {
		const t = computeTrio(games, null, lookup);
		expect(t.current).toBeUndefined();
		expect(t.next?.pk).toBe(101);
		expect(t.nextNext?.pk).toBe(102);
	});

	it("schedule に無い pk は lookup から current を解決し警告を付ける", () => {
		const t = computeTrio(games, 201, lookup);
		expect(t.current?.pk).toBe(201);
		expect(t.currentNotInSchedule).toBe(true);
		expect(t.next).toBeUndefined();
	});

	it("lookup にも無い pk は空", () => {
		expect(computeTrio(games, 999, lookup)).toEqual({});
	});
});

describe("parseScheduleDateTime", () => {
	it("時刻を JST の絶対時刻として解釈する（実行環境の TZ に依存しない）", () => {
		// 14:40 JST = 05:40 UTC
		expect(parseScheduleDateTime("2025/08/09", "14:40")?.toISOString()).toBe(
			"2025-08-09T05:40:00.000Z",
		);
	});
	it("ハイフン区切りも JST として解釈する", () => {
		// 9:05 JST = 00:05 UTC
		expect(parseScheduleDateTime("2025-8-9", "9:05")?.toISOString()).toBe(
			"2025-08-09T00:05:00.000Z",
		);
	});
	it("欠損は null", () => {
		expect(parseScheduleDateTime(undefined, "14:40")).toBeNull();
		expect(parseScheduleDateTime("2025/08/09", undefined)).toBeNull();
	});
});

describe("estimateCurrentPk", () => {
	const timed = [
		mk(1, 0, "A", "2025/08/09", "10:00"),
		mk(2, 1, "B", "2025/08/09", "11:00"),
		mk(3, 2, "C", "2025/08/09", "12:00"),
	];
	// now は JST 明示の絶対時刻で与える（runner の TZ に依存しないため）。
	const jst = (iso: string) => new Date(iso);

	it("now 以前で最も遅い開始のゲームを現在とする", () => {
		expect(estimateCurrentPk(timed, jst("2025-08-09T11:30:00+09:00"))).toBe(2);
	});
	it("最終ゲーム以降は最終ゲーム", () => {
		expect(estimateCurrentPk(timed, jst("2025-08-09T23:00:00+09:00"))).toBe(3);
	});
	it("イベント開始前は null", () => {
		expect(
			estimateCurrentPk(timed, jst("2025-08-09T09:00:00+09:00")),
		).toBeNull();
	});
	it("時刻が無いゲームは無視する", () => {
		const noTime = [mk(9, 0, "NoTime")];
		expect(
			estimateCurrentPk(noTime, jst("2025-08-09T12:00:00+09:00")),
		).toBeNull();
	});
});

describe("resolveCurrent", () => {
	const at = (
		pointer: {currentPk: number | null; online: boolean} | undefined,
		manualPk: number | null = null,
		estimatedPk: number | null = 103,
		lastPk: number | null = null,
	) => resolveCurrent({pointer, manualPk, lastPk, estimatedPk, lookup});

	it("接続中は NodeCG を最優先する", () => {
		expect(at({currentPk: 102, online: true}, 101)).toMatchObject({
			pk: 102,
			source: "nodecg",
		});
	});

	it("切断時は時刻推定で先へ飛ばず、直前のゲームに留まる", () => {
		expect(at({currentPk: 102, online: false})).toMatchObject({
			pk: 102,
			source: "lastKnown",
		});
	});

	it("連動 OFF にしても最後に取得したゲームに留まる", () => {
		expect(at(undefined, null, 103, 102)).toMatchObject({
			pk: 102,
			source: "lastKnown",
		});
	});

	it("切断中に手動で選んだゲームは直前のゲームより優先する", () => {
		expect(at({currentPk: 102, online: false}, 101).source).toBe("manual");
	});

	it("NodeCG から一度も取得できていなければ時刻推定を使う", () => {
		expect(at({currentPk: null, online: false}).source).toBe("estimate");
		expect(at(undefined, null, null)).toMatchObject({pk: null, source: "none"});
	});

	it("NodeCG のゲームがシートに無ければ知らせて次の手段を使う", () => {
		expect(at({currentPk: 999, online: true})).toEqual({
			pk: 103,
			source: "estimate",
			missingPk: 999,
		});
	});
});
