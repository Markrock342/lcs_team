import assert from "node:assert/strict";
import test from "node:test";
import { loadSource, pureModules } from "./helpers-load-source.ts";

const me = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const third = "33333333-3333-4333-8333-333333333333";
const taskId = "44444444-4444-4444-8444-444444444444";

const thaiDate = loadSource("src/lib/thai-date.ts", {});
const constants = loadSource("src/lib/constants.ts", {});
const payload = loadSource("src/lib/tasks/payload.ts", { "@/lib/task-schedule": loadSource("src/lib/task-schedule.ts", {}) });
const rules = loadSource("src/lib/tasks/rules.ts", { "@/lib/constants": constants, "@/lib/thai-date": thaiDate });

type Row = Record<string, unknown>;
/** ฐานข้อมูลจำลองขนาดเล็กที่จำงานตามรหัส */
function tasksRoute(rows: Row[] = [], role = "pm") {
  const store = new Map(rows.map((row) => [row.id as string, { ...row }]));
  const calls: { sql: string; params: unknown[] }[] = [];
  let made = 0;
  const query = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (sql.startsWith("INSERT INTO public.tasks")) {
      const id = (params[0] as string) ?? `new-${++made}`;
      if (store.has(id)) return { rows: [], rowCount: 0 };
      const fields = payload.TASK_FIELDS as string[];
      const row: Row = { id, created_by: params[1], ...Object.fromEntries(fields.map((field, index) => [field, params[index + 2]])) };
      store.set(id, row);
      return { rows: [row], rowCount: 1 };
    }
    if (sql.startsWith("UPDATE public.tasks")) {
      const row = store.get(params[0] as string)!;
      for (const [, field, index] of sql.matchAll(/(\w+) = \$(\d+)/g)) if (field !== "id") row[field] = params[Number(index) - 1];
      return { rows: [{ ...row }], rowCount: 1 };
    }
    if (/parent_id = \$1/.test(sql)) return { rows: [...store.values()].filter((row) => row.parent_id === params[0]), rowCount: 0 };
    if (sql.startsWith("SELECT * FROM public.tasks")) {
      const row = store.get(params[0] as string);
      const visible = row && (!/created_by/.test(sql) || row.created_by === params[1]);
      return { rows: visible ? [{ ...row }] : [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  };
  const auth = { ok: true, context: { userId: me, profile: { id: me, role } } };
  const loaded = loadSource("src/app/api/neon/tasks/route.ts", {
    ...pureModules(),
    "next/server": { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) } },
    "@/lib/neon/auth": { getNeonAuthContext: async () => auth, requireNeonPermission: async () => auth },
    "@/lib/neon/server": { queryNeon: query, withNeonTransaction: async (run: (db: unknown) => unknown) => run({ query }) },
    "@/lib/tasks/payload": payload,
  });
  const send = async (method: string, body: unknown) => {
    const response = await loaded[method](new Request("http://localhost/api", { method, body: JSON.stringify(body) }));
    return { status: response.status, body: await response.json() };
  };
  return { send, store, calls };
}
const saved = { id: taskId, title: "เดิม", description: "รายละเอียด", client_id: other, status: "pending", priority: "high", assigned_to: other, start_date: "2026-12-10", due_date: "2026-12-12", duration_days: 3, progress: 40, parent_id: null, image_url: null, created_by: me };

test("แก้ทีละช่อง ช่องที่ไม่ได้ส่งต้องคงเดิม", async () => {
  const { send, store } = tasksRoute([saved]);
  const result = await send("PATCH", { id: taskId, due_date: "2026-12-20" });
  assert.equal(result.status, 200);
  assert.deepEqual(store.get(taskId), { ...saved, due_date: "2026-12-20", duration_days: 11 });
});

