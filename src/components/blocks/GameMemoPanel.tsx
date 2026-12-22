"use client";

import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import {alpha} from "@mui/material/styles";
import type {GameMemo} from "@/lib/domain/types";

// メモは「いつもと違う対応」が要るゲームにだけ付くため、注意として目立たせる。
export const GameMemoPanel = ({memo}: {memo?: GameMemo}) => (
	<Box
		sx={{
			display: "flex",
			gap: 1,
			px: 1.5,
			py: 1,
			borderRadius: 1,
			bgcolor: (t) => alpha(t.palette.warning.main, 0.12),
		}}
	>
		<WarningAmberIcon fontSize='small' color='warning' sx={{mt: 0.25}} />
		<Box>
			<Typography variant='body2' color='text.secondary'>
				ゲームごとのメモ{memo?.owner && `（担当: ${memo.owner}）`}
			</Typography>
			{memo?.content && (
				<Typography sx={{whiteSpace: "pre-wrap"}}>{memo.content}</Typography>
			)}
		</Box>
	</Box>
);
