"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Bug, Code2, FileCode2, History, ListChecks, Mail, Pencil, Plus, Trash2, X } from "lucide-react";
import { useRole } from "@/components/RoleProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { FormActions, FormError } from "@/components/form-ui";
import { RowMenu } from "@/components/mobile-ui";
import { PageMenu, useBarTitle } from "@/components/PageBar";
import { useWide } from "@/hooks/useWide";
import { Button, ErrorState, Input, Modal } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { shortTime } from "@/lib/chat/messages";
import { patchData, useData } from "@/lib/data/use-data";
import { neonRequest } from "@/lib/neon/client";

type Conversation = { id: string; title: string; repository: string | null; updated_at: string };
type ContextFile = { repository: string; path: string; ref: string | null };
type Message = { id: string; role: "user" | "assistant"; content: string; context_files: ContextFile[] };
type List = { conversations: Conversation[]; configured: boolean };
type Thread = List & { messages: Message[] };
/** คำถามล่าสุดที่กำลังส่ง ล้มแล้วยังอยู่ให้ลองใหม่ด้วยรหัสเดิม */
type Asked = { id: string; conversationId: string | null; content: string; files: ContextFile[]; status: "sending" | "failed" | "done"; error?: string; answer: Message[] };

const NEW = "new";
const threadKey = (id: string) => `/api/assistant?id=${encodeURIComponent(id)}`;
/** ถามได้โดยไม่ต้องเห็นงานในระบบ เพราะผู้ช่วยอ่านได้เฉพาะสิ่งที่ส่งให้ */
const EXAMPLES = [
  { icon: Mail, label: "เขียนข้อความถึงลูกค้า", text: "ช่วยเขียนข้อความสุภาพและกระชับถึงลูกค้า เรื่อง: " },
  { icon: ListChecks, label: "แตกงานเป็นขั้นตอน", text: "ช่วยแตกงานนี้เป็นขั้นตอนย่อยที่แบ่งให้ทีมทำได้: " },
  { icon: Bug, label: "อธิบายข้อความผิดพลาด", text: "ช่วยอธิบายข้อความผิดพลาดนี้และบอกวิธีแก้ทีละขั้น:\n" },
];

function Content({ text }: { text: string }) {
  return (
    <div className="assistant-message space-y-3">
      {text.split(/(```[\s\S]*?```)/g).filter(Boolean).map((block, index) => {
        if (!block.startsWith("```") || !block.endsWith("```")) return <p key={index} className="whitespace-pre-wrap leading-7 wrap-anywhere">{block.trim()}</p>;
        const inner = block.slice(3, -3);
        const line = inner.indexOf("\n");
        return <pre key={index} tabIndex={0}><code>{line >= 0 ? inner.slice(line + 1) : inner}</code></pre>;
      })}
    </div>
  );
}

function Bubble({ message, faded }: { message: Message; faded?: boolean }) {
  const own = message.role === "user";
  return (
    <article aria-label={own ? "คำถามของคุณ" : "คำตอบ"} className={`flex gap-3 ${own ? "justify-end" : ""}`}>
      {!own && <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><Bot size={16} aria-hidden /></span>}
      <div className={`min-w-0 ${own ? `max-w-[88%] rounded-2xl rounded-tr-lg bg-accent-soft px-4 py-2.5 ${faded ? "opacity-70" : ""}` : "flex-1 py-1"}`}>
        {message.context_files?.length > 0 && <p className="mb-1.5 flex flex-wrap gap-1.5 text-xs text-muted">{message.context_files.map((file) => <span key={file.path} className="inline-flex items-center gap-1 rounded-lg bg-card px-2 py-1"><FileCode2 size={12} aria-hidden /> {file.path}</span>)}</p>}
        <Content text={message.content} />
      </div>
    </article>
  );
}

