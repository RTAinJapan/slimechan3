import {createTheme, type Theme} from "@mui/material/styles";

// CJK が豆腐にならないようフォントスタックに日本語フォントを含める。
const fontFamily = [
	"system-ui",
	"-apple-system",
	"Segoe UI",
	"Roboto",
	"Noto Sans JP",
	"Hiragino Kaku Gothic ProN",
	"Hiragino Sans",
	"Yu Gothic",
	"Meiryo",
	"sans-serif",
].join(",");

export type ThemeMode = "light" | "dark";

// 平常時に色が付くのは「今」（primary）の 1 か所だけにする。
// ほかは無彩色の濃淡・太さで区別し、warning / error は異常時にだけ使う。
export const makeTheme = (mode: ThemeMode): Theme =>
	createTheme({
		palette:
			mode === "light"
				? {
						mode,
						primary: {main: "#0b4f9e"},
						background: {default: "#f0f0f0", paper: "#ffffff"},
					}
				: {
						mode,
						primary: {main: "#8fc1ff"},
						background: {default: "#121212", paper: "#1e1e1e"},
					},
		typography: {fontFamily},
		shape: {borderRadius: 8},
		components: {
			// 操作部品やリンクは primary を既定色に持つため、無彩色に戻す。
			MuiLink: {defaultProps: {color: "inherit"}},
			MuiCheckbox: {defaultProps: {color: "default"}},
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
			// ダークテーマで Paper に重なる明度オーバーレイを消し、指定した面の色を保つ。
			MuiPaper: {styleOverrides: {root: {backgroundImage: "none"}}},
		},
	});
