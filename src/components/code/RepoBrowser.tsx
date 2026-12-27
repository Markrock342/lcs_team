"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Bot, Check, Clipboard, Code2, ExternalLink, FileCode2, Search } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { ListSkeleton, PageSkeleton } from "@/components/Skeleton";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { buildTree, timeAgo } from "@/lib/code-tree";
import { useData } from "@/lib/data/use-data";
import type { getRepositoryFile, getRepositoryWorkspace } from "@/lib/github";
import { FileTree } from "./FileTree";

type Workspace = Awaited<ReturnType<typeof getRepositoryWorkspace>>;
type SourceFile = Awaited<ReturnType<typeof getRepositoryFile>>;
const FOUND_MAX = 200;
const ICON = "flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-card-hover hover:text-foreground";

function FileReader({ repo, path, branch, onBack }: { repo: string; path: string; branch: string; onBack: () => void }) {
  const { toast } = useActionFeedback();
  const [copied, setCopied] = useState(false);
  const { data, error, loading, reload } = useData<{ file: SourceFile }>(`/api/github/workspace?repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}&ref=${encodeURIComponent(branch)}`);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_600);
    } catch {
      toast("คัดลอกไม่สำเร็จ");
    }
  }

  return (
    <>
      <div className="flex items-center gap-1 border-b border-border p-2">
        <button type="button" onClick={onBack} className={`${ICON} lg:hidden`} aria-label="กลับไปรายการไฟล์"><ArrowLeft size={18} /></button>
        <p className="min-w-0 flex-1 px-2 text-sm font-semibold wrap-anywhere">{path}</p>
        {data && (
          <>
            <button type="button" onClick={() => void copy(data.file.content)} className={ICON} aria-label={copied ? "คัดลอกแล้ว" : "คัดลอกโค้ด"}>{copied ? <Check size={17} className="text-(--status-green-fg)" /> : <Clipboard size={17} />}</button>
            <a href={data.file.html_url} target="_blank" rel="noopener noreferrer" className={ICON} aria-label="เปิดไฟล์บน GitHub"><ExternalLink size={17} /></a>
            <Link href={`/assistant?repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}&ref=${encodeURIComponent(branch)}`} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-accent px-3 text-sm font-semibold text-on-accent hover:bg-accent-dim"><Bot size={17} aria-hidden /> ถาม<span className="max-sm:sr-only">ผู้ช่วย</span></Link>
          </>
        )}
      </div>
      {loading ? <div className="p-4"><ListSkeleton rows={6} label="กำลังเปิดไฟล์" /></div> : !data ? (
        <div className="p-4"><ErrorState title="เปิดไฟล์ไม่สำเร็จ" description={error?.message} onRetry={() => void reload()} /></div>
      ) : (
        <div className="code-reader flex-1 overflow-auto bg-(--code-surface)" tabIndex={0} role="region" aria-label={`เนื้อหาไฟล์ ${path}`}>
          <pre className="min-w-max py-4 text-[0.8125rem] leading-6 sm:text-sm">
            {data.file.content.split("\n").map((line, index) => (
              <span key={index} className="code-line flex min-h-6">
                <span className="sticky left-0 w-14 shrink-0 select-none bg-(--code-gutter) pr-3 text-right text-(--code-line-number)">{index + 1}</span>
                <code className="block whitespace-pre px-4 text-(--code-foreground)">{line || " "}</code>
              </span>
            ))}
          </pre>
        </div>
      )}
    </>
  );
}

