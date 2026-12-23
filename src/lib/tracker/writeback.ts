import "server-only";

import {findVoteBidId} from "@/lib/domain/votes";
import {env} from "@/lib/env";
import {getGamesData} from "@/lib/xlsx/cache";
import {forgetBidProgress} from "./bids";
import {createBidStateWriter} from "./bidState";

// 投票〆のTrackerへの反映。TRACKER_USERとTRACKER_PASSWORDを設定したときだけ行う。

export type TrackerSyncResult =
	| {tracker: "ok"}
	| {tracker: "disabled"}
	| {tracker: "error"; trackerError: string};

let writer: ReturnType<typeof createBidStateWriter> | null = null;

const getWriter = () => {
	const {trackerApiBase: base, trackerUser, trackerPassword} = env;
	if (!trackerUser || !trackerPassword) {
		throw new Error("TRACKER_USERとTRACKER_PASSWORDの両方を設定してください");
	}
	writer ??= createBidStateWriter({
		base,
		user: trackerUser,
		password: trackerPassword,
	});
	return writer;
};

export const writeVoteClosedToTracker = async (
	voteKey: string,
	closed: boolean,
): Promise<TrackerSyncResult> => {
	if (!env.trackerUser && !env.trackerPassword) return {tracker: "disabled"};
	// Trackerへのリンクが無い投票項目には、対応するbidが無い。
	if (!voteKey.startsWith("bid:")) return {tracker: "disabled"};
	try {
		const w = getWriter();
		// シートに載っている投票だけを操作の対象にする。
		const {games, backups} = await getGamesData();
		const bidId = findVoteBidId([...games, ...backups], voteKey);
		if (bidId === undefined) throw new Error("シートに無い投票です");
		try {
			await w.setClosed(bidId, closed);
		} finally {
			// 失敗時も実際の状態を取り直せるよう、キャッシュを捨てる。
			forgetBidProgress(bidId);
		}
		return {tracker: "ok"};
	} catch (e) {
		const message = e instanceof Error ? e.message : "不明なエラー";
		console.error(`[tracker writeback] ${voteKey}: ${message}`);
		return {tracker: "error", trackerError: message};
	}
};
