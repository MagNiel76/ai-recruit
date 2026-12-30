import type { Metadata } from "next";

import {
  LegalDocumentView,
  getLegalPageDocument,
} from "@/components/legal/legal-document-view";

export const metadata: Metadata = {
  title: "AI 数据处理授权",
};

export default function AiProcessingPage() {
  return (
    <LegalDocumentView document={getLegalPageDocument("ai-processing")} />
  );
}
