import Link from "next/link";

import {
  LEGAL_DOCUMENTS_CONTENT,
  getLegalDocument,
  getLegalOperator,
  type LegalDocument,
} from "@/lib/legal/documents";
import { StatusBadge } from "@/components/workbench/ui";

export function LegalDocumentView({
  document,
}: {
  document: LegalDocument;
}) {
  const operator = getLegalOperator();
  return (
    <article className="mx-auto max-w-4xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="blue">内测版 · 版本 {document.version}</StatusBadge>
        <StatusBadge tone={operator.configured ? "emerald" : "amber"}>
          {operator.configured ? "运营方信息已配置" : "运营方信息待补充"}
        </StatusBadge>
      </div>
      <h1 className="mt-5 text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">
        {document.title}
      </h1>
      <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600">
        {document.summary}
      </p>

      {!operator.configured ? (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
          当前为内测草案。正式公开运营前，必须补充真实运营主体和联系邮箱，并由法务审核最终文本。当前显示：
          运营方 {operator.name} · 联系方式 {operator.contact}。
        </div>
      ) : null}

      <div className="mt-8 space-y-8">
        {document.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-lg font-semibold tracking-tight text-navy-950">
              {section.heading}
            </h2>
            {section.paragraphs.map((paragraph, index) => (
              <p
                key={`${section.heading}-${index}`}
                className="mt-3 text-sm leading-8 text-slate-600"
              >
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-xs leading-6 text-slate-600">
        <p className="font-semibold text-navy-950">运营方与联系</p>
        <p className="mt-1">运营主体：{operator.name}</p>
        <p>联系邮箱：{operator.contact}</p>
        <p className="mt-2">
          本页为版本 {document.version} 的公开文本。协议或政策更新时版本号会变化，
          需要重新同意的功能会再次提示。
        </p>
      </div>

      <nav className="mt-8 flex flex-wrap gap-3 text-xs font-semibold">
        {LEGAL_DOCUMENTS_CONTENT.filter(
          (item) => item.slug !== document.slug,
        ).map((item) => (
          <Link
            key={item.slug}
            href={`/legal/${item.slug}`}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700"
          >
            {item.title}
          </Link>
        ))}
        <Link
          href="/"
          className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-slate-600 transition-colors hover:border-blue-200 hover:text-blue-700"
        >
          返回首页
        </Link>
      </nav>
    </article>
  );
}

export function getLegalPageDocument(slug: LegalDocument["slug"]) {
  const document = getLegalDocument(slug);
  if (!document) throw new Error(`未知法律文档：${slug}`);
  return document;
}
