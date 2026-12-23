// Tracker API v2でbidの受付状態（OPENED / CLOSED）を切り替える。
// fetchを引数で受け取り、I/Oを差し替えて単体テストできるようにしている
// （server-onlyをimportしないこと）。

export type TrackerCredentials = {
	base: string; // TrackerのベースURL（末尾の/なし）
	user: string;
	password: string;
};

const TIMEOUT_MS = 10_000;

// DRFのエラー応答（{detail}または{項目名: [理由]}）を1行にする。
const describe = async (res: Response): Promise<string> => {
	try {
		const body = (await res.json()) as Record<string, unknown>;
		return typeof body.detail === "string"
			? body.detail
			: Object.values(body).flat().map(String).join(" ");
	} catch {
		return res.statusText;
	}
};

export const createBidStateWriter = (
	{base, user, password}: TrackerCredentials,
	fetchImpl: typeof fetch = fetch,
) => {
	const token = Buffer.from(`${user}:${password}`, "utf8").toString("base64");
	const queue = new Map<number, Promise<void>>();

	const request = async (id: number, body?: {state: string}) => {
		const res = await fetchImpl(`${base}/api/v2/bids/${id}/`, {
			method: body ? "PATCH" : "GET",
			headers: {
				Accept: "application/json",
				Authorization: `Basic ${token}`,
				...(body && {"Content-Type": "application/json"}),
			},
			body: body && JSON.stringify(body),
			cache: "no-store",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) throw new Error(`${res.status}: ${await describe(res)}`);
		return ((await res.json()) as {state?: string}).state;
	};

	const apply = async (id: number, closed: boolean): Promise<void> => {
		const want = closed ? "CLOSED" : "OPENED";
		const current = await request(id);
		if (current === want) return;
		// HIDDENなどをOPENED / CLOSEDにすると公開されてしまうため、触らない。
		if (current !== "OPENED" && current !== "CLOSED") {
			throw new Error(`公開されていない投票です（${current ?? "状態不明"}）`);
		}
		// Trackerは200を返しても状態を変えないことがある（目標額に達した投票の再開など）。
		const after = await request(id, {state: want});
		if (after !== want) {
			throw new Error(
				closed
					? `〆られませんでした（${after ?? "状態不明"}のまま）`
					: "受付中に戻せませんでした（目標額に達した投票は自動で締め切られます）",
			);
		}
	};

	// 同じbidへの操作は受け付けた順に1つずつ行い、最後の操作が最終状態になるようにする。
	const setClosed = (id: number, closed: boolean): Promise<void> => {
		const previous = queue.get(id) ?? Promise.resolve();
		const task = previous.catch(() => {}).then(() => apply(id, closed));
		queue.set(id, task);
		const cleanup = () => {
			if (queue.get(id) === task) queue.delete(id);
		};
		task.then(cleanup, cleanup);
		return task;
	};

	return {setClosed};
};
