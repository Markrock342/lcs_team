import assert from "node:assert/strict";
import test from "node:test";
import { loadSource, pureModules } from "./helpers-load-source.ts";

type Row = Record<string, unknown>;
const pure = pureModules();
const rules = loadSource("src/lib/tasks/rules.ts", { ...pure, "@/lib/constants": loadSource("src/lib/constants.ts", {}) });
const calendar = loadSource("src/lib/tasks/calendar.ts", { ...pure, "@/lib/tasks/rules": rules });
const day = loadSource("src/lib/tasks/today.ts", pure);
const today = "2026-12-27";
const make = (id: string, extra: Row = {}): Row => ({ id, title: id, status: "pending", priority: "medium", parent_id: null, assigned_to: "me", created_by: "pm", start_date: null, due_date: null, ...extra });
const ids = (rows: Row[]) => rows.map((row) => row.id);

test("งานของฉันวันนี้: เลยกำหนด ใกล้ส่ง กำลังทำ หรือด่วนเท่านั้น", () => {
  const rows = [make("far", { due_date: "2026-12-31" }), make("soon", { due_date: "2026-12-30" }), make("late", { due_date: "2026-12-20" }), make("doing", { status: "in_progress" }), make("urgent", { priority: "urgent" }), make("idle"), make("review", { status: "review", due_date: today }), make("theirs", { assigned_to: "x", due_date: today })];
  assert.deepEqual(ids(day.myDay(rows, "me", today)), ["late", "soon", "urgent", "doing"]);
});

test("รอฉันตรวจ: งานที่ฉันสั่งหรือทั้งทีมเมื่อเป็นหัวหน้า ไม่รวมงานตัวเอง", () => {
  const rows = [make("mine", { status: "review" }), make("asked", { status: "review", assigned_to: "x", created_by: "me" }), make("other", { status: "review", assigned_to: "x" })];
  assert.deepEqual(ids(day.toReview(rows, "me", false)), ["asked"]);
  assert.deepEqual(ids(day.toReview(rows, "me", true)), ["asked", "other"]);
});

test("สิ่งแรกที่ต้องทำเรียงตามความเร่งด่วน และว่างเมื่อไม่มีอะไร", () => {
  const late = make("late", { due_date: "2026-12-26" });
  const due = make("due", { due_date: today });
  const doing = make("doing", { status: "in_progress" });
  const chat = { id: "c", kind: "chat", late: false };
  const invoice = { id: "i", kind: "invoice", late: true };
  const pick = (mine: Row[], review: Row[], follow: Row[]) => { const thing = day.firstThing(mine, review, follow, today); return thing && ((thing.task ?? thing.item) as Row).id; };
  assert.equal(pick([due, late], [make("r")], [chat, invoice]), "late");
  assert.equal(pick([doing, due], [make("r")], [chat, invoice]), "due");
  assert.equal(pick([doing], [make("r")], [chat, invoice]), "i");
  assert.equal(pick([doing], [make("r")], [chat]), "r");
  assert.equal(pick([doing], [], [chat]), "c");
  assert.equal(pick([doing], [], [{ id: "n", kind: "notice", late: false }]), "doing");
  assert.equal(pick([], [], []), null);
});

test("ปฏิทิน: งานมีแต่วันส่งก็ขึ้น เดือนเริ่มวันจันทร์และครอบทั้งเดือน", () => {
  assert.deepEqual(calendar.taskRange(make("a", { due_date: today })), { start: today, end: today });
  assert.deepEqual(calendar.taskRange(make("a", { start_date: today, due_date: "2026-12-01" })), { start: "2026-12-01", end: today });
  assert.equal(calendar.taskRange(make("a")), null);
  const weeks = calendar.monthWeeks("2026-12") as string[][];
  assert.deepEqual([weeks[0][0], weeks.at(-1)![6], weeks.length], ["2026-11-30", "2027-01-03", 5]);
  assert.equal((calendar.monthWeeks("2027-02") as string[][]).length, 4);
  assert.deepEqual([calendar.shiftMonth("2026-12", 1), calendar.shiftMonth("2026-01", -1)], ["2027-01", "2025-12"]);
});

