"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, FileText, PencilLine } from "lucide-react";
import { FormError } from "@/components/form-ui";
import { Logo } from "@/components/Logo";
import { SplitView } from "@/components/SplitView";
import { StageBar, StageLabel, countStages } from "@/components/StageRing";
import { Button, Card, CardHeader, Input, StatusStamp, Textarea } from "@/components/ui";
import { PROJECT_TYPE_LABELS } from "@/lib/constants";
import { INVOICE_STATUS_LABELS, type PortalComment, type PortalTaskFeedback } from "@/lib/extras-types";
import { formatBaht } from "@/lib/money";
import { shortDay } from "@/lib/thai-date";
import type { ProjectType, TaskStatus } from "@/lib/types";

interface PortalTask {
  id: string;
  title: string;
  status: TaskStatus;
  progress: number;
  start_date: string | null;
  due_date: string | null;
}

interface PortalData {
  client: { name: string; company: string | null; project_type: ProjectType; description: string | null };
  tasks: PortalTask[];
  invoices: { title: string; total_amount: number; status: keyof typeof INVOICE_STATUS_LABELS; due_date: string | null }[];
  files?: { name: string; file_url: string }[];
  comments?: PortalComment[];
  feedback?: PortalTaskFeedback[];
}

const SHEET = "overflow-clip max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

