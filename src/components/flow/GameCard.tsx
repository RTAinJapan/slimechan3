"use client";

import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {useState, type ReactNode} from "react";
import {GameMemoPanel} from "@/components/blocks/GameMemoPanel";
import {PeopleList} from "@/components/blocks/PeopleList";
import {TimerTimingPanel} from "@/components/blocks/TimerTimingPanel";
import {VotingPanel, type VotingProps} from "@/components/blocks/VotingPanel";
import {StepHeadline} from "@/components/flow/StepHeadline";
import {endTiming, startTiming} from "@/lib/domain/timing";
import type {Game} from "@/lib/domain/types";

const Section = ({title, children}: {title: string; children: ReactNode}) => (
	<Box sx={{minWidth: 0}}>
		<Typography
			component='h3'
			variant='body2'
			color='text.secondary'
			sx={{mb: 0.5}}
		>
			{title}
		</Typography>
		{children}
	</Box>
);

// 詳細度。手前のゲームほど詳しく、遠いゲームほど要点だけにする。
// - full:    現在のゲーム。タイマータイミングまですべて表示
// - prep:    次のゲーム。準備と声かけに要る情報
// - summary: 次の次のゲーム。未〆の投票と名前だけ（「詳細」で prep まで開ける）
export type GameDetail = "full" | "prep" | "summary";

export const GameCard = ({
	game,
	rank,
	detail,
	nowMs,
	running = false,
	warning,
	voting,
}: {
	game: Game;
	rank: number;
	detail: GameDetail;
	nowMs: number;
	running?: boolean; // 進行中とみなせるか（終了予定までの残りを出す）
	warning?: string;
	voting: Omit<VotingProps, "votings" | "compact">;
}) => {
	// 開いたゲームを記憶する（別のゲームに替わったら畳んだ状態に戻る）。
	const [openPk, setOpenPk] = useState<number | null>(null);
	const open = openPk === game.pk;
	const full = detail === "full";
	const summary = detail === "summary" && !open;

	const hasMemo = !!(game.memo?.owner || game.memo?.content);
	const hasTimer = !!(game.timerTiming?.start || game.timerTiming?.stop);
	// 無い項目は枠を取らず 1 行にまとめる。「未確認」と「無い」は区別できるようにする。
	const missing = [
		full && !hasTimer && "タイマータイミング",
		!game.votings.length && "投票項目",
		!hasMemo && "メモ",
		!game.runners.length && "走者情報",
		!game.commentators.length && "解説",
	].filter((v): v is string => !!v);

	const names = [
		game.runners.length && `走者 ${game.runners.map((r) => r.name).join("、")}`,
		game.commentators.length &&
			`解説 ${game.commentators.map((c) => c.name).join("、")}`,
	]
		.filter(Boolean)
		.join(" ／ ");

	return (
		<Paper
			variant='outlined'
			data-testid={full ? "current-game" : undefined}
			sx={{
				overflow: "hidden",
				flexShrink: 0,
				borderColor: rank === 0 ? "primary.main" : "divider",
			}}
		>
			<StepHeadline
				rank={rank}
				title={game.title}
				time={game.time}
				timing={running ? endTiming(game, nowMs) : startTiming(game, nowMs)}
				meta={[
					game.category,
					game.platform,
					game.est && `EST ${game.est}`,
					full &&
						game.participationForm &&
						`参加形態: ${game.participationForm}`,
				]
					.filter(Boolean)
					.join(" ・ ")}
				action={
					detail === "summary" && (
						<Button
							size='small'
							color='inherit'
							aria-expanded={open}
							endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
							onClick={() => setOpenPk(open ? null : game.pk)}
							sx={{flexShrink: 0}}
						>
							詳細
						</Button>
					)
				}
			/>

			<Stack spacing={full ? 2 : 1.5} sx={{px: 2, py: full ? 2 : 1.5}}>
				{warning && <Alert severity='warning'>{warning}</Alert>}
				{!summary && hasMemo && <GameMemoPanel memo={game.memo} />}
				{full && hasTimer && <TimerTimingPanel timing={game.timerTiming} />}
				{game.votings.length > 0 && (
					<Section title='投票項目'>
						<VotingPanel votings={game.votings} compact={summary} {...voting} />
					</Section>
				)}
				{summary ? (
					names && (
						<Typography variant='body2' color='text.secondary'>
							{names}
						</Typography>
					)
				) : (
					<>
						{(game.runners.length > 0 || game.commentators.length > 0) && (
							<Box
								sx={{
									display: "grid",
									gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
									gap: 2,
								}}
							>
								{game.runners.length > 0 && (
									<Section title='走者'>
										<PeopleList people={game.runners} />
									</Section>
								)}
								{game.commentators.length > 0 && (
									<Section title='解説'>
										<PeopleList people={game.commentators} />
									</Section>
								)}
							</Box>
						)}
						{missing.length > 0 && (
							<Typography variant='body2' color='text.secondary'>
								登録なし: {missing.join("、")}
							</Typography>
						)}
					</>
				)}
			</Stack>
		</Paper>
	);
};
