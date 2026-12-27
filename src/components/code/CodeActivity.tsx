"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight, FolderGit2, GitCommitHorizontal, GitPullRequest, Link2, RefreshCw } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { useRole } from "@/components/RoleProvider";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { timeAgo } from "@/lib/code-tree";
import { useData } from "@/lib/data/use-data";
import type { RepositoryActivity } from "@/lib/github";
import { neonRequest } from "@/lib/neon/client";
import { ConnectRepo } from "./ConnectRepo";

type ActivityData = { activity: RepositoryActivity[]; more: number };
const KEY = "/api/github/workspace?view=activity";
const ROW = "flex min-h-14 items-start gap-3 px-4 py-2.5 hover:bg-card-hover";
const COMMITS = 3;

function Project({ item }: { item: RepositoryActivity }) {
  const { project, commits, pulls } = item;
  return (
    <li>
      <Card className="flex h-full flex-col">
        <CardHeader
          title={project.clientName}
          description={project.clientName === project.fullName ? undefined : project.fullName}
          icon={<FolderGit2 size={18} aria-hidden className="text-accent" />}
          action={!item.error && <Link href={`/code?repo=${encodeURIComponent(project.fullName)}`} aria-label={`ดูไฟล์ของ ${project.clientName}`} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent hover:underline">ดูไฟล์ <ChevronRight size={16} aria-hidden /></Link>}
        />
        {item.error ? (
          <div className="space-y-1 p-4 text-sm">
            <p className="text-(--status-red-fg)">{item.error}</p>
            {item.hint && <p className="text-muted">{item.hint}</p>}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {pulls.map((pull) => (
              <li key={pull.number}>
                <a href={pull.url} target="_blank" rel="noopener noreferrer" className={ROW}>
                  <GitPullRequest size={17} aria-hidden className={`mt-0.5 shrink-0 ${pull.draft ? "text-muted" : "text-(--status-violet-fg)"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium wrap-anywhere">{pull.title}</span>
                    <span className="block text-sm text-muted"><span className={pull.draft ? "" : "font-semibold text-(--status-violet-fg)"}>{pull.draft ? "ยังทำไม่เสร็จ" : "รอตรวจ"}</span> · {pull.author} · {timeAgo(pull.at)}</span>
                  </span>
                </a>
              </li>
            ))}
            {commits.slice(0, COMMITS).map((commit) => (
              <li key={commit.sha}>
                <a href={commit.url} target="_blank" rel="noopener noreferrer" className={ROW}>
                  <GitCommitHorizontal size={17} aria-hidden className="mt-0.5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 wrap-anywhere">{commit.title}</span>
                    <span className="block text-sm text-muted">{commit.author}{commit.at && ` · ${timeAgo(commit.at)}`}</span>
                  </span>
                </a>
              </li>
            ))}
            {!commits.length && !pulls.length && <li className="p-4 text-sm text-muted">ยังไม่มีความเคลื่อนไหว</li>}
          </ul>
        )}
      </Card>
    </li>
  );
}

export function CodeActivity() {
  const { isAdmin } = useRole();
  const { toast } = useActionFeedback();
  const { data, error, loading, reload, patch } = useData<ActivityData>(KEY);
  const [connecting, setConnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    try {
      const latest = await neonRequest<ActivityData>(`${KEY}&fresh=1`);
      await patch(() => latest);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "โหลดใหม่ไม่สำเร็จ ลองอีกครั้ง");
    }
    setRefreshing(false);
  }

  function content() {
    if (loading) return <ListSkeleton rows={5} label="กำลังโหลดความเคลื่อนไหว" />;
    if (!data) return <ErrorState title="โหลดความเคลื่อนไหวไม่สำเร็จ" description={error?.message} onRetry={() => void reload()} />;
    if (!data.activity.length) {
      return (
        <EmptyState
          icon={<FolderGit2 size={28} />}
          title="ยังไม่ได้เชื่อม repository"
          description={isAdmin ? "เลือกโปรเจกต์แล้ววางลิงก์ GitHub ทีมจะเห็นว่าใครแก้อะไรล่าสุดที่นี่" : "แจ้งแอดมินให้เชื่อม GitHub กับโปรเจกต์ แล้วจะเห็นว่าใครแก้อะไรล่าสุดที่นี่"}
          action={isAdmin ? <Button onClick={() => setConnecting(true)}><Link2 size={17} /> เชื่อม repository</Button> : undefined}
        />
      );
    }
    return (
      <>
        <ul className="stagger grid grid-cols-1 gap-4 lg:grid-cols-2">{data.activity.map((item) => <Project key={item.project.fullName} item={item} />)}</ul>
        {data.more > 0 && <p className="text-center text-sm text-muted">แสดง {data.activity.length} โปรเจกต์แรก ที่เหลืออีก {data.more} เปิดได้จากหน้าโปรเจกต์</p>}
      </>
    );
  }

  return (
    <PageShell width="wide">
      <PageHeader
        title="โค้ด"
        description="ใครแก้อะไรล่าสุดในแต่ละโปรเจกต์"
        action={data?.activity.length ? (
          <>
            <Button variant="secondary" loading={refreshing} onClick={() => void refresh()}>{!refreshing && <RefreshCw size={16} />} โหลดใหม่</Button>
            {isAdmin && <Button onClick={() => setConnecting(true)}><Link2 size={17} /> เชื่อม repository</Button>}
          </>
        ) : undefined}
      />
      {content()}
      {connecting && <ConnectRepo onClose={() => setConnecting(false)} />}
    </PageShell>
  );
}
