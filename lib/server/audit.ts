if (typeof window !== "undefined") {
  throw new Error("审计模块不能在浏览器中运行。");
}

import { createHash } from "node:crypto";

import { query } from "./db";

function actorRef(userId: string) {
  return createHash("sha256").update(userId).digest("hex");
}

export async function writeAuditLog(input: {
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  requestId?: string | null;
}) {
  try {
    await query(
      `INSERT INTO audit_logs (
         actor_user_id, actor_ref, actor_role, action, target_type,
         target_id, metadata, request_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
      [
        input.actorUserId,
        input.actorUserId ? actorRef(input.actorUserId) : null,
        input.actorRole,
        input.action,
        input.targetType ?? null,
        input.targetId ?? null,
        JSON.stringify(input.metadata ?? {}),
        input.requestId ?? null,
      ],
    );
  } catch (error) {
    console.error(
      "[AUDIT_WRITE_FAILED]",
      input.action,
      error instanceof Error ? error.name : "unknown error",
    );
  }
}
