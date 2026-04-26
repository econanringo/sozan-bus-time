import { NextResponse } from "next/server";
import { loadHamamotochoSignage } from "@/lib/signage";
import type { DelayErrorResponse } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

export async function GET() {
  try {
    const data = await loadHamamotochoSignage();
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    });
  } catch (error) {
    const body: DelayErrorResponse = {
      error:
        error instanceof Error
          ? error.message
          : "サイネージ情報の読み込みに失敗しました。",
    };

    return NextResponse.json(body, {
      status: 500,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    });
  }
}
