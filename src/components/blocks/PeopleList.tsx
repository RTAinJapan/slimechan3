"use client";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type {Commentator} from "@/lib/domain/types";

// 走者・解説の一覧。参加方法は解説者のみが持つ。
export const PeopleList = ({people}: {people: Commentator[]}) => (
	<Stack spacing={0.5}>
		{people.map((p, i) => (
			<Box key={`${p.name}-${i}`} sx={{overflowWrap: "anywhere"}}>
				<Typography component='span' fontWeight={700}>
					{p.name}
				</Typography>
				{p.discordId && (
					<Typography
						component='span'
						variant='body2'
						color='text.secondary'
						sx={{ml: 1}}
					>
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
