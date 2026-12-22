"use client";

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import type {TimerTiming} from "@/lib/domain/types";

const Cell = ({label, value}: {label: string; value?: string}) => (
	<Box sx={{bgcolor: "action.hover", borderRadius: 1, px: 1.5, py: 1}}>
		<Typography variant='body2' color='text.secondary'>
			{label}
		</Typography>
		<Typography
			sx={{fontSize: "1.25rem", fontWeight: 700, whiteSpace: "pre-wrap"}}
		>
			{value ?? "—"}
		</Typography>
	</Box>
);

// 配信席がその瞬間に操作するための情報なので、最も大きく表示する。
// 左=スタート、右=ストップで固定する。
export const TimerTimingPanel = ({timing}: {timing?: TimerTiming}) => (
	<Box>
		<Box
			sx={{
				display: "grid",
				gridTemplateColumns: {xs: "1fr", sm: "1fr 1fr"},
				gap: 1.5,
			}}
		>
			<Cell label='タイマースタート' value={timing?.start} />
			<Cell label='タイマーストップ' value={timing?.stop} />
		</Box>
		{timing?.referenceVideo && (
			<Link
				href={timing.referenceVideo}
				target='_blank'
				rel='noopener'
				variant='body2'
			>
				参考動画
			</Link>
		)}
	</Box>
);
