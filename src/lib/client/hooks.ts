"use client";

import {useCallback, useEffect, useMemo, useState} from "react";
import useSWR from "swr";
import type {BidProgress, GamesData, VoteOverrides} from "@/lib/domain/types";
import {activeDone, type DoneRecord} from "@/lib/domain/flow";
import type {Pointer} from "@/lib/nodecg/types";
import type {ClientConfig} from "@/lib/sheets/locate";

const fetcher = async (url: string) => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`request failed: ${res.status}`);
	return res.json();
};

// xlsx は更新頻度が低いので 30 秒間隔。
export const useGames = () =>
	useSWR<GamesData>("/api/games", fetcher, {
		refreshInterval: 30_000,
		revalidateOnFocus: false,
	});

// NodeCG ポインタ。SSE(/api/pointer/stream) で変化を即時受信し、
// SSE 不通時の保険として 15 秒間隔のポーリングを併用する。連動 OFF 時は停止。
export const usePointerLive = (enabled: boolean): Pointer | undefined => {
	const {data: polled} = useSWR<Pointer>(
		enabled ? "/api/pointer" : null,
		fetcher,
		{refreshInterval: 15_000, revalidateOnFocus: false},
	);

	const [sse, setSse] = useState<Pointer | undefined>(undefined);
	useEffect(() => {
		if (!enabled) {
			setSse(undefined);
			return;
		}
		const es = new EventSource("/api/pointer/stream");
		es.onmessage = (ev) => {
			try {
				setSse(JSON.parse(ev.data) as Pointer);
			} catch {
				// 壊れたイベントは無視する。
			}
		};
		// 切断中は古い SSE 値を捨ててポーリング値へフォールバックする。
		// 再接続は EventSource が自動で行う。
		es.onerror = () => setSse(undefined);
		return () => es.close();
	}, [enabled]);

	return sse ?? polled;
};

// 投票項目の進捗（Tracker）。bid 単位 7 秒キャッシュなので ~7 秒間隔で十分。
export const useBidProgress = (ids: number[]) => {
	const sorted = [...new Set(ids)].sort((a, b) => a - b);
	const key = sorted.length ? `/api/bids?ids=${sorted.join(",")}` : null;
	return useSWR<Record<number, BidProgress>>(key, fetcher, {
		refreshInterval: 7_000,
		revalidateOnFocus: false,
	});
};

// 投票〆トグルのオーバーライド。
export const useVoteOverrides = () =>
	useSWR<VoteOverrides>("/api/votes", fetcher, {
		refreshInterval: 10_000,
		revalidateOnFocus: false,
	});

// クライアント向けの公開設定（ランタイム配信）。
export const useClientConfig = () =>
	useSWR<ClientConfig>("/api/client-config", fetcher, {
		revalidateOnFocus: false,
	});

// 現在時刻。SSR とのズレを避けるため、マウント前は 0 を返す。
export const useNow = (intervalMs = 10_000): number => {
	const [nowMs, setNowMs] = useState(0);
	useEffect(() => {
		setNowMs(Date.now());
		const id = setInterval(() => setNowMs(Date.now()), intervalMs);
		return () => clearInterval(id);
	}, [intervalMs]);
	return nowMs;
};

const LS_DONE = "slimechan3:doneSteps";

// 「済んだ」にした進行。リロードや NodeCG の切り替えをまたいで手順の位置を
// 失わないよう、このブラウザに保存する。
export const useDoneSteps = (nowMs: number) => {
	const [record, setRecord] = useState<DoneRecord>({});
	useEffect(() => {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(LS_DONE) ?? "{}");
			if (saved && typeof saved === "object" && !Array.isArray(saved)) {
				setRecord(saved as DoneRecord);
			}
		} catch {
			// 壊れた保存値は無視する。
		}
	}, []);

	const setSteps = useCallback((keys: string[], isDone: boolean) => {
		const now = Date.now();
		setRecord((prev) => {
			const next: DoneRecord = {};
			// 保存のついでに失効した記録を捨て、溜まり続けないようにする。
			for (const key of activeDone(prev, now)) next[key] = prev[key] ?? now;
			for (const key of keys) {
				if (isDone) next[key] = now;
				else delete next[key];
			}
			localStorage.setItem(LS_DONE, JSON.stringify(next));
			return next;
		});
	}, []);

	const done = useMemo(() => activeDone(record, nowMs), [record, nowMs]);
	return {done, setSteps};
};
