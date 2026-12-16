import {NextResponse} from "next/server";
import {writeVoteClosedToSheet} from "@/lib/sheets/writeback";
import {getVoteOverrides, setVoteOverride} from "@/lib/votes/overrides";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
	try {
		return NextResponse.json(await getVoteOverrides());
	} catch (e) {
		return NextResponse.json(
			{error: e instanceof Error ? e.message : "unknown error"},
			{status: 500},
		);
	}
}

export async function POST(req: Request) {
	try {
		const body: unknown = await req.json();
		const key =
			body && typeof body === "object" ? (body as {key?: unknown}).key : null;
		const closed =
			body && typeof body === "object"
				? (body as {closed?: unknown}).closed
				: null;
		if (typeof key !== "string" || typeof closed !== "boolean") {
			return NextResponse.json(
				{error: "key (string) と closed (boolean) が必要です"},
				{status: 400},
			);
		}
		// 表示用のローカル状態を先に保存し、続けてスプレッドシートの該当セルへ書き戻す。
		// 書き戻しに失敗してもローカル状態は保持し、結果を sync で返す。
		const overrides = await setVoteOverride(key, closed);
		const result = await writeVoteClosedToSheet(key, closed);
		return NextResponse.json({overrides, ...result});
	} catch (e) {
		return NextResponse.json(
			{error: e instanceof Error ? e.message : "unknown error"},
			{status: 500},
		);
	}
}
