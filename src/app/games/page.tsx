"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import {GameListView} from "@/components/GameListView";
import {MenuBar} from "@/components/MenuBar";
import {useAppState} from "@/components/Providers";
import {useGames, usePointerLive} from "@/lib/client/hooks";

export default function GamesPage() {
	const {data, error, isLoading} = useGames();
	const {linked} = useAppState();
	const pointer = usePointerLive(linked);

	return (
		<Box sx={{height: "100vh", display: "flex", flexDirection: "column"}}>
			<MenuBar online={pointer?.online} />
			<Box
				sx={{
					p: 2,
					flexGrow: 1,
					minHeight: 0,
					display: "flex",
					flexDirection: "column",
				}}
			>
				<Typography variant='h5' gutterBottom>
					ゲーム一覧
				</Typography>
				{isLoading && <LinearProgress />}
				{error && (
					<Alert severity='error'>スプレッドシートを取得できません。</Alert>
				)}
				{data && (
					<GameListView timeline={data.timeline} backups={data.backups} />
				)}
			</Box>
		</Box>
	);
}
