import type {BidProgress} from "@/lib/domain/types";

// Tracker API v2のbid応答をBidProgressに変換する純粋ロジック（テスト用に分離）。
// 取得はbids.tsが`/api/v2/bids/<id>/tree/`で行う。treeは選択式投票（bidwar）の
// 選択肢を`options`に入れ子で返すので、1回の取得で済む。

type TrackerBidOption = {name?: string; total?: number};

export type TrackerBidTree = {
	id?: number;
	name?: string;
	description?: string;
	goal?: number | null;
	total?: number;
	state?: string;
	count?: number;
	istarget?: boolean;
	options?: TrackerBidOption[];
};

/** bidのtreeエンドポイントのパス（TrackerのベースURLからの相対） */
export const bidTreePath = (id: number): string => `/api/v2/bids/${id}/tree/`;

export const toBidProgress = (
	id: number,
	bid: TrackerBidTree,
	fetchedAt: number,
): BidProgress => {
	// 選択式投票の親はistarget=false（寄付先にならず、選択肢が寄付先になる）
	const isChoice = bid.istarget === false;
	return {
		bidId: id,
		name: bid.name,
		description: bid.description,
		goal: bid.goal ?? null,
		total: typeof bid.total === "number" ? bid.total : undefined,
		state: bid.state,
		count: typeof bid.count === "number" ? bid.count : undefined,
		isChoice,
		options: isChoice
			? (bid.options ?? [])
					.map((o) => ({
						name: o.name ?? "",
						total: typeof o.total === "number" ? o.total : 0,
					}))
					.filter((o) => o.name)
					.sort((a, b) => b.total - a.total)
			: undefined,
		fetchedAt,
	};
};
