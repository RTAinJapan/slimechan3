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
import {useCallback, useMemo, useState} from "react";
import {FlowList} from "@/components/flow/FlowList";
import {GameSheet} from "@/components/flow/GameSheet";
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
	// NodeCG のゲームがシートに無いときは、画面を空にせず次の手段で表示を続ける。
	const pointedPk = online ? (pointer?.currentPk ?? null) : null;
	const nodecgPk =
		pointedPk !== null && lookup.has(pointedPk) ? pointedPk : null;
	const missingPk =
		pointedPk !== null && nodecgPk === null && list.length > 0
			? pointedPk
			: null;
	const currentPk = nodecgPk ?? manualPk ?? estimatedPk ?? null;

	const trio = useMemo(
		() => computeTrio(list, currentPk, lookup),
		[list, currentPk, lookup],
	);

	// NodeCG 主導でない時は常に手動上書きできるようにする。
	const showManual = nodecgPk === null;
	const fallback =
		manualPk !== null ? "manual" : estimatedPk !== null ? "estimate" : "none";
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
	const [currentSheet, ...nextSheets] = flow
		.map((segment) => segment.game)
		.filter((g) => g !== undefined);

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
					sx={{px: 2, py: 1, borderBottom: 1, borderColor: "divider"}}
				>
					{error && (
						<Alert severity='error' sx={{py: 0}}>
							スプレッドシートを取得できません。シートの共有設定とネット接続を確認してください。
						</Alert>
					)}
					{games?.stale && (
						<Alert severity='warning' sx={{py: 0}}>
							スプレッドシートを更新できず、前回取得した内容を表示しています。
						</Alert>
					)}
					{missingPk !== null && (
						<Alert severity='warning' sx={{py: 0}}>
							NodeCG の現在のゲーム（pk {missingPk}
							）がスプレッドシートにありません。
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

			{games && !currentSheet && (
				<Alert severity='info' sx={{m: 2}}>
					表示できるゲームがありません。スプレッドシートの schedule
					にゲームが入っているか確認してください。
				</Alert>
			)}

			{/* 左 = 進行表（何をするか）、右 = 手元の資料（どうやるか）。
			    順番は左の 1 本だけを上から下へ読めば分かるようにする。 */}
			{currentSheet && (
				<Box
					sx={{
						flexGrow: 1,
						minHeight: 0,
						display: "grid",
						gridTemplateColumns: {
							xs: "minmax(0, 1fr)",
							md: "minmax(0, 5fr) minmax(0, 7fr)",
						},
						gridTemplateRows: {md: "minmax(0, 1fr)"},
					}}
				>
					<Box sx={{overflowY: {md: "auto"}, py: 1.5}}>
						<FlowList
							flow={flow}
							running={!!trio.current}
							nowMs={nowMs}
							overrides={voteOverrides}
							onToggle={setSteps}
						/>
						{trio.currentNotInSchedule && (
							<Alert severity='warning' sx={{mx: 2, mt: 2}}>
								schedule に無いゲームです（バックアップの可能性）。
								次の予定は、NodeCG が schedule
								のゲームに切り替わると表示されます。
							</Alert>
						)}
					</Box>

					<Box
						sx={{
							overflowY: {md: "auto"},
							bgcolor: "background.paper",
							px: 3,
							py: 2.5,
						}}
					>
						<GameSheet game={currentSheet} primary voting={voting} />
						{nextSheets.length > 0 && (
							<Box
								sx={{
									display: "grid",
									gridTemplateColumns: {
										xs: "minmax(0, 1fr)",
										lg: "repeat(2, minmax(0, 1fr))",
									},
									columnGap: 5,
									rowGap: 3,
									mt: 3,
									pt: 2.5,
									borderTop: 1,
									borderColor: "divider",
								}}
							>
								{nextSheets.map((game) => (
									<GameSheet key={game.pk} game={game} voting={voting} />
								))}
							</Box>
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
