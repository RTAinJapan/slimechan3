"use client";

import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import {Fragment, useCallback, useMemo, useState} from "react";
import {EventsCard} from "@/components/flow/EventsCard";
import {GameCard} from "@/components/flow/GameCard";
import {ManualGamePicker} from "@/components/ManualGamePicker";
import {MenuBar} from "@/components/MenuBar";
import {useAppState} from "@/components/Providers";
import {
	useBidProgress,
	useDoneSteps,
	useGames,
	useNow,
	usePointerLive,
	useVoteOverrides,
} from "@/lib/client/hooks";
import {buildFlow} from "@/lib/domain/flow";
import {
	buildLookup,
	computeTrio,
	estimateCurrentPk,
} from "@/lib/domain/pointer";

// NodeCG 以外から現在のゲームを決めているときだけ、その旨を知らせる。
const FALLBACK_MESSAGE = {
	manual: "手動で選んだゲームを表示中",
	estimate: "予定時刻から推定したゲームを表示中",
	none: "現在のゲームは未確定",
} as const;

export default function Home() {
	const {linked, manualPk, setManualPk} = useAppState();
	const {data: games, error, isLoading} = useGames();
	const pointer = usePointerLive(linked);

	const nowMs = useNow();
	const {done, setSteps} = useDoneSteps();

	const online = linked && !!pointer?.online;
	const list = useMemo(() => games?.games ?? [], [games]);
	const backups = useMemo(() => games?.backups ?? [], [games]);
	const lookup = useMemo(() => buildLookup(list, backups), [list, backups]);

	// NodeCG 未接続でもスプレッドシートの時刻から現在を推定する。
	const estimatedPk = useMemo(
		() => (nowMs ? estimateCurrentPk(list, new Date(nowMs)) : null),
		[list, nowMs],
	);

	// 優先順位: NodeCG（接続中）> 手動選択 > 時刻推定。
	const nodecgPk = online ? (pointer?.currentPk ?? null) : null;
	const currentPk = nodecgPk ?? manualPk ?? estimatedPk ?? null;

	const trio = useMemo(
		() => computeTrio(list, currentPk, lookup),
		[list, currentPk, lookup],
	);

	// NodeCG 主導でない時は常に手動上書きできるようにする。
	const showManual = nodecgPk === null;
	const fallback =
		manualPk !== null ? "manual" : estimatedPk !== null ? "estimate" : "none";
	const warning = trio.currentNotInSchedule
		? "このゲームは schedule に存在しません（バックアップの可能性）。"
		: undefined;

	// 手動選択の前/次の矢印。現在位置を基準に games を 1 つずつ移動する。
	const currentIndex = useMemo(
		() => list.findIndex((g) => g.pk === currentPk),
		[list, currentPk],
	);
	const stepTo = useCallback(
		(delta: number) => {
			if (!list.length) return;
			const base = currentIndex >= 0 ? currentIndex : delta > 0 ? -1 : 0;
			const next = Math.min(list.length - 1, Math.max(0, base + delta));
			const target = list[next];
			if (target) setManualPk(target.pk);
		},
		[list, currentIndex, setManualPk],
	);
	const prevDisabled = !list.length || currentIndex === 0;
	const nextDisabled = !list.length || currentIndex === list.length - 1;

	// 進行イベントとゲームを実施順に並べ、「今 / 次 / その次」を割り当てる。
	const trailingEvents = games?.trailingEvents;
	const flow = useMemo(
		() => buildFlow(trio, trailingEvents ?? [], done),
		[trio, trailingEvents, done],
	);
	const [primary, ...upcoming] = flow;

	// 今/次/次の次の投票項目の bid 進捗をまとめて取得する。
	const bidIds = useMemo(() => {
		const ids: number[] = [];
		for (const g of [trio.current, trio.next, trio.nextNext]) {
			g?.votings.forEach((v) => {
				if (v.bidId != null) ids.push(v.bidId);
			});
		}
		return ids;
	}, [trio]);
	const {data: bidProgress} = useBidProgress(bidIds);

	// 投票〆トグル。ローカルに即時反映し、サーバーへ送る。サーバーは表示用の状態を
	// 保存したうえで、スプレッドシートの「投票〆た」セルだけを書き戻す
	// （サービスアカウント）。書き戻しに失敗した場合のみ警告を出す。
	const {data: voteOverrides, mutate: mutateOverrides} = useVoteOverrides();
	const [syncMsg, setSyncMsg] = useState<string | null>(null);
	const onToggleClose = useCallback(
		(key: string, closed: boolean) => {
			void mutateOverrides((cur) => ({...(cur ?? {}), [key]: closed}), {
				revalidate: false,
			});
			void (async () => {
				try {
					const res = await fetch("/api/votes", {
						method: "POST",
						headers: {"Content-Type": "application/json"},
						body: JSON.stringify({key, closed}),
					});
					const body = (await res.json()) as {
						sync?: "ok" | "disabled" | "error";
						syncError?: string;
						error?: string;
					};
					if (!res.ok) {
						setSyncMsg(
							`投票〆を保存できませんでした: ${body.error ?? res.status}`,
						);
					} else if (body.sync === "error") {
						setSyncMsg(`スプレッドシート書き戻し失敗: ${body.syncError ?? ""}`);
					}
				} catch {
					setSyncMsg(
						"投票〆を保存できませんでした（サーバーに接続できません）",
					);
				}
			})();
		},
		[mutateOverrides],
	);

	const voting = {
		progress: bidProgress,
		overrides: voteOverrides,
		onToggleClose,
	};
	const columnSx = {
		minWidth: 0,
		minHeight: 0,
		overflowY: {md: "auto"},
		display: "flex",
		flexDirection: "column",
		gap: 1.5,
	} as const;
	const showStatus = !!error || !!games?.stale || (showManual && !!list.length);

	return (
		<Box
			sx={{
				height: {md: "100vh"},
				minHeight: "100vh",
				display: "flex",
				flexDirection: "column",
			}}
		>
			<MenuBar online={pointer?.online} />

			{/* 平常時（NodeCG から取得できている間）は何も出さず、例外だけを知らせる。 */}
			{showStatus && (
				<Stack
					direction='row'
					spacing={1.5}
					alignItems='center'
					flexWrap='wrap'
					useFlexGap
					sx={{px: 2, pt: 1.5}}
				>
					{error && (
						<Alert severity='error' sx={{py: 0}}>
							スプレッドシートを取得できません。
						</Alert>
					)}
					{games?.stale && (
						<Alert severity='warning' sx={{py: 0}}>
							データ更新が停止しています（直近のキャッシュを表示中）。
						</Alert>
					)}
					{showManual && list.length > 0 && (
						<>
							<Typography variant='body2' fontWeight={700}>
								{FALLBACK_MESSAGE[fallback]}
							</Typography>
							<Stack direction='row' spacing={0.5} alignItems='center'>
								<Tooltip title='前のゲーム'>
									<span>
										<IconButton
											size='small'
											aria-label='前のゲーム'
											onClick={() => stepTo(-1)}
											disabled={prevDisabled}
										>
											<ChevronLeftIcon />
										</IconButton>
									</span>
								</Tooltip>
								<ManualGamePicker
									games={list}
									value={manualPk}
									onChange={setManualPk}
								/>
								<Tooltip title='次のゲーム'>
									<span>
										<IconButton
											size='small'
											aria-label='次のゲーム'
											onClick={() => stepTo(1)}
											disabled={nextDisabled}
										>
											<ChevronRightIcon />
										</IconButton>
									</span>
								</Tooltip>
							</Stack>
						</>
					)}
				</Stack>
			)}

			{isLoading && <LinearProgress />}

			{games && !primary && (
				<Alert severity='info' sx={{m: 2}}>
					表示できるゲームがありません。スプレッドシートの schedule
					を確認してください。
				</Alert>
			)}

			{/* 時間は「左列を上から下 → 右列を上から下」に流れる。
			    「済んだ」にしてもカードは動かさず、「今」の強調だけが先へ移る。 */}
			{primary && (
				<Box
					sx={{
						flexGrow: 1,
						minHeight: 0,
						display: "grid",
						gridTemplateColumns: {
							xs: "minmax(0, 1fr)",
							md: "minmax(0, 3fr) minmax(0, 2fr)",
						},
						gridTemplateRows: {md: "minmax(0, 1fr)"},
						gap: 2,
						p: 2,
					}}
				>
					<Box sx={columnSx}>
						<EventsCard
							events={primary.events}
							nowMs={nowMs}
							large
							onToggle={setSteps}
						/>
						{primary.game && (
							<GameCard
								game={primary.game}
								rank={primary.gameRank ?? 0}
								detail='full'
								nowMs={nowMs}
								running={!!trio.current && primary.gameRank === 0}
								warning={warning}
								voting={voting}
							/>
						)}
					</Box>

					<Box sx={columnSx}>
						{upcoming.map((segment, i) => (
							<Fragment key={segment.key}>
								<EventsCard
									events={segment.events}
									nowMs={nowMs}
									onToggle={setSteps}
								/>
								{segment.game && (
									<GameCard
										game={segment.game}
										rank={segment.gameRank ?? 0}
										detail={i === 0 ? "prep" : "summary"}
										nowMs={nowMs}
										voting={voting}
									/>
								)}
							</Fragment>
						))}
						{!upcoming.length && (
							<Typography color='text.secondary' sx={{p: 2}}>
								{trio.currentNotInSchedule
									? "schedule に無いゲームのため、次の予定を特定できません。"
									: "この後の予定はありません。"}
							</Typography>
						)}
					</Box>
				</Box>
			)}

			<Snackbar
				open={!!syncMsg}
				autoHideDuration={6000}
				onClose={() => setSyncMsg(null)}
				anchorOrigin={{vertical: "bottom", horizontal: "center"}}
			>
				<Alert severity='warning' onClose={() => setSyncMsg(null)}>
					{syncMsg}
				</Alert>
			</Snackbar>
		</Box>
	);
}
