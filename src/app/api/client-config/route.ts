import {NextResponse} from "next/server";
import {env} from "@/lib/env";
import type {ClientConfig} from "@/lib/sheets/locate";
import {isSheetWriteEnabled} from "@/lib/sheets/writeback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// クライアントへ公開設定を返す。サービスアカウントの鍵などの秘密情報は含めない。
export async function GET() {
	const config: ClientConfig = {
		spreadsheetUrl: env.spreadsheetUrl,
		sheetWriteEnabled: isSheetWriteEnabled(),
	};
	return NextResponse.json(config);
}
