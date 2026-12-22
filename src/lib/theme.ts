import {createTheme, type Theme} from "@mui/material/styles";

// 本文: 読み違えにくさを目的に設計された UD 書体。配信 PC の環境に左右されないよう
// 同梱する（layout.tsx で読み込む）。後ろは読み込み完了までの代替。
const fontFamily = [
	'"BIZ UDPGothic"',
	'"Hiragino Sans"',
	'"Noto Sans JP"',
	"Meiryo",
	"sans-serif",
].join(",");

// 時刻・残り時間: 操縦席の計器表示用に作られた、数字を見分けやすい書体。
export const NUMERIC_FONT = `"B612",${fontFamily}`;

export type ThemeMode = "light" | "dark";

// 面は 2 枚だけ: default = 進行表（左）、paper = 手元の資料（右）。
// 平常時に色が付くのは「今」（primary）の 1 か所だけにする。ほかは無彩色の濃淡と
// 文字の大きさで区別し、warning / error は異常時にだけ使う。
export const makeTheme = (mode: ThemeMode): Theme =>
	createTheme({
		palette:
			mode === "light"
				? {
						mode,
						primary: {main: "#1f55e0", contrastText: "#ffffff"},
						background: {default: "#dfe4e9", paper: "#ffffff"},
						text: {primary: "#000000", secondary: "#4b5560"},
						divider: "#b4bdc6",
					}
				: {
						mode,
						primary: {main: "#2f63ea", contrastText: "#ffffff"},
						background: {default: "#30363e", paper: "#22272d"},
						text: {primary: "#ffffff", secondary: "#b7c0ca"},
						divider: "#4c555f",
					},
		typography: {fontFamily},
		shape: {borderRadius: 4},
		components: {
			// ダークテーマで Paper に重なる明度オーバーレイを消し、指定した面の色を保つ。
			MuiPaper: {styleOverrides: {root: {backgroundImage: "none"}}},
			// 操作部品やリンクは primary を既定色に持つため、無彩色に戻す。
			MuiButton: {
				defaultProps: {color: "inherit", disableElevation: true},
				styleOverrides: {
					root: {
						"&.Mui-focusVisible": {
							outline: "3px solid currentColor",
							outlineOffset: 2,
						},
					},
				},
			},
			MuiLink: {defaultProps: {color: "inherit"}},
			MuiCheckbox: {
				defaultProps: {color: "default"},
				styleOverrides: {
					root: {
						"&.Mui-focusVisible": {
							outline: "3px solid currentColor",
							outlineOffset: -4,
						},
					},
				},
			},
			MuiSwitch: {
				defaultProps: {color: "default"},
				// 色の代わりに、つまみの濃さでもオン/オフを見分けられるようにする。
				styleOverrides: {
					switchBase: ({theme}) => ({
						"&.Mui-checked": {color: theme.palette.text.primary},
					}),
				},
			},
			MuiLinearProgress: {defaultProps: {color: "inherit"}},
		},
	});
