import {describe, expect, it} from "vitest";
import {readFileSync} from "node:fs";
import path from "node:path";
import {
	bidTreePath,
	toBidProgress,
	type TrackerBidTree,
} from "@/lib/tracker/bidProgress";

// Tracker API v2 の実応答（/api/v2/bids/<id>/tree/）を保存したもの
const fixture = (id: number): TrackerBidTree =>
	JSON.parse(
		readFileSync(
			path.join(__dirname, "fixtures", `tracker-bid-tree-${id}.json`),
			"utf8",
		),
	) as TrackerBidTree;

describe("bidTreePath", () => {
	it("v2 の tree エンドポイントを指す", () => {
		expect(bidTreePath(3144)).toBe("/api/v2/bids/3144/tree/");
	});
});

describe("toBidProgress", () => {
	it("目標金額つき投票（challenge）を変換する", () => {
		expect(toBidProgress(3165, fixture(3165), 1)).toEqual({
			bidId: 3165,
			name: "隠しステージ",
			description: "目標額達成で、完走後に隠しステージのHAL部屋へ行きます。",
			goal: 100000,
			total: 100825,
			state: "CLOSED",
			count: 48,
			isChoice: false,
			options: undefined,
			fetchedAt: 1,
		});
	});

	it("選択式投票（choice）は入れ子の選択肢を金額の降順で返す", () => {
		const p = toBidProgress(3144, fixture(3144), 1);
		expect(p.isChoice).toBe(true);
		expect(p.goal).toBeNull();
		expect(p.total).toBe(95057);
		expect(p.options?.length).toBe(9);
		expect(p.options?.[0]).toEqual({name: "SHO （借金返済王）", total: 21450});
		const totals = p.options!.map((o) => o.total);
		expect(totals).toEqual([...totals].sort((a, b) => b - a));
	});

	it("選択肢が無い・名前が空の選択肢は落とす", () => {
		expect(toBidProgress(1, {istarget: false}, 0).options).toEqual([]);
		expect(
			toBidProgress(
				1,
				{istarget: false, options: [{name: "", total: 5}, {name: "A"}]},
				0,
			).options,
		).toEqual([{name: "A", total: 0}]);
	});
});
