import {describe, expect, it} from "vitest";
import {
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

	it("開始予定までの残り・ちょうど・超過を表す", () => {
		expect(startTiming(step, at("09:47:30"))?.text).toBe(
			"開始予定まであと13分",
		);
		expect(startTiming(step, at("10:00:30"))).toEqual({
			text: "開始予定の時刻",
			late: false,
		});
		expect(startTiming(step, at("10:05:00"))).toEqual({
			text: "開始予定を5分超過",
			late: true,
		});
	});

	it("進行中のゲームは EST から終了予定までの残りを表す", () => {
		expect(endTiming(game, at("10:22:00"))?.text).toBe("終了予定まであと48分");
		expect(endTiming({...game, est: undefined}, at("10:22:00"))).toBeNull();
	});

	it("時刻未取得・別日の予定では何も出さない", () => {
		expect(startTiming(step, 0)).toBeNull();
		expect(
			startTiming(step, Date.parse("2025-08-12T10:00:00+09:00")),
		).toBeNull();
	});
});
