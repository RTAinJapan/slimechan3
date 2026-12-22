"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {alpha, type SxProps, type Theme} from "@mui/material/styles";
import type {ReactNode} from "react";
import type {Timing} from "@/lib/domain/timing";

// 順位（0=今 / 1=次 / 2=その次 / 3 以降=この先 / null=済み）ごとの見た目。
// 位置・大きさ・塗りの濃さ・文字ラベルのすべてで順番を示し、色だけに頼らない。
const rankLabel = (rank: number | null) =>
	rank === null ? "済み" : (["今", "次", "その次"][rank] ?? "この先");

const rankSx = (rank: number | null): SxProps<Theme> => {
	if (rank === 0)
		return {bgcolor: "primary.main", color: "primary.contrastText"};
	if (rank === 1) return {bgcolor: (t) => alpha(t.palette.primary.main, 0.14)};
	if (rank === 2) return {bgcolor: (t) => alpha(t.palette.primary.main, 0.06)};
	return {};
};

// カードの幅が足りないときは、時刻を名称の横ではなく下に回す（名称を潰さない）。
const NARROW = "@container (max-width: 600px)";

const LABEL_SIZE = ["1.75rem", "1.375rem", "1rem"];
const TITLE_SIZE = ["1.875rem", "1.5rem", "1.25rem"];

// 手順 1 つ分の見出し。進行イベントもゲームもこの同じ形で並べる。
export const StepHeadline = ({
	rank,
	title,
	time,
	timing,
	meta,
	action,
	minHeight,
}: {
	rank: number | null;
	title: string;
	time?: string;
	timing?: Timing | null;
	meta?: ReactNode;
	action?: ReactNode;
	minHeight?: number;
}) => {
	const done = rank === null;
	const isNow = rank === 0;
	const subColor = isNow ? "inherit" : "text.secondary";
	return (
		<Box
			aria-current={isNow ? "step" : undefined}
			sx={[
				{
					containerType: "inline-size",
					display: "flex",
					alignItems: "center",
					gap: 2,
					px: 2,
					py: 1,
					minHeight,
				},
				rankSx(rank) as object,
			]}
		>
			{/* ラベル幅を固定し、名称の左端をそろえて縦に追えるようにする。 */}
			<Typography
				component='span'
				sx={{
					width: 60,
					flexShrink: 0,
					[NARROW]: {width: 48},
					textAlign: "center",
					fontWeight: 800,
					lineHeight: 1.2,
					fontSize: (rank !== null && LABEL_SIZE[rank]) || "0.875rem",
					color: isNow
						? "inherit"
						: rank === 1 || rank === 2
							? "primary.main"
							: "text.secondary",
				}}
			>
				{rankLabel(rank)}
			</Typography>

			<Box
				sx={{
					flexGrow: 1,
					minWidth: 0,
					display: "flex",
					alignItems: "center",
					columnGap: 2,
					[NARROW]: {flexDirection: "column", alignItems: "stretch"},
				}}
			>
				<Box sx={{flexGrow: 1, minWidth: 0}}>
					<Typography
						component='h2'
						sx={{
							fontWeight: 700,
							lineHeight: 1.3,
							overflowWrap: "anywhere",
							fontSize: (rank !== null && TITLE_SIZE[rank]) || "1.125rem",
							...(done && {
								color: "text.secondary",
								fontWeight: 400,
								textDecoration: "line-through",
							}),
						}}
					>
						{title}
					</Typography>
					{meta && (
						<Typography component='div' variant='body2' color={subColor}>
							{meta}
						</Typography>
					)}
				</Box>

				{!done && (time || timing) && (
					<Box
						sx={{
							flexShrink: 0,
							textAlign: "right",
							fontVariantNumeric: "tabular-nums",
							[NARROW]: {
								display: "flex",
								flexWrap: "wrap",
								alignItems: "baseline",
								columnGap: 1,
								textAlign: "left",
							},
						}}
					>
						{time && (
							<Typography
								sx={{fontWeight: 700, fontSize: isNow ? "1.25rem" : "1rem"}}
							>
								{time}
							</Typography>
						)}
						{/* 遅れの強調は「今」だけ。後続の遅れは「今」の結果なので騒がせない。 */}
						{timing && (
							<Typography
								variant='body2'
								color={subColor}
								fontWeight={isNow && timing.late ? 700 : 400}
							>
								{timing.text}
							</Typography>
						)}
					</Box>
				)}
			</Box>
			{action}
		</Box>
	);
};
