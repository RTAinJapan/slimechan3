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
import {useCallback, useEffect, useMemo, useState} from "react";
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
	resolveCurrent,
} from "@/lib/domain/pointer";

// NodeCG以外から現在のゲームを決めているときだけ、その旨を知らせる。
const FALLBACK_MESSAGE = {
	lastKnown: "NodeCG から最後に取得したゲームを表示中",
	manual: "手動で選んだゲームを表示中",
	estimate: "予定時刻から推定したゲームを表示中",
	none: "現在のゲームは未確定",
} as const;

export default function Home() {
	const {linked, manualPk, setManualPk, lastPk, setLastPk} = useAppState();
	const {data: games, error, isLoading} = useGames();
	const pointer = usePointerLive(linked);

	const nowMs = useNow();
	const {done, setSteps} = useDoneSteps(nowMs);

	const list = useMemo(() => games?.games ?? [], [games]);
	const backups = useMemo(() => games?.backups ?? [], [games]);
	const lookup = useMemo(() => buildLookup(list, backups), [list, backups]);

	// NodeCG未接続でもスプレッドシートの時刻から現在を推定する。
	const estimatedPk = useMemo(
		() => (nowMs ? estimateCurrentPk(list, new Date(nowMs)) : null),
		[list, nowMs],
	);

	const {
		pk: currentPk,
		source,
		missingPk,
	} = resolveCurrent({pointer, manualPk, lastPk, estimatedPk, lookup});

	// 切断や連動OFFのあとも同じゲームに留まれるよう控えておく。手動選択は
	// 役目を終えたので消す（残すと、次の切断時に昔選んだゲームへ飛ぶ）。
	useEffect(() => {
		if (source !== "nodecg" || currentPk === null) return;
		if (lastPk !== currentPk) setLastPk(currentPk);
		if (manualPk !== null) setManualPk(null);
	}, [source, currentPk, lastPk, setLastPk, manualPk, setManualPk]);

	const trio = useMemo(
		() => computeTrio(list, currentPk, lookup),
		[list, currentPk, lookup],
	);

	// 手動選択の前/次の矢印。現在位置を基準にgamesを1つずつ移動する。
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

	// 今/次/次の次の投票項目のbid進捗をまとめて取得する。
	const bidIds = useMemo(() => {
		const ids: number[] = [];
		for (const g of [trio.current, trio.next, trio.nextNext]) {
			g?.votings.forEach((v) => {
				if (v.bidId != null) ids.push(v.bidId);
			});
		}
		return ids;
	}, [trio]);
	const {data: bidProgress, mutate: refreshBidProgress} =
		useBidProgress(bidIds);

	// 投票〆トグル。ローカルに即時反映し、サーバーへ送る。サーバーは表示用の状態を
	// 保存したうえで、スプレッドシートの「投票〆た」セルへの書き戻しと、Trackerの
	// 受付状態の切り替えを行う（それぞれ設定時のみ）。失敗した場合のみ警告を出す。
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
						tracker?: "ok" | "disabled" | "error";
						trackerError?: string;
						error?: string;
					};
					if (!res.ok) {
						setSyncMsg(
							`投票〆を保存できませんでした: ${body.error ?? res.status}`,
						);
						return;
					}
					const failures = [
						body.tracker === "error" &&
							`Trackerの投票を${closed ? "〆られませんでした" : "再開できませんでした"}: ${body.trackerError ?? ""}`,
						body.sync === "error" &&
							`スプレッドシート書き戻し失敗: ${body.syncError ?? ""}`,
					].filter(Boolean);
					if (failures.length) setSyncMsg(failures.join("\n"));
					// 受付状態の表示をすぐに更新する。
					if (body.tracker !== "disabled") void refreshBidProgress();
				} catch {
					setSyncMsg(
						"投票〆を保存できませんでした（サーバーに接続できません）",
					);
				}
			})();
		},
		[mutateOverrides, refreshBidProgress],
	);

	const voting = {
		progress: bidProgress,
		overrides: voteOverrides,
		onToggleClose,
	};
	const showStatus =
		!!error || !!games?.stale || (source !== "nodecg" && !!list.length);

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

			{/* 平常時（NodeCGから取得できている間）は何も出さず、例外だけを知らせる。 */}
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
					{source !== "nodecg" && list.length > 0 && (
						<>
							<Typography variant='body2' fontWeight={700}>
								{FALLBACK_MESSAGE[source]}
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
			    順番は左の1本だけを上から下へ読めば分かるようにする。 */}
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
				<Alert
					severity='warning'
					onClose={() => setSyncMsg(null)}
					sx={{whiteSpace: "pre-wrap"}}
				>
					{syncMsg}
				</Alert>
			</Snackbar>
		</Box>
	);
}
