"use client";

import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {formatTime} from "@/lib/client/format";
import type {BidProgress, VoteOverrides, Voting} from "@/lib/domain/types";

const yen = (n?: number) =>
	typeof n === "number" ? `¥${Math.round(n).toLocaleString()}` : "—";

const STATE_LABEL: Record<
	string,
	{label: string; color: "success" | "default" | "warning"}
> = {
	OPENED: {label: "受付中", color: "success"},
	CLOSED: {label: "締切", color: "default"},
	HIDDEN: {label: "非表示", color: "warning"},
};

// 現在の結果。未〆は 1 行 1 選択肢、〆済み・要約では 1 行にまとめる。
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
							sx={{fontVariantNumeric: "tabular-nums"}}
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
	compact,
	onToggleClose,
}: {
	voting: Voting;
	progress?: BidProgress;
	closed: boolean;
	compact: boolean;
	onToggleClose?: (key: string, closed: boolean) => void;
}) => {
	const description =
		progress?.description || voting.description || progress?.name;
	const state = progress?.state
		? (STATE_LABEL[progress.state] ?? {
				label: progress.state,
				color: "default" as const,
			})
		: null;

	return (
		<Box
			sx={{
				display: "flex",
				alignItems: "flex-start",
				gap: 2,
				borderLeft: 4,
				borderColor: closed ? "divider" : "warning.main",
				pl: 1.5,
			}}
		>
			<Box sx={{flexGrow: 1, minWidth: 0}}>
				<Stack
					direction='row'
					spacing={1}
					alignItems='center'
					flexWrap='wrap'
					useFlexGap
				>
					<Typography
						fontWeight={closed ? 400 : 700}
						color={closed ? "text.secondary" : "text.primary"}
						sx={{whiteSpace: "pre-wrap"}}
					>
						{description ?? "（説明なし）"}
					</Typography>
					{state && (
						<Chip
							size='small'
							variant='outlined'
							label={state.label}
							color={state.color}
						/>
					)}
					{voting.isPublic === false && (
						<Chip size='small' variant='outlined' label='非公開' />
					)}
				</Stack>
				{/* 〆る「きっかけ」。未〆の間は説明と同じ強さで見せる。 */}
				{voting.closeTiming && (
					<Typography
						variant='body2'
						fontWeight={closed ? 400 : 700}
						color={closed ? "text.secondary" : "warning.main"}
					>
						〆タイミング: {voting.closeTiming}
					</Typography>
				)}
				<Result progress={progress} inline={closed || compact} />
				{!compact && (voting.trackerLink || progress?.fetchedAt) && (
					<Stack direction='row' spacing={1.5} alignItems='baseline'>
						{voting.trackerLink && (
							<Link
								href={voting.trackerLink}
								target='_blank'
								rel='noopener'
								variant='caption'
							>
								Tracker を開く
							</Link>
						)}
						{progress?.fetchedAt && (
							<Typography variant='caption' color='text.secondary'>
								取得時刻 {formatTime(progress.fetchedAt)}
							</Typography>
						)}
					</Stack>
				)}
			</Box>
			<FormControlLabel
				sx={{
					flexShrink: 0,
					m: 0,
					pr: 1.5,
					border: 1,
					borderRadius: 1,
					borderColor: closed ? "divider" : "warning.main",
				}}
				control={
					<Checkbox
						size='small'
						checked={closed}
						disabled={!onToggleClose}
						onChange={(e) => onToggleClose?.(voting.key, e.target.checked)}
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
	compact?: boolean;
	onToggleClose?: (key: string, closed: boolean) => void;
};

export const VotingPanel = ({
	votings,
	progress,
	overrides,
	compact = false,
	onToggleClose,
}: VotingProps) => (
	// 並び順はシートのまま固定する（〆た瞬間に項目が動くと押し間違える）。
	<Stack spacing={1.5}>
		{votings.map((v) => (
			<VotingItem
				key={v.key}
				voting={v}
				progress={v.bidId != null ? progress?.[v.bidId] : undefined}
				closed={overrides?.[v.key] ?? v.closed ?? false}
				compact={compact}
				onToggleClose={onToggleClose}
			/>
		))}
	</Stack>
);
