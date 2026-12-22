"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import {useRef} from "react";
import {formatClock} from "@/lib/client/format";
import type {FlowSegment} from "@/lib/domain/flow";
import {
	deadlineTiming,
	endTimeMs,
	endTiming,
	startTiming,
} from "@/lib/domain/timing";
import type {VoteOverrides} from "@/lib/domain/types";
import {countOpenVotes} from "@/lib/domain/votes";
import {NUMERIC_FONT} from "@/lib/theme";

// RTA のタイマーの区間リストにならった進行表。上から下へ 1 本に並べ、
// 「今」の帯だけが行を下りていく。行の順番は動かない。

const RANK_LABEL = ["今", "次", "その次"];
const TITLE_SIZE = [
	"clamp(1.5rem, 5.6cqi, 2.75rem)",
	"clamp(1.375rem, 4cqi, 2rem)",
	"clamp(1.25rem, 3.2cqi, 1.5rem)",
];
const LABEL_SIZE = ["2.5rem", "1.75rem", "1.25rem"];

// 数字だけを大きくして、単位より先に値が目に入るようにする。
const BigTiming = ({text}: {text: string}) => (
	<Box component='span' sx={{fontFamily: NUMERIC_FONT, fontWeight: 700}}>
		{text.split(/(\d+)/).map((part, i) => (
			<Box
				key={i}
				component='span'
				sx={{fontSize: /\d/.test(part) ? "2.25rem" : "1.125rem", mx: "1px"}}
			>
				{part}
			</Box>
		))}
	</Box>
);

type Row = {
	key: string;
	title: string;
	time?: string;
	rank: number | null; // null = 済み
	timing: string | null;
	timeNote?: string; // 「今」の行で時刻に添える説明
	openVotes: number;
	eventKey?: string; // 進行イベントのみ（「済んだ」にできる）
};

