import type { Metadata } from "next";

import {
  LegalDocumentView,
  getLegalPageDocument,
} from "@/components/legal/legal-document-view";

export const metadata: Metadata = {
  title: "用户协议",
};

export default function TermsPage() {
  return <LegalDocumentView document={getLegalPageDocument("terms")} />;
}