export default function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState("");
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [authorName, setAuthorName] = useState("");
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  // ข้อความผิดพลาดต้องอยู่ข้างปุ่มที่กด: at = id ของงาน หรือ "comment"
  const [failed, setFailed] = useState<{ at: string; text: string } | null>(null);
  const [feedbackTask, setFeedbackTask] = useState<string | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");

  async function loadPortal(t: string) {
    const res = await fetch(`/api/portal/${t}`);
    if (!res.ok) throw new Error("invalid");
    return res.json() as Promise<PortalData>;
  }

  useEffect(() => {
    params.then((p) => {
      setToken(p.token);
      loadPortal(p.token)
        .then(setData)
        .catch(() => setError("ลิงก์ไม่ถูกต้องหรือถูกปิดใช้งาน"))
        .finally(() => setLoading(false));
    });
  }, [params]);

  /** ส่งแล้วโหลดใหม่ ถ้าไม่สำเร็จข้อความที่พิมพ์ต้องยังอยู่ */
  async function post(kind: "comment" | "feedback", body: Record<string, unknown>) {
    setSending(true);
    setFailed(null);
    const at = String(body.task_id ?? "comment");
    let sent = false;
    try {
      const res = await fetch(`/api/portal/${token}/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author_name: authorName, ...body }),
      });
      sent = res.ok;
      if (sent) setData(await loadPortal(token));
      else setFailed({ at, text: "ส่งไม่สำเร็จ ลองอีกครั้ง" });
    } catch {
      setFailed({ at, text: sent ? "ส่งแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ รีเฟรชหน้านี้อีกครั้ง" : "ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง" });
    }
    setSending(false);
    return sent;
  }

  async function submitComment(event: React.FormEvent) {
    event.preventDefault();
    if (!authorName.trim() || !comment.trim()) return;
    if (await post("comment", { content: comment })) setComment("");
  }

  async function submitFeedback(taskId: string, status: "approved" | "changes_requested") {
    if (!authorName.trim()) return;
    if (await post("feedback", { task_id: taskId, status, comment: (status === "changes_requested" && feedbackComment) || null })) {
      setFeedbackTask(null);
      setFeedbackComment("");
    }
  }

  if (loading) return <p role="status" className="flex min-h-dvh items-center justify-center gap-3 text-muted"><span aria-hidden className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />กำลังเปิดโปรเจกต์</p>;
  if (error || !data) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-4 text-center">
        <Logo size="md" />
        <div><h1 className="text-xl font-semibold">เปิดหน้านี้ไม่ได้</h1><p className="mt-1 text-muted">{error || "ไม่พบข้อมูล"} ขอลิงก์ใหม่จากทีมงานได้</p></div>
      </main>
    );
  }

  const { client, tasks, invoices, files = [], comments = [], feedback = [] } = data;
  const progress = tasks.length ? Math.round(tasks.reduce((sum, task) => sum + task.progress, 0) / tasks.length) : 0;
  const done = tasks.filter((task) => task.status === "done").length;
  const named = Boolean(authorName.trim());
  const nameField = <Input label="ชื่อของคุณ" value={authorName} onChange={(event) => setAuthorName(event.target.value)} autoComplete="name" />;

  const side = (
    <>
      {files.length > 0 && (
        <Card className={SHEET}>
          <CardHeader title="ไฟล์ส่งมอบ" />
          <ul className="divide-y divide-border">
            {files.map((file) => (
              <li key={file.file_url}><a href={file.file_url} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3 px-4 py-2 hover:bg-card-hover hover:text-accent"><FileText size={18} aria-hidden className="shrink-0 text-muted" /><span className="min-w-0 flex-1 wrap-anywhere">{file.name}</span><ExternalLink size={16} aria-label="เปิดแท็บใหม่" className="shrink-0 text-muted" /></a></li>
            ))}
          </ul>
        </Card>
      )}
      {invoices.length > 0 && (
        <Card className={SHEET}>
          <CardHeader title="ใบแจ้งหนี้" />
          <ul className="divide-y divide-border">
            {invoices.map((invoice, index) => (
              <li key={index} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0"><p className="font-medium wrap-anywhere">{invoice.title}</p><p className="text-sm text-muted">{INVOICE_STATUS_LABELS[invoice.status]}{invoice.due_date && ` · ครบกำหนด ${shortDay(invoice.due_date.slice(0, 10))}`}</p></div>
                <p className="shrink-0 font-semibold tabular-nums">{formatBaht(invoice.total_amount)}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className={SHEET}>
        <CardHeader title="ความคิดเห็น" />
        <form onSubmit={(event) => void submitComment(event)} className="space-y-3 p-4">
          {!tasks.length && nameField}
          <Textarea label="คำถามหรือความคิดเห็นถึงทีมงาน" value={comment} onChange={(event) => setComment(event.target.value)} rows={3} required />
          {failed?.at === "comment" && <FormError message={failed.text} />}
          <Button type="submit" loading={sending} disabled={!named} className="w-full">ส่งความคิดเห็น</Button>
          {!named && <p className="text-sm text-muted">กรอกชื่อของคุณ{tasks.length ? "ในส่วนงาน" : ""}ก่อน แล้วจึงส่งได้</p>}
        </form>
        {comments.length > 0 && (
          <ul className="divide-y divide-border border-t border-border">
            {comments.slice(0, 10).map((item, index) => <li key={index} className="px-4 py-3"><p className="text-sm font-semibold">{item.author_name}</p><p className="whitespace-pre-wrap wrap-anywhere">{item.content}</p></li>)}
          </ul>
        )}
      </Card>
    </>
  );

  return (
    <div className="min-h-dvh pb-10">
      <header className="on-rail bg-rail py-6 text-rail-muted lg:py-8">
        <div className="mx-auto flex max-w-7xl px-4 lg:px-6 flex-wrap items-end justify-between gap-x-12 gap-y-5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm"><Logo size="xs" /> Limit Code Studio</p>
            <h1 className="mt-4 text-2xl font-semibold text-rail-fg wrap-anywhere">{client.name}</h1>
            <p className="mt-1 text-sm">{[client.company, PROJECT_TYPE_LABELS[client.project_type]].filter(Boolean).join(" · ")}</p>
          </div>
          {tasks.length > 0 && (
            <div className="w-full lg:w-96">
              <p className="flex items-end justify-between gap-4"><span><span className="text-3xl font-semibold tabular-nums text-rail-fg">{progress}%</span> <span className="text-sm">ความคืบหน้า</span></span><span className="text-sm">เสร็จ {done} จาก {tasks.length} งาน</span></p>
              <StageBar counts={countStages(tasks)} className="mt-2" />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 lg:px-6 lg:py-6">
        <SplitView sideLabel="ไฟล์ ใบแจ้งหนี้ และความคิดเห็น" from="lg" side={side}>
          <div className="space-y-4 lg:space-y-6">
            {client.description && <p className="max-w-3xl whitespace-pre-wrap max-lg:pt-4">{client.description}</p>}
            <Card className={SHEET}>
              <CardHeader title="งานในโปรเจกต์" />
              {tasks.length > 0 ? (
                <>
                  <div className="border-b border-border bg-surface-soft p-4">
                    <div className="max-w-sm">{nameField}</div>
                    <p className="mt-1.5 text-sm text-muted">ใช้บอกทีมงานว่าใครอนุมัติ ขอแก้ หรือแสดงความคิดเห็น</p>
                  </div>
                  <ul className="divide-y divide-border">
                    {tasks.map((task) => {
                      const answer = feedback.find((item) => item.task_id === task.id);
                      const asking = feedbackTask === task.id;
                      return (
                        <li key={task.id} className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                            <div className="min-w-0 flex-1 basis-60">
                              <p className="font-medium wrap-anywhere">{task.title}</p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted"><StageLabel status={task.status} size={16} />{task.start_date && <span>เริ่ม {shortDay(task.start_date.slice(0, 10))}</span>}{task.due_date && <span>กำหนดส่ง {shortDay(task.due_date.slice(0, 10))}</span>}</p>
                            </div>
                            {answer && <StatusStamp label={answer.status === "approved" ? "อนุมัติแล้ว" : "ขอแก้ไขแล้ว"} tone={answer.status === "approved" ? "green" : "amber"} />}
                            <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
                              <Button variant="secondary" disabled={sending || !named} onClick={() => void submitFeedback(task.id, "approved")} aria-label={`อนุมัติ ${task.title}`}><Check size={17} aria-hidden /> อนุมัติ</Button>
                              <Button variant="secondary" disabled={sending || !named} aria-expanded={asking} onClick={() => { setFeedbackComment(""); setFeedbackTask(asking ? null : task.id); }} aria-label={`ขอแก้ไข ${task.title}`}><PencilLine size={17} aria-hidden /> ขอแก้ไข</Button>
                            </div>
                          </div>
                          {asking && (
                            <div className="mt-3 space-y-3">
                              <Textarea label="อยากให้แก้ตรงไหน" value={feedbackComment} onChange={(event) => setFeedbackComment(event.target.value)} rows={3} />
                              <Button loading={sending} onClick={() => void submitFeedback(task.id, "changes_requested")}>ส่งคำขอแก้ไข</Button>
                            </div>
                          )}
                          {failed?.at === task.id && <div className="mt-3"><FormError message={failed.text} /></div>}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : <p className="px-4 py-10 text-center text-muted">ทีมงานยังไม่ได้เพิ่มงานในโปรเจกต์นี้</p>}
            </Card>
          </div>
        </SplitView>
      </main>
    </div>
  );
}
