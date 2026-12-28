import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MARKETIMES_LCS_ARTICLE as article } from "@/lib/press";

export function PressFeatureCard() {
  return (
    <section className="ticket-card flex flex-wrap items-end justify-between gap-4 p-4 max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0! lg:p-6" aria-labelledby="press-feature-title">
      <div className="min-w-0 max-w-3xl flex-1 basis-72">
        <p className="text-sm text-muted">{article.source} พูดถึงเรา · {article.publishedAt}</p>
        <h2 id="press-feature-title" className="mt-1 text-lg font-semibold">{article.title}</h2>
      </div>
      <Link href="/press" className="inline-flex min-h-11 shrink-0 items-center gap-2 font-semibold text-accent hover:underline">อ่านสรุปข่าว <ArrowRight size={16} aria-hidden /></Link>
    </section>
  );
}
