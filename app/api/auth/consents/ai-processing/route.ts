import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/server/auth";
import { withdrawAiConsent } from "@/lib/server/consent";
import { handleApiError, requireApiUser } from "@/lib/server/http";
import {
  assertSameOrigin,
  enforceRateLimit,
} from "@/lib/server/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireApiUser();
    await enforceRateLimit(
      `auth:consent:withdraw:${user.id}`,
      5,
      60 * 60_000,
      "撤回授权操作过于频繁，",
    );
    await withdrawAiConsent(user.id);
    const updated = await getCurrentUser();
    return NextResponse.json(
      { ok: true, user: updated },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error, {
      logLabel: "AI consent withdraw error",
      fallbackMessage: "撤回授权失败，请稍后重试。",
    });
  }
}