export const FlowList = ({
	flow,
	running,
	nowMs,
	overrides,
	onToggle,
}: {
	flow: FlowSegment[];
	running: boolean; // 先頭のゲームが始まっているとみなせるか
	nowMs: number;
	overrides?: VoteOverrides;
	onToggle: (keys: string[], done: boolean) => void;
}) => {
	const rows: Row[] = flow.flatMap((segment, i) => {
		const {game, gameRank} = segment;
		const out: Row[] = segment.events.map(({key, event, rank}) => ({
			key,
			eventKey: key,
			title: event.title,
			time: event.time,
			rank,
			// 時刻の無い進行は多い。続くゲームの開始予定を締切として示す。
			...(event.time || !game?.time
				? {
						timing: startTiming(event, nowMs),
						timeNote: event.time && `${event.time} 開始予定`,
					}
				: {
						timing: rank === 0 ? deadlineTiming(game, nowMs) : null,
						timeNote: `${game.time} に次のゲームの開始予定`,
					}),
			openVotes: 0,
		}));
		if (game && gameRank !== undefined) {
			const end = endTimeMs(game);
			const isRunning = running && i === 0 && gameRank === 0;
			out.push({
				key: segment.key,
				title: game.title,
				time: game.time,
				rank: gameRank,
				timing: isRunning ? endTiming(game, nowMs) : startTiming(game, nowMs),
				timeNote:
					isRunning && end !== null
						? `${formatClock(end)} 終了予定`
						: game.time && `${game.time} 開始予定`,
				openVotes: countOpenVotes(game, overrides),
			});
		}
		return out;
	});

	// 「済んだ」を押すと次の行のボタンが近くへ来る。勢いで 2 回押しても
	// 続きの手順まで済みにならないよう、直後の操作は受け付けない。
	const lastDoneAt = useRef(0);
	const markDone = (key: string) => {
		const now = Date.now();
		if (now - lastDoneAt.current < 600) return;
		lastDoneAt.current = now;
		onToggle([key], true);
	};

	return (
		<Box
			component='ol'
			aria-label='進行表'
			sx={{listStyle: "none", m: 0, p: 0, containerType: "inline-size"}}
		>
			{rows.map((row) => {
				const {rank, eventKey} = row;
				const done = rank === null;
				const isNow = rank === 0;
				const near = rank !== null && rank <= 2;
				const voteNote =
					row.openVotes > 0 ? `未〆の投票が${row.openVotes}件` : null;
				return (
					<Box
						component='li'
						key={row.key}
						aria-current={isNow ? "step" : undefined}
						sx={{
							display: "grid",
							gridTemplateColumns: "72px minmax(0, 1fr) auto",
							columnGap: 1.5,
							alignItems: "center",
							px: 2,
							py: isNow ? 2.5 : near ? 1.75 : 1,
							bgcolor: isNow ? "primary.main" : "transparent",
							color: isNow
								? "primary.contrastText"
								: done
									? "text.secondary"
									: "text.primary",
							// 操作に応えて「今」の帯が隣の行へ移るのを見せる。
							transition: "background-color .25s, padding .25s",
							"@media (prefers-reduced-motion: reduce)": {
								transition: "none",
							},
						}}
					>
						<Typography
							component='span'
							sx={{
								fontWeight: 700,
								lineHeight: 1.1,
								whiteSpace: "nowrap",
								fontSize: (rank !== null && LABEL_SIZE[rank]) || "0.875rem",
							}}
						>
							{done ? "済み" : RANK_LABEL[rank]}
						</Typography>

						<Box sx={{minWidth: 0}}>
							<Typography
								data-step-title
								sx={{
									fontWeight: near ? 700 : 400,
									lineHeight: 1.3,
									overflowWrap: "anywhere",
									// 語の途中で折り返さない（「スポンサ/ー枠」を防ぐ）。
									wordBreak: "auto-phrase",
									lineBreak: "strict",
									fontSize: (rank !== null && TITLE_SIZE[rank]) || "1.125rem",
									textDecoration: done ? "line-through" : undefined,
								}}
							>
								{row.title}
							</Typography>
							{isNow && (
								<Box
									sx={{
										display: "flex",
										flexWrap: "wrap",
										alignItems: "baseline",
										columnGap: 2,
									}}
								>
									{row.timing && <BigTiming text={row.timing} />}
									{row.timeNote && (
										<Typography component='span'>{row.timeNote}</Typography>
									)}
								</Box>
							)}
							{voteNote && !done && (
								<Typography variant={isNow ? "body1" : "body2"}>
									{voteNote}
								</Typography>
							)}
						</Box>

						<Box sx={{display: "flex", alignItems: "center", gap: 1.5}}>
							{!isNow && !done && (
								<Box
									sx={{
										textAlign: "right",
										fontFamily: NUMERIC_FONT,
										lineHeight: 1.4,
									}}
								>
									<Box sx={{fontWeight: near ? 700 : 400}}>{row.time}</Box>
									{near && row.timing && (
										<Box sx={{fontSize: "0.875rem", color: "text.secondary"}}>
											{row.timing}
										</Box>
									)}
								</Box>
							)}
							{/* 遠い手順にはボタンを出さず、押せるものを手前だけに絞る。 */}
							{eventKey && (near || done) && (
								<Button
									variant={isNow ? "contained" : done ? "text" : "outlined"}
									size={isNow ? "large" : "small"}
									onClick={() =>
										done ? onToggle([eventKey], false) : markDone(eventKey)
									}
									aria-label={`${row.title}を${done ? "未処理に戻す" : "済みにする"}`}
									sx={{
										minWidth: 72,
										...(isNow && {
											bgcolor: "#ffffff",
											color: "#000000",
											fontSize: "1.25rem",
											fontWeight: 700,
											px: 3,
											py: 1.5,
											"&:hover": {bgcolor: "#e6ebff"},
											"&.Mui-focusVisible": {
												outline: "3px solid #ffffff",
												outlineOffset: 3,
											},
										}),
									}}
								>
									{done ? "戻す" : "済んだ"}
								</Button>
							)}
						</Box>
					</Box>
				);
			})}
		</Box>
	);
};