test("แถบงานในสัปดาห์ไม่ทับกัน และนับงานที่แสดงไม่พอ", () => {
  const week = (calendar.monthWeeks("2026-12") as string[][])[1]; // 7–13 ธ.ค.
  const rows = [make("long", { start_date: "2026-12-01", due_date: "2026-12-09" }), make("same", { due_date: "2026-12-09" }), make("after", { start_date: "2026-12-10", due_date: "2026-12-20" }), make("hidden", { due_date: "2026-12-09" }), make("out", { due_date: "2026-12-14" })];
  const { bars, more } = calendar.weekBars(rows, week, 2);
  assert.deepEqual(bars.map((bar: Row) => [(bar.task as Row).id, bar.column, bar.span, bar.lane, bar.before, bar.after]), [["long", 0, 3, 0, true, false], ["same", 2, 1, 1, false, false], ["after", 3, 4, 0, false, true]]);
  assert.deepEqual(more, [0, 0, 1, 0, 0, 0, 0]);
});

test("รายการตามวันและภาระคน", () => {
  assert.deepEqual(calendar.agenda([make("b", { due_date: "2026-12-30" }), make("a", { start_date: "2026-12-02" }), make("n", { due_date: "2027-01-01" })], "2026-12").map((row: Row) => row.day), ["2026-12-02", "2026-12-30"]);
  const rows = [make("split", { assigned_to: null }), make("part", { parent_id: "split", assigned_to: "x", due_date: "2026-12-01" }), make("free", { assigned_to: null }), make("done", { status: "done" }), make("left", { assigned_to: "gone" }), make("ended", { assigned_to: null }), make("ended-part", { parent_id: "ended", status: "done" })];
  const load = calendar.workloads(rows, ["me", "x"], today) as Row[];
  assert.deepEqual(load.map((row) => [row.id, ids(row.open as Row[]), row.late]), [["x", ["part"], 1], ["gone", ["left"], 0], ["me", [], 0], [null, ["free", "ended"], 0]]);
  assert.deepEqual(rules.teamRows(rows, { ...rules.NO_FILTERS, assignee: rules.NO_ASSIGNEE }).map((row: Row) => (row.task as Row).id), ["free", "ended"]);
});

test("API วันนี้รวมสิ่งที่ต้องติดตามเป็นรายการเดียว ใช้วันตามเวลาไทย", async () => {
  const now = (pure["@/lib/thai-date"] as { thaiDay: () => string; shiftDay: (value: string, amount: number) => string });
  const row = {
    deals: [{ id: "d", title: "ดีล", next_follow_up: now.shiftDay(now.thaiDay(), -2) }], prospects: [],
    invoices: [{ id: "v", title: "งวด 1", status: "sent", due_date: now.shiftDay(now.thaiDay(), 3) }],
    notifications: [{ id: "n", title: "แจ้ง", body: null, link: "https://evil.example/x" }],
    channels: [{ id: "c", name: "#ทั่วไป", kind: "channel", dm_name: null, unread_count: 4 }],
  };
  let params: unknown[] = [];
  const route = loadSource("src/app/api/neon/today/route.ts", {
    ...pure,
    "next/server": { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) } },
    "@/lib/neon/auth": { getNeonAuthContext: async () => ({ ok: true, context: { userId: "me", profile: { role: "pm" } } }) },
    "@/lib/neon/server": { queryNeon: async (_sql: string, values: unknown[]) => { params = values; return { rows: [row] }; } },
  });
  const { items } = await (await route.GET()).json() as { items: Row[] };
  assert.equal(params[3], now.thaiDay());
  assert.deepEqual(items.map((item) => [item.kind, item.title, item.late, item.href]), [["chat", "ทั่วไป", false, "/chat?channel=c"], ["deal", "ดีล", true, "/sales?view=today"], ["invoice", "งวด 1", false, "/finance?receive=v"], ["notice", "แจ้ง", false, "/notifications"]]);
  assert.match(items[1].detail as string, /เลยนัด 2 วัน/);
});

test("งานของวันที่เลือก: ต้องส่งวันนั้นมาก่อน งานที่คร่อมวันนั้นแยกไว้", () => {
  const rows = [make("due", { start_date: "2026-12-20", due_date: today }), make("one", { start_date: today }), make("across", { start_date: "2026-12-20", due_date: "2026-12-30" }), make("starts", { start_date: today, due_date: "2026-12-28" }), make("past", { start_date: "2026-12-01", due_date: "2026-12-26" }), make("next", { due_date: "2026-12-28" }), make("none")];
  const { dueToday, running } = calendar.dayTasks(rows, today) as { dueToday: Row[]; running: Row[] };
  assert.deepEqual([ids(dueToday), ids(running)], [["due", "one"], ["across", "starts"]]);
});
