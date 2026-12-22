"use client";

import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Switch from "@mui/material/Switch";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useAppState, useThemeMode} from "@/components/Providers";
import {formatClock, formatTime} from "@/lib/client/format";
import {useClientConfig, useGames, useNow} from "@/lib/client/hooks";
import {NUMERIC_FONT} from "@/lib/theme";

const NAV = [
	{href: "/", label: "進行表"},
	{href: "/volunteers", label: "ボランティア時間割"},
	{href: "/games", label: "ゲーム一覧"},
];

type Props = {
	online?: boolean; // NodeCG の接続状態。undefined は確認中（何も出さない）
};

export const MenuBar = ({online}: Props) => {
	const {mode, toggle} = useThemeMode();
	const {linked, setLinked} = useAppState();
	const {data: clientConfig} = useClientConfig();
	const {data: games, error} = useGames();
	const sheetStatus =
		error || games?.stale ? "failed" : games ? "ok" : undefined;
	const pathname = usePathname();
	const nowMs = useNow();

	return (
		<AppBar
			position='static'
			color='inherit'
			elevation={0}
			sx={{borderBottom: 1, borderColor: "divider"}}
		>
			<Toolbar variant='dense' sx={{gap: 1, flexWrap: "wrap"}}>
				{nowMs > 0 && (
					<Typography
						component='time'
						aria-label='現在時刻（日本時間）'
						sx={{
							mr: 2,
							fontSize: "1.5rem",
							fontWeight: 700,
							fontFamily: NUMERIC_FONT,
						}}
					>
						{formatClock(nowMs)}
					</Typography>
				)}

				<FormControlLabel
					control={
						<Switch
							checked={linked}
							onChange={(e) => setLinked(e.target.checked)}
							size='small'
						/>
					}
					label='NodeCG連動'
				/>

				{/* 色を付けるのは異常（未接続）のときだけ。 */}
				{linked && online === true && (
					<Typography variant='body2'>接続中</Typography>
				)}
				{linked && online === false && (
					<Chip size='small' color='warning' label='NodeCG未接続' />
				)}

				{/* 平常時は状態だけを控えめに示し、取得時刻はマウスオーバーで見せる。 */}
				{sheetStatus && (
					<Tooltip
						title={
							games
								? `最終取得 ${formatTime(games.fetchedAt)}`
								: "まだ一度も取得できていません"
						}
					>
						{sheetStatus === "ok" ? (
							<Typography
								variant='body2'
								color='text.secondary'
								tabIndex={0}
								sx={{ml: 1, cursor: "default"}}
							>
								シート取得済み
							</Typography>
						) : (
							<Chip
								size='small'
								color='warning'
								label='シート取得失敗'
								tabIndex={0}
								sx={{ml: 1}}
							/>
						)}
					</Tooltip>
				)}

				<Box sx={{flexGrow: 1}} />

				{clientConfig?.spreadsheetUrl && (
					<Button
						component='a'
						href={clientConfig.spreadsheetUrl}
						target='_blank'
						rel='noopener'
						color='inherit'
						startIcon={<OpenInNewIcon />}
					>
						スプレッドシート
					</Button>
				)}

				{NAV.filter(({href}) => href !== pathname).map(({href, label}) => (
					<Button key={href} component={Link} href={href} color='inherit'>
						{label}
					</Button>
				))}

				<Tooltip title={mode === "dark" ? "ライトテーマ" : "ダークテーマ"}>
					<IconButton onClick={toggle} color='inherit'>
						{mode === "dark" ? <LightModeIcon /> : <DarkModeIcon />}
					</IconButton>
				</Tooltip>
			</Toolbar>
		</AppBar>
	);
};