export function RepoBrowser({ repo }: { repo: string }) {
  const params = useSearchParams();
  const path = params.get("path");
  const [query, setQuery] = useState("");
  const pushed = useRef(false);
  const { data, error, loading, reload } = useData<Workspace>(`/api/github/workspace?repo=${encodeURIComponent(repo)}`);
  const files = useMemo(() => data?.tree.filter((item) => item.type === "blob").map((item) => item.path) ?? [], [data]);
  const tree = useMemo(() => buildTree(files), [files]);
  const term = query.trim().toLowerCase();
  const found = term ? files.filter((file) => file.toLowerCase().includes(term)) : [];

  // ไฟล์ที่เปิดอยู่ใน URL ปุ่มย้อนกลับและการแชร์ลิงก์จึงใช้ได้
  function show(next: string | null) {
    const url = `/code?${new URLSearchParams({ repo, ...(next && { path: next }) })}`;
    if (!path) {
      pushed.current = true;
      window.history.pushState(null, "", url);
    } else if (!next && pushed.current) {
      pushed.current = false;
      window.history.back();
    } else window.history.replaceState(null, "", url);
  }

  const back = <Link href="/code" className="-my-1 inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-accent"><ArrowLeft size={16} aria-hidden /> ความเคลื่อนไหวล่าสุด</Link>;
  if (loading) return <PageSkeleton />;
  if (!data) return <PageShell width="wide">{back}<ErrorState title="เปิด repository ไม่สำเร็จ" description={error?.message} onRetry={() => void reload()} /></PageShell>;

  const last = data.commits[0];
  return (
    <PageShell width="full">
      {back}
      <PageHeader
        title={data.project.clientName}
        description={last?.commit.author ? `แก้ล่าสุดโดย ${last.author?.login ?? last.commit.author.name} · ${timeAgo(last.commit.author.date)}` : data.repository.full_name}
        action={(
          <>
            {data.project.clientId && <Link href={`/clients/${data.project.clientId}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-card px-4 text-sm hover:bg-card-hover">ดูโปรเจกต์</Link>}
            <a href={data.repository.html_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm hover:bg-card-hover">เปิดบน GitHub <ExternalLink size={15} aria-hidden /></a>
          </>
        )}
      />
      <section className="code-workspace-grid ticket-card overflow-hidden lg:h-[calc(100dvh-14rem)] lg:min-h-96">
        <div className={`${path ? "max-lg:hidden" : ""} flex min-h-0 flex-col lg:border-r lg:border-border`}>
          <label className="relative m-3">
            <span className="sr-only">ค้นหาชื่อไฟล์</span>
            <Search size={15} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาชื่อไฟล์" className="min-h-11 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-base" />
          </label>
          <div className="min-h-0 flex-1 overflow-y-auto pb-2">
            {term ? (
              found.length ? (
                <ul>
                  {found.slice(0, FOUND_MAX).map((file) => <li key={file}><button type="button" onClick={() => show(file)} aria-current={file === path || undefined} className={`flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm ${file === path ? "bg-accent/12 font-semibold text-accent" : "text-muted hover:bg-card-hover hover:text-foreground"}`}><FileCode2 size={15} aria-hidden className="shrink-0" /><span className="min-w-0 wrap-anywhere">{file}</span></button></li>)}
                  {found.length > FOUND_MAX && <li className="px-4 py-3 text-sm text-muted">พบ {found.length} ไฟล์ พิมพ์เพิ่มเพื่อให้แคบลง</li>}
                </ul>
              ) : <p className="px-4 py-8 text-center text-sm text-muted">ไม่พบไฟล์ที่ตรงกับคำค้น</p>
            ) : <FileTree nodes={tree} current={path} onOpen={show} />}
            {data.truncated && <p className="px-4 py-3 text-sm text-muted">Repository นี้ใหญ่มาก GitHub ส่งรายชื่อไฟล์มาไม่ครบ</p>}
          </div>
        </div>
        <div className={`${path ? "" : "max-lg:hidden"} flex min-h-0 min-w-0 flex-col max-lg:min-h-[60dvh]`}>
          {path
            ? <FileReader key={path} repo={repo} path={path} branch={data.branch} onBack={() => show(null)} />
            : <div className="flex flex-1 items-center justify-center"><EmptyState icon={<Code2 size={28} />} title="เลือกไฟล์เพื่ออ่าน" description="ไฟล์ที่อาจมีรหัสลับและไฟล์ที่ไม่ใช่ข้อความจะไม่แสดง" /></div>}
        </div>
      </section>
    </PageShell>
  );
}
