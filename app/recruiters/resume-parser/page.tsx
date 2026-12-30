import type { Metadata } from "next";
import { ButtonLink, PageIntro } from "@/components/workbench/ui";
import { ResumeParserWorkspace } from "@/components/workbench/resume-parser-workspace";

export const metadata: Metadata = {
  title: "AI 简历解析",
};

export default function ResumeParserPage() {
  return (
    <>
      <PageIntro
        eyebrow="AI 简历解析"
        title="把简历变成清晰的人才画像"
        description="上传 PDF 或 DOCX 简历，提取真实文字并保存为候选人档案；按需由服务端调用 DeepSeek，生成带原文证据的 AI 深度分析。"
        actions={
          <ButtonLink href="/recruiters/resumes" variant="secondary">
            返回简历库
          </ButtonLink>
        }
      />
      <ResumeParserWorkspace />
    </>
  );
}
