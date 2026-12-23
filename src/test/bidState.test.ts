import {describe, expect, it} from "vitest";
import {createBidStateWriter} from "@/lib/tracker/bidState";

const credentials = {
	base: "https://tracker.example",
	user: "closer",
	password: "パスワード",
};

type Call = {method: string; url: string; headers: unknown; body: unknown};

// bid1件分の状態を持つ偽のTracker。onPatchでPATCH後の状態を差し替える。
const fakeTracker = (
	state: string,
	onPatch: (want: string) => string = (want) => want,
) => {
	const calls: Call[] = [];
	const tracker = {state, calls};
	const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const body = init?.body ? JSON.parse(String(init.body)) : undefined;
		calls.push({
			method: init?.method ?? "GET",
			url: String(input),
			headers: init?.headers,
			body,
		});
		// 応答の遅れを再現し、直列化されていなければ順序が崩れるようにする。
		await new Promise((r) => setTimeout(r, 1));
		if (body) tracker.state = onPatch(body.state);
		return Response.json({state: tracker.state});
	}) as typeof fetch;
	return {...createBidStateWriter(credentials, fetchImpl), tracker};
};

const patches = (calls: Call[]) => calls.filter((c) => c.method === "PATCH");

describe("createBidStateWriter", () => {
	it("受付中の投票をCLOSEDにする", async () => {
		const {setClosed, tracker} = fakeTracker("OPENED");
		await setClosed(3144, true);
		const [patch, ...rest] = patches(tracker.calls);
		expect(rest).toEqual([]);
		expect(patch!.url).toBe("https://tracker.example/api/v2/bids/3144/");
		expect(patch!.body).toEqual({state: "CLOSED"});
		expect(patch!.headers).toMatchObject({
			Authorization: `Basic ${Buffer.from("closer:パスワード").toString("base64")}`,
			"Content-Type": "application/json",
		});
	});

	it("締め切った投票をOPENEDに戻す", async () => {
		const {setClosed, tracker} = fakeTracker("CLOSED");
		await setClosed(1, false);
		expect(tracker.state).toBe("OPENED");
	});

	it("すでに目的の状態なら書き込まない", async () => {
		const {setClosed, tracker} = fakeTracker("CLOSED");
		await setClosed(1, true);
		expect(patches(tracker.calls)).toEqual([]);
	});

	it("非公開の投票には書き込まない", async () => {
		for (const closed of [true, false]) {
			const {setClosed, tracker} = fakeTracker("HIDDEN");
			await expect(setClosed(1, closed)).rejects.toThrow("公開されていない");
			expect(patches(tracker.calls)).toEqual([]);
		}
	});

	it("200でも状態が変わっていなければ失敗にする", async () => {
		const goalMet = fakeTracker("CLOSED", () => "CLOSED");
		await expect(goalMet.setClosed(1, false)).rejects.toThrow("目標額");
		const child = fakeTracker("OPENED", () => "OPENED");
		await expect(child.setClosed(1, true)).rejects.toThrow("OPENEDのまま");
	});

	it("続けて操作したときは最後の操作が残る", async () => {
		const {setClosed, tracker} = fakeTracker("OPENED");
		await Promise.all([
			setClosed(1, true),
			setClosed(1, false),
			setClosed(1, true),
			setClosed(1, false),
		]);
		expect(tracker.state).toBe("OPENED");
		expect(patches(tracker.calls).map((c) => c.body)).toEqual([
			{state: "CLOSED"},
			{state: "OPENED"},
			{state: "CLOSED"},
			{state: "OPENED"},
		]);
	});

	it("APIのエラーは内容付きで失敗し、次の操作は行える", async () => {
		let fail = true;
		const {setClosed} = createBidStateWriter(credentials, (async () =>
			fail
				? Response.json({detail: "Invalid username/password."}, {status: 403})
				: Response.json({state: "CLOSED"})) as typeof fetch);
		await expect(setClosed(1, true)).rejects.toThrow(
			"403: Invalid username/password.",
		);
		fail = false;
		await expect(setClosed(1, true)).resolves.toBeUndefined();
	});
});
