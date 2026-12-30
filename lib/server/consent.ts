if (typeof window !== "undefined") {
  throw new Error(
    "授权记录模块不能在浏览器中运行。",
  );
}

import {
  CONSENT_TYPES,
  LEGAL_VERSIONS,
  type ConsentType,
} from "@/lib/legal/versions";
import { query, withTransaction } from "./db";

export type ConsentStatuses = {
  termsAccepted: boolean;
  privacyAccepted: boolean;
  aiConsentGranted: boolean;
};

export function isEmailVerificationRequired() {
  const flag = process.env.EMAIL_VERIFICATION_ENFORCED?.trim().toLowerCase();
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV === "production";
}

export async function getConsentStatuses(
  userId: string,
): Promise<ConsentStatuses> {
  const result = await query<{
    consent_type: ConsentType;
    document_version: string;
  }>(
    `SELECT consent_type, document_version
     FROM user_consents
     WHERE user_id = $1
       AND withdrawn_at IS NULL
     ORDER BY granted_at DESC`,
    [userId],
  );
  const accepted = new Set<ConsentType>();
  for (const row of result.rows) {
    if (row.document_version === LEGAL_VERSIONS[row.consent_type]) {
      accepted.add(row.consent_type);
    }
  }
  return {
    termsAccepted: accepted.has("terms"),
    privacyAccepted: accepted.has("privacy"),
    aiConsentGranted: accepted.has("ai_processing"),
  };
}

export async function grantCurrentConsents(
  userId: string,
  types: ConsentType[] = [...CONSENT_TYPES],
) {
  const selected = new Set(types);
  await withTransaction(async (client) => {
    for (const type of CONSENT_TYPES) {
      if (!selected.has(type)) continue;
      await client.query(
        `INSERT INTO user_consents (user_id, consent_type, document_version)
         SELECT $1, $2, $3
         WHERE NOT EXISTS (
           SELECT 1 FROM user_consents
           WHERE user_id = $1
             AND consent_type = $2
             AND document_version = $3
             AND withdrawn_at IS NULL
         )`,
        [userId, type, LEGAL_VERSIONS[type]],
      );
    }
  });
}

export async function withdrawAiConsent(userId: string) {
  await query(
    `UPDATE user_consents
     SET withdrawn_at = now()
     WHERE user_id = $1
       AND consent_type = 'ai_processing'
       AND withdrawn_at IS NULL`,
    [userId],
  );
}