function ConversationList({ loading, conversations, id, onOpen, onNew }: { loading: boolean; conversations: Conversation[]; id: string | null; onOpen: (id: string) => void; onNew: () => void }) {
  return (
    <>
      <div className="flex shrink-0 items-center border-b border-border p-2 max-lg:pb-3"><Button variant="secondary" onClick={onNew} className="w-full"><Plus size={17} /> เริ่มบทสนทนาใหม่</Button></div>
      <div className="min-h-0 flex-1 overflow-y-auto py-2 lg:px-2">
        {loading ? <ListSkeleton rows={4} /> : conversations.length ? (
          <ul className="space-y-0.5">
            {conversations.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onOpen(item.id)} aria-current={item.id === id || undefined} className={`flex min-h-12 w-full items-center gap-2 rounded-lg px-3 py-2 text-left lg:min-h-10 ${item.id === id ? "bg-accent-soft" : "hover:bg-card-hover"}`}>
                  <span className="min-w-0 flex-1 truncate font-medium lg:text-sm">{item.title}</span>
                  <span className="shrink-0 text-xs text-muted">{shortTime(item.updated_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="px-3 py-8 text-center text-sm text-muted">ยังไม่มีบทสนทนา</p>}
      </div>
    </>
  );
}

function Examples({ disabled, onPick }: { disabled: boolean; onPick: (text: string) => void }) {
  const row = "flex min-h-12 w-full items-center gap-3 rounded-lg border border-border bg-card px-3 text-left font-medium hover:border-control hover:bg-card-hover disabled:opacity-50";
  return (
    <ul aria-label="ตัวอย่างคำถาม" className="mx-auto w-full max-w-3xl grid shrink-0 gap-2 px-2.5 pb-2.5 sm:grid-cols-2 sm:px-3 lg:pt-1">
      {EXAMPLES.map(({ icon: Icon, label, text }) => (
        <li key={label}><button type="button" disabled={disabled} onClick={() => onPick(text)} className={row}><Icon size={18} aria-hidden className="shrink-0 text-accent" /> {label}</button></li>
      ))}
      <li><Link href="/code" className={row}><Code2 size={18} aria-hidden className="shrink-0 text-accent" /> เลือกไฟล์โค้ดมาถาม</Link></li>
    </ul>
  );
}

function RenameForm({ conversation, onClose }: { conversation: Conversation; onClose: () => void }) {
  const [title, setTitle] = useState(conversation.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !title.trim()) return;
    setSaving(true);
    try {
      await neonRequest("/api/assistant", { method: "POST", body: JSON.stringify({ action: "rename", conversationId: conversation.id, title: title.trim() }) });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เปลี่ยนชื่อไม่สำเร็จ ลองอีกครั้ง");
      setSaving(false);
    }
  }
  return (
    <Modal open onClose={onClose} title="เปลี่ยนชื่อบทสนทนา">
      <form onSubmit={submit} className="space-y-5">
        <FormError message={error} />
        <Input data-autofocus label="ชื่อบทสนทนา" value={title} maxLength={64} required onChange={(event) => setTitle(event.target.value)} />
        <FormActions><Button type="submit" loading={saving} disabled={!title.trim()}>บันทึกชื่อ</Button></FormActions>
      </form>
    </Modal>
  );
}

export function AssistantView() {
  const params = useSearchParams();
  const { isAdmin } = useRole();
  const { confirm, toast } = useActionFeedback();
  const { data: list, error, loading, reload } = useData<List>("/api/assistant");
  const repository = params.get("repo")?.trim();
  const path = params.get("path")?.trim();
  const [files, setFiles] = useState<ContextFile[]>(() => (repository && path ? [{ repository, path, ref: params.get("ref")?.trim() || null }] : []));
  const [input, setInput] = useState("");
  const [asked, setAsked] = useState<Record<string, Asked>>({});
  const [listOpen, setListOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const conversations = list?.conversations ?? [];
  const wanted = params.get("conversation");
  const id = repository || wanted === "new" ? null : wanted ?? conversations[0]?.id ?? null;
  const current = conversations.find((item) => item.id === id) ?? null;
  const thread = useData<Thread>(id ? threadKey(id) : null);
  const configured = list?.configured ?? true;
  // เก็บแยกตามบทสนทนา คำถามที่ส่งล้มจึงไม่ถูกคำถามของเรื่องอื่นทับ
  const here = asked[id ?? NEW] ?? null;
  const known = thread.data?.messages ?? [];
  const extra: Message[] = here ? [{ id: here.id, role: "user" as const, content: here.content, context_files: here.files }, ...here.answer].filter((message) => !known.some((row) => row.id === message.id)) : [];
  const messages = [...known, ...extra];
  const sending = here?.status === "sending";
  const count = messages.length;
  const wide = useWide("(min-width: 64rem)");
  useBarTitle(current?.title);
  const empty = !thread.loading && !thread.error && !count;
  const menu = current ? [{ label: "เปลี่ยนชื่อ", icon: <Pencil size={16} />, onClick: () => setRenaming(true) }, { label: "ลบบทสนทนา", icon: <Trash2 size={16} />, onClick: () => void remove(), danger: true }] : [];

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count, id, here?.status]);

  function go(next: string) {
    window.history.replaceState(null, "", `/assistant?conversation=${encodeURIComponent(next)}`);
    setListOpen(false);
  }

  function startNew() {
    go("new");
    setFiles([]);
    if (asked[NEW]?.status === "done") drop(NEW);
    // รอให้แผ่นรายการบนมือถือปิดและคืนโฟกัสก่อน
    requestAnimationFrame(() => field.current?.focus());
  }

  const put = (key: string, value: Asked) => setAsked((all) => ({ ...all, [key]: value }));
  const drop = (key: string) => setAsked((all) => Object.fromEntries(Object.entries(all).filter(([name]) => name !== key)));

  async function ask(question: Pick<Asked, "id" | "conversationId" | "content" | "files">) {
    const key = question.conversationId ?? NEW;
    put(key, { ...question, status: "sending", answer: [] });
    try {
      const data = await neonRequest<{ conversationId: string; messages: Message[] }>("/api/assistant", {
        method: "POST",
        body: JSON.stringify({ action: "message", id: question.id, conversationId: question.conversationId, content: question.content, contextFiles: question.files }),
      });
      if (key === NEW) drop(NEW);
      put(data.conversationId, { ...question, conversationId: data.conversationId, status: "done", answer: data.messages.filter((message) => message.role === "assistant") });
      if (question.conversationId) {
        void patchData<Thread>(threadKey(data.conversationId), (page) => ({ ...page, messages: [...page.messages.filter((row) => !data.messages.some((message) => message.id === row.id)), ...data.messages] }));
      } else {
        // ยังอยู่หน้าบทสนทนาใหม่ จึงย้ายไปบทสนทนาที่เพิ่งสร้าง ถ้าเปิดเรื่องอื่นไปแล้วไม่ดึงกลับ
        const now = new URLSearchParams(window.location.search);
        if (window.location.pathname === "/assistant" && (now.get("repo") || now.get("conversation") === "new" || !now.get("conversation"))) go(data.conversationId);
      }
    } catch (cause) {
      put(key, { ...question, status: "failed", error: cause instanceof Error ? cause.message : "ส่งคำถามไม่สำเร็จ", answer: [] });
    }
  }

  function submit() {
    const content = input.trim();
    if (!content || sending || !configured) return;
    setInput("");
    setFiles([]);
    void ask({ id: crypto.randomUUID(), conversationId: id, content, files });
  }

  async function remove() {
    if (!current || !(await confirm({ title: "ลบบทสนทนา", message: `ลบ "${current.title}" ออกจากรายการของคุณ`, confirmLabel: "ลบบทสนทนา", danger: true }))) return;
    try {
      await neonRequest(`/api/assistant?id=${current.id}`, { method: "DELETE" });
      go("new");
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "ลบบทสนทนาไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  if (error && !list) return <div className="flex-1 p-4"><ErrorState title="เปิดผู้ช่วยไม่สำเร็จ" description={error.message} onRetry={() => void reload()} /></div>;

  // ยังไม่รู้ว่ามีบทสนทนาเดิมไหม จึงยังไม่วางโครง ไม่อย่างนั้นช่องพิมพ์จะกระโดดตอนข้อมูลมาถึง
  if (loading) return <div key="wait" className="mx-auto w-full max-w-3xl flex-1 p-4"><ListSkeleton rows={4} label="กำลังเปิดผู้ช่วย" /></div>;

  return (
    <div key="ready" className="flex h-full min-h-0 flex-1 overflow-hidden">
      {conversations.length > 0 && (
        <aside aria-label="บทสนทนาของฉัน" className="flex min-h-0 w-72 shrink-0 flex-col border-r border-border bg-background max-lg:hidden">
          <ConversationList loading={loading} conversations={conversations} id={id} onOpen={go} onNew={startNew} />
        </aside>
      )}
      <PageMenu>
        <button type="button" onClick={() => setListOpen(true)} aria-label="เปิดรายการบทสนทนา" aria-haspopup="dialog" className="flex size-11 items-center justify-center rounded-lg text-rail-fg active:bg-rail-hover"><History size={20} aria-hidden /></button>
        {menu.length > 0 && <RowMenu onRail items={menu} />}
      </PageMenu>

      <section aria-label="บทสนทนา" className={`flex min-h-0 min-w-0 flex-1 flex-col ${empty ? "lg:justify-center lg:pb-[14vh]" : ""}`}>
        <h1 className={current ? "sr-only lg:hidden" : "sr-only"}>{current?.title ?? "LCS Assistant"}</h1>
        {current && (
          <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-border pl-4 pr-2 max-lg:hidden">
            <h1 className="min-w-0 flex-1 truncate font-semibold">{current.title}</h1>
            <RowMenu items={menu} />
          </header>
        )}

        {!configured && <p role="status" className="shrink-0 bg-(--status-amber-bg) px-4 py-3 text-sm text-(--status-amber-fg)">ผู้ช่วยยังไม่พร้อมใช้ {isAdmin ? "ใส่ค่า OPENAI_API_KEY ที่เซิร์ฟเวอร์แล้ว deploy ใหม่" : "แจ้งแอดมินให้ตั้งค่า AI ก่อน"} บทสนทนาเก่ายังเปิดอ่านได้</p>}

        <div ref={box} role="log" aria-label="ข้อความ" tabIndex={0} className={`min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 ${empty ? "flex-1 lg:flex-none" : "flex-1"}`}>
          {thread.loading && !count ? <div className="mx-auto max-w-3xl"><ListSkeleton rows={4} label="กำลังเปิดบทสนทนา" /></div>
            : thread.error && !count ? <div className="mx-auto max-w-3xl"><ErrorState title="เปิดบทสนทนานี้ไม่สำเร็จ" description={thread.error.message} onRetry={() => void thread.reload()} /></div>
              : !count ? (
                <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-end lg:px-3">
                  <h2 className="text-xl font-semibold lg:text-2xl">ให้ช่วยเรื่องอะไร</h2>
                  <p className="mt-1 text-muted">ตอบจากข้อความและไฟล์ที่คุณส่งให้ ไม่เห็นงานในระบบ</p>
                </div>
              ) : (
                <div className="mx-auto max-w-3xl space-y-6">
                  {messages.map((message) => <Bubble key={message.id} message={message} faded={here?.status === "sending" && message.id === here.id} />)}
                  {here?.status === "sending" && <div role="status" className="flex items-center gap-3 text-sm text-muted"><span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-accent"><Bot size={16} aria-hidden /></span><span className="brief-dots" aria-hidden><span /><span /><span /></span> กำลังคิดคำตอบ</div>}
                  {here?.status === "failed" && (
                    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-(--status-red-bg) px-4 py-3 text-sm text-(--status-red-fg)">
                      <span className="min-w-0 flex-1 basis-60">{here.error}</span>
                      <Button variant="secondary" onClick={() => { setInput(here.content); setFiles(here.files); drop(id ?? NEW); field.current?.focus(); }}>แก้คำถาม</Button>
                      <Button onClick={() => void ask(here)}>ลองอีกครั้ง</Button>
                    </div>
                  )}
                </div>
              )}
        </div>

        {empty && !wide && <div className="shrink-0 in-data-keyboard:hidden"><Examples disabled={!configured} onPick={(text) => { setInput(text); field.current?.focus(); }} /></div>}

        <form onSubmit={(event) => { event.preventDefault(); submit(); }} className={`shrink-0 border-t border-border p-2.5 sm:p-3 ${empty ? "lg:border-t-0" : ""}`}>
          <div className="mx-auto max-w-3xl">
            {files.map((file) => (
              <div key={file.path} className="mb-2 flex min-h-11 items-center gap-2 rounded-lg bg-surface-soft pl-3 text-sm">
                <FileCode2 size={15} aria-hidden className="shrink-0 text-accent" /> <span className="min-w-0 flex-1 truncate">{file.path}</span>
                <button type="button" onClick={() => setFiles(files.filter((row) => row !== file))} aria-label={`เอา ${file.path} ออก`} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-card-hover"><X size={15} /></button>
              </div>
            ))}
            <div className="flex items-end gap-1 rounded-2xl border border-control bg-card p-1 focus-box">
              <textarea
                ref={field}
                value={input}
                rows={Math.min(6, input.split("\n").length)}
                maxLength={8_000}
                disabled={!configured}
                aria-label="ข้อความถึงผู้ช่วย"
                placeholder={configured ? "พิมพ์คำถาม" : "ผู้ช่วยยังไม่พร้อมใช้"}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  submit();
                }}
                className={`max-h-40 flex-1 ${empty ? "min-h-11 lg:min-h-24" : "min-h-11"} resize-none bg-transparent px-3 py-2.5 text-base placeholder:text-muted disabled:opacity-60`}
              />
              <button type="submit" disabled={!input.trim() || sending || !configured} aria-label="ส่งคำถาม" className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent hover:bg-accent-dim disabled:bg-surface-soft disabled:text-muted"><ArrowUp size={19} /></button>
            </div>
            <p className="mt-1.5 text-balance text-center text-xs text-muted">เห็นเฉพาะคุณ ข้อความถูกส่งไปประมวลผลที่ OpenAI ตรวจคำตอบก่อนนำไปใช้</p>
          </div>
        </form>
        {empty && wide && <Examples disabled={!configured} onPick={(text) => { setInput(text); field.current?.focus(); }} />}
      </section>
      <Modal open={listOpen} onClose={() => setListOpen(false)} title="บทสนทนาของฉัน"><ConversationList loading={loading} conversations={conversations} id={id} onOpen={go} onNew={startNew} /></Modal>
      {renaming && current && <RenameForm conversation={current} onClose={() => setRenaming(false)} />}
    </div>
  );
}
