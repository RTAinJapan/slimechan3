import {describe, expect, it} from "vitest";
import {activeDone, buildFlow, type FlowSegment} from "@/lib/domain/flow";
import {computeTrio} from "@/lib/domain/pointer";
import type {Game, ScheduleEvent} from "@/lib/domain/types";

const mk = (pk: number, events: string[] = []): Game => ({
	pk,
	scheduleOrder: pk,
	title: `G${pk}`,
	runners: [],
	commentators: [],
	votings: [],
	memos: [],
	precedingEvents: events.map((title) => ({title})),
});

const games = [mk(1, ["配信開始"]), mk(2, ["CM", "立て直し"]), mk(3), mk(4)];
const trailing: ScheduleEvent[] = [{title: "ED"}];

// [名称, 順位] の列に展開する（null = 済み）。
const steps = (flow: FlowSegment[]) =>
	flow.flatMap((s) => [
		...s.events.map((e) => [e.event.title, e.rank] as const),
		...(s.game ? [[s.game.title, s.gameRank] as const] : []),
	]);
const flowAt = (pk: number | null, done: string[] = []) =>
	buildFlow(computeTrio(games, pk), trailing, new Set(done));

describe("buildFlow", () => {
	it("進行イベントとゲームを実施順に並べて順位を振る", () => {
		expect(steps(flowAt(2))).toEqual([
			["CM", 0],
			["立て直し", 1],
			["G2", 2],
			["G3", 3],
			["G4", 4],
		]);
	});

	it("NodeCG が先に次のゲームへ進んでも、その直前の進行は「今」に残る", () => {
		// CM を流す前に NodeCG の「次へ」を押す運用。
		expect(steps(flowAt(1)).slice(0, 4)).toEqual([
			["配信開始", 0],
			["G1", 1],
			["CM", 2],
			["立て直し", 3],
		]);
		expect(steps(flowAt(2))[0]).toEqual(["CM", 0]);
	});

	it("済みの進行は飛ばして、続きが繰り上がる", () => {
		const [first] = flowAt(2);
		const keys = first!.events.map((e) => e.key);
		expect(steps(flowAt(2, [keys[0]!]))).toEqual([
			["CM", null],
			["立て直し", 0],
			["G2", 1],
			["G3", 2],
			["G4", 3],
		]);
		expect(steps(flowAt(2, keys)).slice(2)).toEqual([
			["G2", 0],
			["G3", 1],
			["G4", 2],
		]);
	});

	it("前のゲーム中に済ませた進行は、ゲームが切り替わっても済みのまま", () => {
		const ahead = flowAt(1)[1]!.events.map((e) => e.key);
		expect(steps(flowAt(2, ahead))[2]).toEqual(["G2", 0]);
	});

	it("時刻が書き換わっても済みの記録は保たれ、同名の進行は区別する", () => {
		const at = (time: string) => {
			const g = mk(9);
			g.precedingEvents = [
				{time, title: "CM"},
				{time: "12:00", title: "CM"},
			];
			return g;
		};
		const keys = (g: Game) =>
			buildFlow({current: g}, [], new Set())[0]!.events.map((e) => e.key);
		expect(keys(at("10:00"))).toEqual(keys(at("10:30")));
		expect(new Set(keys(at("10:00"))).size).toBe(2);
	});

	it("開始前は最初のゲームの前の進行が「今」になる", () => {
		expect(steps(flowAt(null)).slice(0, 2)).toEqual([
			["配信開始", 0],
			["G1", 1],
		]);
	});

	it("最後のゲームまで見えたら、その後の進行を続ける", () => {
		expect(steps(flowAt(4))).toEqual([
			["G4", 0],
			["ED", 1],
		]);
		expect(steps(flowAt(3)).at(-1)).toEqual(["ED", 2]);
		expect(steps(flowAt(2)).at(-1)).toEqual(["G4", 4]);
	});

	it("schedule に無いゲームでは続きを推測しない", () => {
		const flow = buildFlow(
			{current: mk(99), currentNotInSchedule: true},
			trailing,
			new Set(),
		);
		expect(steps(flow)).toEqual([["G99", 0]]);
	});

	it("表示できるゲームが無ければ空", () => {
		expect(buildFlow({}, trailing, new Set())).toEqual([]);
	});
});

describe("activeDone", () => {
	const hour = 60 * 60 * 1000;
	it("前日のリハーサルで押した記録は本番で効かない", () => {
		const now = 100 * hour;
		const record = {today: now - 8 * hour, rehearsal: now - 20 * hour};
		expect([...activeDone(record, now)]).toEqual(["today"]);
	});
});
