"use client";

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type {ReactNode} from "react";
import {VotingPanel, type VotingProps} from "@/components/blocks/VotingPanel";
import type {Commentator, Game} from "@/lib/domain/types";
import {NUMERIC_FONT} from "@/lib/theme";

// 走者・解説の一覧。参加方法は解説者のみが持つ。
const People = ({people}: {people: Commentator[]}) => (
	<Stack spacing={0.75}>
		{people.map((p, i) => (
			<Box
				key={`${p.name}-${i}`}
				sx={{
					display: "flex",
					flexWrap: "wrap",
					alignItems: "baseline",
					columnGap: 1.5,
					overflowWrap: "anywhere",
				}}
			>
				<Typography fontWeight={700}>{p.name}</Typography>
				{p.discordId && (
					<Typography variant='body2' color='text.secondary'>
						Discord: {p.discordId}
					</Typography>
				)}
				{p.participationMethod && (
					<Typography variant='body2' color='text.secondary'>
						{p.participationMethod}
					</Typography>
				)}
			</Box>
		))}
	</Stack>
);

// 1 ゲーム分の手元資料。見出し列と内容列の 2 列にそろえ、枠は使わない。
// 並びは タイマー → 投票 → 走者/解説 → メモ。
export const GameSheet = ({
	game,
	primary = false,
	voting,
}: {
	game: Game;
	primary?: boolean; // 現在のゲーム。大きく、タイマータイミングも表示する
	voting: Omit<VotingProps, "votings">;
}) => {
	const {memos, timerTiming: timer} = game;
	const rows: {label: string; content: ReactNode}[] = [];
	const missing: string[] = [];
	const add = (label: string, present: boolean, content: ReactNode) => {
		if (present) rows.push({label, content});
		else missing.push(label);
	};

	if (primary) {
		// 配信席がその瞬間に操作するための情報なので、資料の中で最も大きくする。
		const cue = (text?: string) => (
			<Typography
				sx={{
					fontSize: "1.375rem",
					fontWeight: 700,
					lineHeight: 1.4,
					whiteSpace: "pre-wrap",
				}}
			>
				{text}
			</Typography>
		);
		add("タイマースタート", !!timer?.start, cue(timer?.start));
		add(
			"タイマーストップ",
			!!timer?.stop,
			<>
				{cue(timer?.stop)}
				{timer?.referenceVideo && (
					<Link
						href={timer.referenceVideo}
						target='_blank'
						rel='noopener'
						variant='body2'
					>
						参考動画を見る
					</Link>
				)}
			</>,
		);
	}
	add(
		"投票",
		game.votings.length > 0,
		<VotingPanel votings={game.votings} {...voting} />,
	);
	add("走者", game.runners.length > 0, <People people={game.runners} />);
	add(
		"解説",
		game.commentators.length > 0,
		<People people={game.commentators} />,
	);

	// メモは長さがまちまちなので最後に置き、ほかの項目を画面外へ押し出さないようにする。
	add(
		"メモ",
		memos.length > 0,
		<Stack spacing={1.5}>
			{memos.map((memo, i) => (
				// 1 行を 40 字程度に抑え、長いメモでも行を見失わないようにする。
				<Box key={i} sx={{maxWidth: "42em"}}>
					{/* 自分宛てかを先に判断できるよう、担当を先頭に置く。 */}
					{memo.owner && <Typography fontWeight={700}>{memo.owner}</Typography>}
					{memo.content && (
						<Typography sx={{whiteSpace: "pre-wrap", overflowWrap: "anywhere"}}>
							{memo.content}
						</Typography>
					)}
				</Box>
			))}
		</Stack>,
	);

	const facts = [
		game.category,
		game.platform,
		game.est && `EST ${game.est}`,
		game.participationForm,
	].filter((v): v is string => !!v);

	return (
		<Box component='section' aria-label={game.title} sx={{minWidth: 0}}>
			<Typography
				component='h2'
				sx={{
					fontSize: primary ? "1.625rem" : "1.25rem",
					fontWeight: 700,
					lineHeight: 1.35,
					overflowWrap: "anywhere",
				}}
			>
				{game.title}
			</Typography>
			<Box
				sx={{
					display: "flex",
					flexWrap: "wrap",
					columnGap: 2.5,
					mt: 0.5,
					color: "text.secondary",
					fontFamily: NUMERIC_FONT,
					fontSize: "0.9375rem",
				}}
			>
				{facts.map((f) => (
					<span key={f}>{f}</span>
				))}
			</Box>

			<Box
				component='dl'
				sx={{
					display: "grid",
					gridTemplateColumns: {
						xs: "minmax(0, 1fr)",
						sm: `${primary ? "8em" : "3em"} minmax(0, 1fr)`,
					},
					columnGap: 2,
					rowGap: {xs: 0.5, sm: primary ? 2 : 1.5},
					mt: 2,
					mb: 0,
				}}
			>
				{rows.map(({label, content}) => (
					<Box key={label} sx={{display: "contents"}}>
						<Typography component='dt' color='text.secondary'>
							{label}
						</Typography>
						<Box component='dd' sx={{m: 0, mb: {xs: 1.5, sm: 0}, minWidth: 0}}>
							{content}
						</Box>
					</Box>
				))}
			</Box>
			{/* 「見落とした」と「登録が無い」を区別できるよう、無い項目は明記する。 */}
			{missing.length > 0 && (
				<Typography variant='body2' color='text.secondary' sx={{mt: 1.5}}>
					{missing.join("、")}の登録はありません
				</Typography>
			)}
		</Box>
	);
};
