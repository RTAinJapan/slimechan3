import {describe, expect, it} from "vitest";
import {
	deadlineTiming,
	endTiming,
	formatMinutes,
	parseEstMs,
	startTiming,
} from "@/lib/domain/timing";
import type {Game} from "@/lib/domain/types";

const at = (hhmmss: string) => Date.parse(`2025-08-09T${hhmmss}+09:00`);
const step = {date: "2025/08/09", time: "10:00"};
const game: Game = {
	pk: 1,
	scheduleOrder: 0,
	title: "G",
	est: "1:10:00",
	runners: [],
	commentators: [],
	votings: [],
	memos: [],
	precedingEvents: [],
	...step,
};

describe("timing", () => {
	it("EST を解釈する", () => {
		expect(parseEstMs("1:10:00")).toBe(70 * 60_000);
		expect(parseEstMs("未定")).toBeNull();
		expect(parseEstMs(undefined)).toBeNull();
	});

	it("分を読みやすい単位にする", () => {
		expect([5, 60, 75].map(formatMinutes)).toEqual([
			"5分",
			"1時間",
			"1時間15分",
		]);
	});

	it("開始予定までの残り・ちょうど・遅れを表す", () => {
		expect(startTiming(step, at("09:47:30"))).toBe("13分後");
		expect(startTiming(step, at("10:00:30"))).toBe("予定時刻");
		expect(startTiming(step, at("10:05:00"))).toBe("5分遅れ");
	});

	it("進行中のゲームは EST から終了予定までの残りを表す", () => {
		expect(endTiming(game, at("10:22:00"))).toBe("残り48分");
		expect(endTiming(game, at("11:15:00"))).toBe("5分超過");
		expect(endTiming({...game, est: undefined}, at("10:22:00"))).toBeNull();
	});

	it("時刻の無い進行は、続くゲームの開始予定までの猶予を表す", () => {
		expect(deadlineTiming(game, at("09:52:00"))).toBe("あと8分");
		expect(deadlineTiming(game, at("10:03:00"))).toBe("3分超過");
	});

	it("時刻未取得・別日の予定では何も出さない", () => {
		expect(startTiming(step, 0)).toBeNull();
		expect(
			startTiming(step, Date.parse("2025-08-12T10:00:00+09:00")),
		).toBeNull();
	});
});
