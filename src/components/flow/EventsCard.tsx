"use client";

import CheckIcon from "@mui/icons-material/Check";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {alpha} from "@mui/material/styles";
import {StepHeadline} from "@/components/flow/StepHeadline";
import type {FlowEvent} from "@/lib/domain/flow";
import {startTiming} from "@/lib/domain/timing";

// ゲーム外の進行（CM・MSF動画・配信枠の立て直し等）のチェックリスト。
// すべて済んだら 1 行に畳む（誤操作は「戻す」で復帰できる）。
export const EventsCard = ({
	events,
	nowMs,
	large = false,
	onToggle,
}: {
	events: FlowEvent[];
	nowMs: number;
	large?: boolean; // 現在のゲームの直前など、これから実施する位置のもの
	onToggle: (keys: string[], done: boolean) => void;
}) => {
	if (!events.length) return null;

	if (events.every((e) => e.rank === null)) {
		return (
			<Stack direction='row' spacing={1} alignItems='center' sx={{px: 2}}>
				<CheckIcon fontSize='small' color='disabled' />
				<Typography variant='body2' color='text.secondary' sx={{flexGrow: 1}}>
					済み: {events.map((e) => e.event.title).join("、")}
				</Typography>
				<Button
					size='small'
					color='inherit'
					onClick={() =>
						onToggle(
							events.map((e) => e.key),
							false,
						)
					}
				>
					戻す
				</Button>
			</Stack>
		);
	}

	return (
		<Paper
			variant='outlined'
			data-testid='events-card'
			sx={{
				overflow: "hidden",
				flexShrink: 0,
				borderColor: events.some((e) => e.rank === 0)
					? "primary.main"
					: (t) => alpha(t.palette.warning.main, 0.5),
			}}
		>
			<Stack divider={<Divider />}>
				{events.map(({key, event, rank}) => {
					const isNow = rank === 0;
					const done = rank === null;
					// 「その次」までは枠付き、遠い手順は文字だけにして主張を抑える。
					const near = rank !== null && rank <= 2;
					return (
						<StepHeadline
							key={key}
							rank={rank}
							title={event.title}
							time={event.time}
							timing={startTiming(event, nowMs)}
							meta={done ? undefined : "ゲーム外の進行"}
							// 済ませても行の高さを変えず、続きのボタンが動かないようにする。
							minHeight={large ? 88 : 60}
							action={
								<Button
									variant={isNow ? "contained" : near ? "outlined" : "text"}
									color='inherit'
									size={isNow ? "large" : "small"}
									startIcon={done ? undefined : <CheckIcon />}
									onClick={() => onToggle([key], !done)}
									aria-label={`${event.title}を${done ? "未処理に戻す" : "済みにする"}`}
									sx={{
										flexShrink: 0,
										minWidth: 104,
										...(isNow && {
											bgcolor: "background.paper",
											color: "text.primary",
											fontWeight: 700,
											"&:hover": {bgcolor: "background.default"},
										}),
									}}
								>
									{done ? "戻す" : "済んだ"}
								</Button>
							}
						/>
					);
				})}
			</Stack>
		</Paper>
	);
};
