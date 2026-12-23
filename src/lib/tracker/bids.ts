import "server-only";

import type {BidProgress} from "@/lib/domain/types";
import {env} from "@/lib/env";
import {
	bidTreePath,
	toBidProgress,
	type TrackerBidTree,
} from "@/lib/tracker/bidProgress";

// Tracker API v2（`/api/v2/bids/<id>/tree/`）から投票項目の進捗を取得する。
// bid単位で短時間キャッシュ（既定7秒）し、trackerへの負荷を抑える。
// （v1の`/api/v1/search/`はTracker側で廃止済み）

type Entry = {at: number; value: BidProgress | null};
const cache = new Map<number, Entry>();

/** 次の取得でTrackerから取り直すよう、キャッシュを捨てる */
export const forgetBidProgress = (id: number): void => {
	cache.delete(id);
};

const fetchBid = async (id: number): Promise<BidProgress | null> => {
	const res = await fetch(`${env.trackerApiBase}${bidTreePath(id)}`, {
		cache: "no-store",
		headers: {Accept: "application/json"},
	});
	// 存在しない（または非公開の）bidはnullとしてキャッシュする
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`tracker ${res.status}`);
	return toBidProgress(id, (await res.json()) as TrackerBidTree, Date.now());
};

const getOne = async (id: number): Promise<BidProgress | null> => {
	const now = Date.now();
	const hit = cache.get(id);
	if (hit && now - hit.at < env.bidCacheMs) return hit.value;
	try {
		const value = await fetchBid(id);
		cache.set(id, {at: Date.now(), value});
		return value;
	} catch {
		// 失敗時は直近キャッシュがあればそれを返す。
		return hit?.value ?? null;
	}
};

export const getBidProgress = async (
	ids: number[],
): Promise<Record<number, BidProgress>> => {
	const unique = [...new Set(ids.filter((n) => Number.isFinite(n)))];
	const results = await Promise.all(unique.map((id) => getOne(id)));
	const out: Record<number, BidProgress> = {};
	results.forEach((r) => {
		if (r) out[r.bidId] = r;
	});
	return out;
};
