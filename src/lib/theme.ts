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

// 色の役割を絞る: primary =「今」、warning = 未処理・注意。
// ほかの情報は無彩色にして、この 2 色が埋もれないようにする。
export const makeTheme = (mode: ThemeMode): Theme =>
	createTheme({
		palette:
			mode === "light"
				? {
						mode,
						primary: {main: "#0b4f9e"},
						warning: {main: "#b45309"},
						background: {default: "#eef1f5", paper: "#ffffff"},
					}
				: {
						mode,
						primary: {main: "#8fc1ff"},
						warning: {main: "#ffb454"},
						background: {default: "#11151a", paper: "#1a2027"},
					},
		typography: {fontFamily},
		shape: {borderRadius: 8},
		components: {
			// ダークテーマで Paper に重なる明度オーバーレイを消し、指定した面の色を保つ。
			MuiPaper: {styleOverrides: {root: {backgroundImage: "none"}}},
		},
	});
