import { NextResponse } from "next/server";

import { query } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = request.headers.get("x-request-id") || null;
  try {
    const startedAt = Date.now();
    await query("SELECT 1");
    return NextResponse.json(
      {
        ok: true,
        service: "ai-recruit",
        database: "ok",
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store",
          ...(requestId ? { "x-request-id": requestId } : {}),
        },
      },
    );
  } catch (error) {
    console.error(
      "[HEALTH_DB_UNAVAILABLE]",
      error instanceof Error ? error.name : "unknown error",
    );
    return NextResponse.json(
      {
        ok: false,
        service: "ai-recruit",
        database: "unavailable",
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