test("กำหนดส่งก่อนวันเริ่มไม่ผ่าน แม้ส่งมาช่องเดียว", async () => {
  const { send, store } = tasksRoute([saved]);
  const result = await send("PATCH", { id: taskId, due_date: "2026-12-09" });
  assert.equal(result.status, 400);
  assert.match(result.body.error, /วันเริ่ม/);
  assert.equal(store.get(taskId)!.due_date, "2026-12-12");
  assert.equal((await send("POST", { title: "ใหม่", start_date: "2026-12-10", due_date: "2026-12-01" })).status, 400);
  assert.equal((await send("PATCH", { id: taskId, due_date: "2026-02-31" })).status, 400);
});

test("สองคนแก้ช่องเดียวกันต้องไม่ทับกันเงียบๆ แต่คนละช่องผ่าน", async () => {
  const { send, store } = tasksRoute([saved]);
  const clash = await send("PATCH", { id: taskId, title: "ของฉัน", expected: { title: "ที่ฉันเห็นตอนแรก" } });
  assert.equal(clash.status, 409);
  assert.equal(store.get(taskId)!.title, "เดิม");
  assert.equal((await send("PATCH", { id: taskId, title: "ของฉัน", expected: { title: "เดิม" } })).status, 200);
  // อีกคนเปลี่ยนเป็นค่าเดียวกับที่ฉันต้องการแล้ว ไม่ต้องเตือน
  assert.equal((await send("PATCH", { id: taskId, title: "ของฉัน", expected: { title: "เดิม" } })).status, 200);
});

test("เปลี่ยนสถานะแล้วมีประวัติจากอะไรเป็นอะไร แก้ช่องอื่นไม่มี", async () => {
  const { send, calls } = tasksRoute([saved]);
  await send("PATCH", { id: taskId, status: "in_progress" });
  const log = calls.find((call) => call.sql.includes("activity_logs"));
  assert.equal(log?.params[0], me);
  assert.deepEqual(JSON.parse(log?.params[3] as string), { from: "pending", to: "in_progress" });
  const count = calls.filter((call) => call.sql.includes("activity_logs")).length;
  await send("PATCH", { id: taskId, title: "x" });
  await send("PATCH", { id: taskId, status: "in_progress" });
  assert.equal(calls.filter((call) => call.sql.includes("activity_logs")).length, count);
});

test("เลือกหลายคนได้งานหลักหนึ่งใบและงานย่อยคนละใบ ส่งซ้ำไม่เพิ่ม", async () => {
  const { send, store } = tasksRoute();
  const body = { id: taskId, title: "ทำหน้าแรก", due_date: "2026-12-30", assignees: [other, third, other] };
  const first = await send("POST", body);
  assert.equal(first.status, 201);
  assert.equal(first.body.task.assigned_to, null);
  assert.deepEqual(first.body.subtasks.map((task: Row) => [task.parent_id, task.assigned_to, task.due_date]), [[taskId, other, "2026-12-30"], [taskId, third, "2026-12-30"]]);
  const again = await send("POST", body);
  assert.equal(again.status, 200);
  assert.equal(again.body.subtasks.length, 2);
  assert.equal(store.size, 3);
});

test("คนเดียวได้งานใบเดียว และรหัสงานของคนอื่นใช้ซ้ำไม่ได้", async () => {
  const { send, store } = tasksRoute([{ ...saved, created_by: other }]);
  const one = await send("POST", { title: "งานเดียว", assignees: [other] });
  assert.equal(one.body.task.assigned_to, other);
  assert.equal(one.body.subtasks.length, 0);
  const clash = await send("POST", { id: taskId, title: "ทับ" });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.task, undefined);
  assert.equal(store.get(taskId)!.title, "เดิม");
});

test("ข้อมูลผิดรูปถูกปฏิเสธก่อนเขียน", async () => {
  const { send, calls } = tasksRoute([saved]);
  for (const body of [{ status: "unknown" }, { title: " " }, { assigned_to: "x" }, { progress: 101 }, { parent_id: taskId }, {}, { role: "admin" }]) {
    assert.equal((await send("PATCH", { id: taskId, ...body })).status, 400, JSON.stringify(body));
  }
  for (const assignees of ["x", ["x"], Array(21).fill(other)]) assert.equal((await send("POST", { title: "ก", assignees })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await send("PATCH", { id: third, title: "ไม่มี" })).status, 404);
});

