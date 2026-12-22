"use client";

import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {formatTime} from "@/lib/client/format";
import type {BidProgress, VoteOverrides, Voting} from "@/lib/domain/types";
import {isVoteClosed} from "@/lib/domain/votes";
import {NUMERIC_FONT} from "@/lib/theme";

const yen = (n?: number) =>
	typeof n === "number" ? `¥${Math.round(n).toLocaleString()}` : "—";

const STATE_LABEL: Record<string, string> = {
	OPENED: "受付中",
	CLOSED: "締切",
	HIDDEN: "非表示",
};

// 現在の結果。未〆は 1 行 1 選択肢、〆済みは 1 行にまとめる。
const Result = ({
	progress,
	inline,
}: {
	progress?: BidProgress;
	inline: boolean;
}) => {
	if (!progress) return null;
	const {total, count} = progress;
	const goal = progress.goal ?? null;
	const options = progress.options ?? [];

	if (options.length > 0) {
		const topTotal = Math.max(...options.map((o) => o.total));
		// 最高額は太字で強調する（同額なら複数）。
		const isTop = (n: number) => topTotal > 0 && n === topTotal;
		return (
			<Box
				sx={
					inline
						? {display: "flex", flexWrap: "wrap", columnGap: 2}
						: {maxWidth: 360}
				}
			>
				{options.map((o, i) => (
					<Stack
						key={i}
						direction='row'
						justifyContent='space-between'
						spacing={1}
					>
						<Typography variant='body2' fontWeight={isTop(o.total) ? 700 : 400}>
							{o.name}
						</Typography>
						<Typography
							variant='body2'
							fontWeight={isTop(o.total) ? 700 : 400}
							sx={{fontFamily: NUMERIC_FONT}}
						>
							{yen(o.total)}
						</Typography>
					</Stack>
				))}
			</Box>
		);
	}
	if (goal === null && total == null) return null;
	return (
		// 目標額型: バーは出さず、達成率(%)と金額を表示する。
		<Typography variant='body2'>
			{goal !== null && goal > 0 && typeof total === "number" && (
				<Typography
					component='span'
					variant='body2'
					fontWeight={700}
					sx={{mr: 1}}
				>
					達成率 {Math.floor((total / goal) * 100)}%
				</Typography>
			)}
			現在 {yen(total)}
			{goal !== null && ` / 目標 ${yen(goal)}`}
			{count != null && `（${count}件）`}
		</Typography>
	);
};

const VotingItem = ({
	voting,
	progress,
	closed,
	onToggleClose,
}: {
	voting: Voting;
	progress?: BidProgress;
	closed: boolean;
	onToggleClose?: (key: string, closed: boolean) => void;
}) => {
	const description =
		progress?.description || voting.description || progress?.name;
	// 説明の後ろに添える状態。「公開」は当たり前なので出さず、非公開だけ知らせる。
	const states = [
		progress?.state && (STATE_LABEL[progress.state] ?? progress.state),
		voting.isPublic === false && "非公開",
	].filter(Boolean);

	return (
		<Box sx={{display: "flex", alignItems: "flex-start", gap: 2}}>
			<Box sx={{flexGrow: 1, minWidth: 0}}>
				<Typography
					fontWeight={closed ? 400 : 700}
					color={closed ? "text.secondary" : "text.primary"}
					sx={{whiteSpace: "pre-wrap"}}
				>
					{description ?? "説明の登録なし"}
				</Typography>
				{/* 〆る「きっかけ」。未〆の間は説明と同じ強さで見せる。 */}
				{voting.closeTiming && (
					<Typography
						fontWeight={closed ? 400 : 700}
						color={closed ? "text.secondary" : "text.primary"}
					>
						〆は{voting.closeTiming}
					</Typography>
				)}
				<Result progress={progress} inline={closed} />
				<Typography
					component='div'
					variant='body2'
					color='text.secondary'
					sx={{display: "flex", flexWrap: "wrap", columnGap: 1.5}}
				>
					{states.length > 0 && <span>{states.join("、")}</span>}
					{progress?.fetchedAt && (
						<span>{formatTime(progress.fetchedAt)} 時点</span>
					)}
					{voting.trackerLink && (
						<Link href={voting.trackerLink} target='_blank' rel='noopener'>
							Tracker を開く
						</Link>
					)}
				</Typography>
			</Box>
			<FormControlLabel
				sx={{
					flexShrink: 0,
					m: 0,
					pr: 1.5,
					border: 1,
					borderRadius: 1,
					borderColor: closed ? "transparent" : "text.primary",
				}}
				control={
					<Checkbox
						size='small'
						checked={closed}
						disabled={!onToggleClose}
						onChange={(e) => onToggleClose?.(voting.key, e.target.checked)}
						slotProps={{
							input: {"aria-label": `投票〆: ${description ?? voting.key}`},
						}}
					/>
				}
				label='投票〆'
			/>
		</Box>
	);
};

export type VotingProps = {
	votings: Voting[];
	progress?: Record<number, BidProgress>;
	overrides?: VoteOverrides;
	onToggleClose?: (key: string, closed: boolean) => void;
};

export const VotingPanel = ({
	votings,
	progress,
	overrides,
	onToggleClose,
}: VotingProps) => (
	// 並び順はシートのまま固定する（〆た瞬間に項目が動くと押し間違える）。
	<Stack spacing={1.5}>
		{votings.map((v) => (
			<VotingItem
				key={v.key}
				voting={v}
				progress={v.bidId != null ? progress?.[v.bidId] : undefined}
				closed={isVoteClosed(v, overrides)}
				onToggleClose={onToggleClose}
			/>
		))}
	</Stack>
);
