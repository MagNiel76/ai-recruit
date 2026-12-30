import type { Metadata } from "next";

import {
  LegalDocumentView,
  getLegalPageDocument,
} from "@/components/legal/legal-document-view";

export const metadata: Metadata = {
  title: "隐私政策",
};

export default function PrivacyPage() {
  return <LegalDocumentView document={getLegalPageDocument("privacy")} />;
}
