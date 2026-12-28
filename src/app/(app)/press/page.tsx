import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { MARKETIMES_LCS_ARTICLE as article } from "@/lib/press";

export const metadata: Metadata = {
  title: "ข่าวและสื่อ | Limit Code Studio",
  description: "สรุปบทความจาก Marketimes Asia ที่พูดถึง Limit Code Studio",
};

const SHEET = "ticket-card overflow-clip max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

export default function PressPage() {
  return (
    <PageShell>
      <PageHeader title="ข่าวและสื่อ" />
      <article className="space-y-4 lg:space-y-6">
        <header className="on-rail flex flex-wrap items-end justify-between gap-x-12 gap-y-6 bg-rail p-4 text-rail-muted max-lg:-mx-4 max-lg:-mt-4 lg:rounded-2xl lg:p-8">
          <div className="min-w-0 max-w-4xl flex-1 basis-96">
            <p className="text-sm">{article.source} · โดย {article.author} · {article.publishedAt}</p>
            <h2 className="mt-2 text-2xl font-semibold leading-snug text-rail-fg lg:text-3xl">{article.title}</h2>
            <p className="mt-4 max-w-3xl leading-relaxed">{article.dek}</p>
          </div>
          <a href={article.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-dim">อ่านบทความต้นฉบับ <ExternalLink size={16} aria-hidden /></a>
        </header>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
          <div className={`${SHEET} divide-y divide-border`}>
            {article.sections.map((section) => (
              <section key={section.title} className="p-4 lg:grid lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-8 lg:p-6">
                <h3 className="text-lg font-semibold">{section.title}</h3>
                <p className="mt-2 max-w-[70ch] leading-relaxed text-muted lg:mt-0">{section.body}</p>
              </section>
            ))}
          </div>
          <aside className={SHEET} aria-label="ตัวเลขและที่มา">
            <dl className="divide-y divide-border">
              {article.highlights.map((item) => <div key={item.label} className="flex items-baseline justify-between gap-4 px-4 py-3"><dt className="text-sm text-muted">{item.label}</dt><dd className="shrink-0 font-semibold tabular-nums">{item.value}</dd></div>)}
            </dl>
            <p className="border-t border-border bg-surface-soft p-4 text-sm text-muted">หน้านี้เป็นบทสรุปที่ Limit Code Studio เรียบเรียงจากบทความของ Marketimes Asia เนื้อหาฉบับเต็ม รูปภาพ และบทสัมภาษณ์เป็นของสำนักข่าวต้นฉบับ</p>
          </aside>
        </div>
      </article>
    </PageShell>
  );
}
