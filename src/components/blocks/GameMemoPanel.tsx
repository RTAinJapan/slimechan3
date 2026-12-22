"use client";

import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type {GameMemo} from "@/lib/domain/types";

// メモは「いつもと違う対応」が要るゲームにだけ付くため、アイコンと枠で目立たせる。
export const GameMemoPanel = ({memo}: {memo?: GameMemo}) => (
	<Box
		sx={{
			display: "flex",
			gap: 1,
			px: 1.5,
			py: 1,
			borderRadius: 1,
			border: 1,
			borderColor: "text.secondary",
		}}
	>
		<WarningAmberIcon fontSize='small' sx={{mt: 0.25}} />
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
