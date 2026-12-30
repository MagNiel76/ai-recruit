export const LEGAL_VERSIONS = {
  terms: "2026-12-30",
  privacy: "2026-12-30",
  ai_processing: "2026-12-29",
} as const;

export type ConsentType = keyof typeof LEGAL_VERSIONS;

export const CONSENT_TYPES = Object.keys(LEGAL_VERSIONS) as ConsentType[];

export const LEGAL_DOCUMENTS = {
  terms: {
    title: "用户协议",
    href: "/legal/terms",
    version: LEGAL_VERSIONS.terms,
  },
  privacy: {
    title: "隐私政策",
    href: "/legal/privacy",
    version: LEGAL_VERSIONS.privacy,
  },
  ai_processing: {
    title: "AI 数据处理授权",
    href: "/legal/ai-processing",
    version: LEGAL_VERSIONS.ai_processing,
  },
} as const;
