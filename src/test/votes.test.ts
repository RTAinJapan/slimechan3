import {describe, expect, it} from "vitest";
import type {Game} from "@/lib/domain/types";
import {countOpenVotes, findVoteBidId} from "@/lib/domain/votes";

const game: Game = {
	pk: 1,
	scheduleOrder: 0,
	title: "G",
	runners: [],
	commentators: [],
	votings: [
		{key: "bid:1", closed: true},
		{key: "bid:2", closed: false},
		{key: "bid:3"},
	],
	memos: [],
	precedingEvents: [],
};

describe("countOpenVotes", () => {
	it("シートの「投票〆た」を初期値として未〆を数える", () => {
		expect(countOpenVotes(game, undefined)).toBe(2);
	});
	it("アプリでの操作がシートの値より優先される", () => {
		expect(countOpenVotes(game, {"bid:1": false, "bid:2": true})).toBe(2);
		expect(countOpenVotes(game, {"bid:2": true, "bid:3": true})).toBe(0);
	});
});

describe("findVoteBidId", () => {
	const games: Game[] = [
		{...game, votings: [{key: "bid:1", bidId: 1}, {key: "run:1:0"}]},
	];
	it("シートに載っている投票のbid idを返す", () => {
		expect(findVoteBidId(games, "bid:1")).toBe(1);
	});
	it("シートに無い投票やbidの無い投票はundefined", () => {
		expect(findVoteBidId(games, "bid:2")).toBeUndefined();
		expect(findVoteBidId(games, "run:1:0")).toBeUndefined();
	});
});