const make = (id: string, extra: Row = {}): Row => ({ id, title: id, status: "pending", priority: "medium", parent_id: null, assigned_to: null, due_date: null, client_id: null, created_at: "2026-12-01", updated_at: "2026-12-01", ...extra });

test("สถานะ 5 ค่าแสดงเป็น 4 ช่อง และเดินหน้าได้ทีละขั้น", () => {
  assert.deepEqual(["pending", "waiting", "in_progress", "review", "done"].map((status) => rules.columnOf(status).key), ["todo", "todo", "in_progress", "review", "done"]);
  assert.deepEqual(["pending", "waiting", "in_progress", "review", "done"].map((status) => rules.nextStep(status)?.to ?? null), ["in_progress", "in_progress", "review", "done", null]);
});

test("ของฉันรวมงานย่อย ไม่รวมงานเสร็จและงานคนอื่น", () => {
  const tasks = [make("a", { assigned_to: me }), make("b", { assigned_to: other }), make("c", { assigned_to: me, status: "done" }), make("d", { assigned_to: me, parent_id: "b" })];
  assert.deepEqual(rules.myRows(tasks, me, rules.NO_FILTERS).map((row: Row) => (row.task as Row).id), ["a", "d"]);
});

test("ทั้งทีม: งานย่อยอยู่ใต้งานหลัก และงานย่อยที่ค้างไม่หายเมื่องานหลักเสร็จ", () => {
  const tasks = [make("p", { status: "done" }), make("s", { parent_id: "p", due_date: "2026-12-05" }), make("q", { due_date: "2026-12-30" }), make("t", { parent_id: "q", due_date: "2026-12-02", assigned_to: me }), make("orphan", { parent_id: "gone" })];
  const rows = rules.teamRows(tasks, rules.NO_FILTERS);
  assert.deepEqual(rows.map((row: Row) => [(row.task as Row).id, (row.subtasks as Row[]).map((task) => task.id), row.due]), [["p", ["s"], "2026-12-05"], ["q", ["t"], "2026-12-02"], ["orphan", [], null]]);
  assert.deepEqual(rules.teamRows(tasks, { ...rules.NO_FILTERS, assignee: me }).map((row: Row) => (row.task as Row).id), ["q"]);
});

test("จัดกลุ่มตามวันส่ง เรียงเลยกำหนดก่อน", () => {
  const rows = ["2026-12-26", "2026-12-27", "2027-01-03", "2027-01-04", null].map((due, index) => ({ task: make(String(index)), subtasks: [], due }));
  assert.deepEqual(rules.groupByDue(rows.reverse(), "2026-12-27").map((group: Row) => [group.key, (group.rows as Row[]).length]), [["overdue", 1], ["today", 1], ["week", 1], ["later", 1], ["none", 1]]);
  assert.equal(rules.dueText({ due_date: "2026-12-25", status: "review" }, "2026-12-27").text, "เลย 2 วัน");
  assert.equal(rules.dueText({ due_date: "2026-12-25", status: "done" }, "2026-12-27").late, false);
});

test("วันตามเวลาไทย ก่อน 7 โมงเช้าต้องเป็นวันใหม่แล้ว", () => {
  assert.equal(thaiDate.thaiDay(new Date("2026-12-26T18:30:00Z")), "2026-12-27");
  assert.equal(thaiDate.thaiDay(new Date("2026-12-27T16:59:59Z")), "2026-12-27");
  assert.equal(thaiDate.thaiDay(new Date("2026-12-27T17:00:00Z")), "2026-12-28");
  assert.equal(thaiDate.shiftDay("2026-12-31", 1), "2027-01-01");
});
