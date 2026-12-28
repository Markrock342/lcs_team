import assert from "node:assert/strict";
import test from "node:test";
import { loadSource, pureModules } from "./helpers-load-source.ts";

type Row = Record<string, unknown>;
const me = "11111111-1111-4111-8111-111111111111";
const project = "22222222-2222-4222-8222-222222222222";
const pure = pureModules();
const payload = pure["@/lib/clients/payload"] as Row & { parseNewClient: (body: Row) => Row; parseClientChanges: (body: Row) => Row; webLink: (value: unknown, label: string) => string | null };
const rules = loadSource("src/lib/tasks/rules.ts", { ...pure, "@/lib/constants": loadSource("src/lib/constants.ts", {}) });
const constants = loadSource("src/lib/constants.ts", {});
const summary = loadSource("src/lib/clients/summary.ts", { "@/lib/tasks/rules": rules, "@/lib/constants": constants });
const tree = loadSource("src/lib/code-tree.ts", {});
const json = { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) } };

function clientsRoute(role: string, saved: Row | null, invoices = 0, linked = false) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const query = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (sql.startsWith("INSERT INTO public.clients")) return { rows: saved ? [] : [{ id: params[0], name: params[2] }] };
    if (sql.includes("FROM public.invoices")) return { rows: [{ total: invoices }] };
    if (linked && sql.startsWith("DELETE")) throw Object.assign(new Error("fk"), { code: "23503" });
    if (sql.startsWith("UPDATE")) return { rows: [{ ...saved, name: saved?.name }] };
    if (sql.startsWith("SELECT")) return { rows: saved && (!sql.includes("created_by") || saved.created_by === params[1]) ? [saved] : [] };
    return { rows: [] };
  };
  const loaded = loadSource("src/app/api/neon/clients/route.ts", {
    ...pure,
    "next/server": json,
    "@/lib/neon/auth": { getNeonAuthContext: async () => ({}), requireNeonPermission: async () => ({ ok: true, context: { userId: me, profile: { role } } }) },
    "@/lib/neon/server": { queryNeon: query, withNeonTransaction: async (run: (db: unknown) => unknown) => run({ query }) },
  });
  const send = (method: string, body: Row) => loaded[method](new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) })) as Promise<Response>;
  const wrote = (start: string) => calls.find((call) => call.sql.trim().startsWith(start));
  return { send, wrote };
}

test("ลิงก์รับเฉพาะ http(s) และ repository ต้องเป็นของ GitHub", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "ftp://a.co", "ไม่ใช่ลิงก์", 5]) assert.throws(() => payload.webLink(bad, "Figma"), /ลิงก์ Figma ไม่ถูกต้อง/, String(bad));
  assert.equal(payload.webLink(" figma.com/x ", "Figma"), "https://figma.com/x");
  assert.equal(payload.webLink("", "Figma"), null);
  for (const good of ["https://github.com/a/b.git", "github.com/a/b/", "a/b", "https://www.github.com/a/b/tree/main"]) assert.equal(payload.parseClientChanges({ repo_url: good }).repo_url, "https://github.com/a/b", good);
  for (const bad of ["https://gitlab.com/a/b", "gitlab.com/team", "https://github.com/a", "https://github.com.evil.co/a/b"]) assert.throws(() => payload.parseClientChanges({ repo_url: bad }), /GitHub/, bad);
});

test("สร้างด้วยชื่ออย่างเดียวได้ แก้เฉพาะช่องที่ส่ง", () => {
  const created = payload.parseNewClient({ name: " แอป " });
  assert.deepEqual([created.name, created.status, created.project_type, created.company], ["แอป", "lead", "other", null]);
  assert.deepEqual(payload.parseClientChanges({ status: "paused" }), { status: "paused" });
  for (const bad of [{}, { name: " " }, { status: "x" }, { budget: -1 }, { created_by: me }]) assert.throws(() => payload.parseClientChanges(bad));
});

test("แก้โปรเจกต์: ชนเฉพาะช่องเดียวกัน และบันทึกประวัติ", async () => {
  const saved = { id: project, name: "แอป", status: "active", notes: "ใหม่กว่า", budget: "5000.00", repo_url: null };
  const conflict = clientsRoute("pm", saved);
  assert.equal((await conflict.send("PATCH", { id: project, notes: "ของฉัน", expected: { notes: "เก่า" } })).status, 409);
  assert.equal(conflict.wrote("UPDATE"), undefined);
  const fine = clientsRoute("pm", saved);
  assert.equal((await fine.send("PATCH", { id: project, status: "paused", budget: 6000, expected: { status: "active", budget: "5000", notes: "เก่า" } })).status, 200);
  assert.doesNotMatch(fine.wrote("UPDATE")!.sql, /notes|name =/);
  assert.equal(fine.wrote("INSERT INTO public.activity_logs")!.params[1], "status");
});

test("สร้างซ้ำด้วยรหัสเดิมได้ใบเดิม และไม่ได้ของคนอื่น", async () => {
  const again = await clientsRoute("pm", { id: project, name: "แอป", created_by: me }).send("POST", { id: project, name: "แอป" });
  assert.deepEqual([again.status, (await again.json() as Row).repeated], [200, true]);
  assert.equal((await clientsRoute("pm", { id: project, name: "แอป", created_by: "x" }).send("POST", { id: project, name: "แอป" })).status, 409);
});

test("ลบโปรเจกต์: เฉพาะแอดมิน พิมพ์ชื่อตรง และไม่มีเอกสารการเงิน", async () => {
  const saved = { id: project, name: "แอป" };
  for (const [role, name, invoices, status] of [["pm", "แอป", 0, 403], ["admin", "แอ", 0, 400], ["admin", undefined, 0, 400], ["admin", "แอป", 2, 409], ["admin", " แอป ", 0, 200]] as const) {
    const route = clientsRoute(role, saved, invoices);
    assert.equal((await route.send("DELETE", { id: project, name })).status, status, `${role} ${name} ${invoices}`);
    assert.equal(Boolean(route.wrote("DELETE")), status === 200);
    assert.equal(Boolean(route.wrote("INSERT INTO public.activity_logs")), status === 200);
  }
  // ยังมีโปรเจกต์ย่อยอ้างถึง ต้องบอกเหตุผล ไม่ใช่ให้ลองซ้ำ
  assert.equal((await clientsRoute("admin", saved, 0, true).send("DELETE", { id: project, name: "แอป" })).status, 409);
});

test("สรุปโปรเจกต์นับงานย่อยแทนงานหลัก และเรียงที่ต้องสนใจก่อน", () => {
  const task = (id: string, extra: Row = {}): Row => ({ id, client_id: "a", parent_id: null, status: "pending", assigned_to: null, due_date: null, ...extra });
  const work = summary.projectSummaries([task("p"), task("s1", { parent_id: "p", status: "done", assigned_to: "x", due_date: "2026-11-30" }), task("s2", { parent_id: "p", status: "review", assigned_to: "y", due_date: "2026-12-01" }), task("b1", { client_id: "b", due_date: "2026-12-27" }), task("free", { client_id: null })], "2026-12-27");
  const { next, ...a } = work.get("a");
  assert.deepEqual(a, { total: 2, done: 1, open: 1, late: 1, review: 1, percent: 50, nextDue: "2026-12-01", people: ["y"], stages: [0, 0, 1, 1] });
  assert.deepEqual(next.map((row: Row) => row.id), ["s2"]);
  assert.equal(work.get("b").late, 0);
  assert.deepEqual([{ id: "c", name: "ค" }, { id: "b", name: "ข" }, { id: "a", name: "ก" }].sort(summary.byAttention(work)).map((row) => row.id), ["a", "b", "c"]);
});

test("ชื่อลูกค้าซ่อนเฉพาะเมื่อไม่บอกอะไรเพิ่มจากชื่อโปรเจกต์", () => {
  const shown = (name: string, company: string | null) => summary.clientName({ name, company });
  assert.equal(shown("ร้านกาแฟ", "บริษัท ร้านกาแฟ จำกัด"), null);
  assert.equal(shown("SCG Web", "SCG Co., Ltd."), null);
  assert.equal(shown("SCG", "SCG Packaging"), "SCG Packaging");
  assert.equal(shown("เว็บใหม่", "บริษัท จำกัด"), "บริษัท จำกัด");
  assert.equal(shown("เว็บใหม่", null), null);
});

test("โค้ด: รอตรวจเรียงที่รอนานก่อน ฉบับร่างท้ายสุด และการแก้แบ่งวันตามเวลาไทย", () => {
  const code = loadSource("src/lib/code-activity.ts", { "@/lib/thai-date": pure["@/lib/thai-date"] });
  const pull = (number: number, at: string, draft = false): Row => ({ number, at, draft });
  const activity = [
    { project: { fullName: "a/one" }, commits: [{ sha: "1", at: "2026-12-27T18:30:00Z" }, { sha: "2", at: "2026-12-27T16:00:00Z" }], pulls: [pull(1, "2026-12-27T01:00:00Z"), pull(2, "2026-12-20T00:00:00Z", true)] },
    { project: { fullName: "a/two" }, commits: [{ sha: "3", at: "2026-12-27T17:30:00Z" }, { sha: "4", at: null }], pulls: [pull(3, "2026-12-25T00:00:00Z")] },
    { project: { fullName: "a/none" }, commits: [], pulls: [] },
  ];
  assert.deepEqual(code.openPulls(activity).map((row: Row) => row.number), [3, 1, 2]);
  assert.deepEqual(code.commitDays(activity, 2).map((group: { day: string | null }) => group.day), ["2026-12-28"], "จำกัดจำนวนโดยเก็บรายการใหม่สุด");
  assert.deepEqual(code.commitDays(activity).map((group: { day: string | null; commits: Row[] }) => [group.day, group.commits.map((row) => row.sha)]), [["2026-12-28", ["1", "3"]], ["2026-12-27", ["2"]], [null, ["4"]]]);
  assert.deepEqual(activity.map((item) => code.lastMove(item)), ["2026-12-27T18:30:00Z", "2026-12-27T17:30:00Z", null]);
});

test("ไฟล์จัดเป็นโฟลเดอร์ โฟลเดอร์อยู่ก่อนไฟล์", () => {
  type Node = { name: string; path: string; children: Node[] | null };
  const shape = (nodes: Node[]): unknown[] => nodes.map((node) => (node.children ? [node.name, shape(node.children)] : node.path));
  assert.deepEqual(shape(tree.buildTree(["z.ts", "src/b/c.ts", "src/a.ts", "README.md"])), [["src", [["b", ["src/b/c.ts"]], "src/a.ts"]], "README.md", "z.ts"]);
  assert.deepEqual([30, 90, 3 * 3600, 50 * 3600].map((seconds) => tree.timeAgo("2026-12-27T00:00:00Z", Date.parse("2026-12-27T00:00:00Z") + seconds * 1000)), ["เมื่อครู่", "1 นาทีที่แล้ว", "3 ชั่วโมงที่แล้ว", "2 วันที่แล้ว"]);
});

function github(answer: (path: string) => { status?: number; body: unknown }, repos: string[]) {
  const asked: string[] = [];
  const fetch = async (url: string) => {
    const path = url.replace("https://api.github.com", "");
    asked.push(path);
    const { status = 200, body } = answer(path);
    return Response.json(body, { status });
  };
  const loaded = loadSource("src/lib/github.ts", {
    ...pure,
    "@/lib/neon/server": { queryNeon: async () => ({ rows: repos.map((name) => ({ id: name, name, repo_url: `https://github.com/acme/${name}`, status: "active" })) }) },
  }, { fetch, console: { error: () => {} } });
  return { loaded, asked };
}
const commit = (date: string) => ({ sha: date, html_url: "https://github.com/x", commit: { message: "แก้\nรายละเอียด", author: { name: "ฟ้า", date } }, author: null });

test("ความเคลื่อนไหวเรียงล่าสุดก่อน repository ที่ล้มไม่ลากตัวอื่น และจำผลไว้", async () => {
  const { loaded, asked } = github((path) => path.includes("/bad/") ? { status: 401, body: {} } : { body: path.includes("/pulls") ? [] : [commit(path.includes("/old/") ? "2026-01-01T00:00:00Z" : "2026-12-01T00:00:00Z")] }, ["old", "bad", "new"]);
  const { activity } = await loaded.getRepositoriesActivity();
  assert.deepEqual(activity.map((item: Row) => [(item.project as Row).clientName, (item.commits as Row[])[0]?.title ?? null, Boolean(item.error)]), [["new", "แก้", false], ["old", "แก้", false], ["bad", null, true]]);
  const before = asked.length;
  await loaded.getRepositoriesActivity();
  assert.deepEqual(asked.slice(before).map((path) => path.split("/")[3]), ["bad", "bad"]);
  const again = asked.length;
  await loaded.getRepositoriesActivity(true);
  assert.equal(asked.length - again, 6);
});

test("GitHub ปฏิเสธสิทธิ์ต้องไม่กลายเป็นผู้ใช้หลุดจากระบบ และ repository ที่ไม่ได้เชื่อมเปิดไม่ได้", async () => {
  for (const [status, expected] of [[401, 502], [403, 502], [404, 404], [429, 503], [500, 502]]) {
    const { loaded } = github(() => ({ status, body: { message: "internal detail" } }), ["one"]);
    await assert.rejects(loaded.getRepositoryWorkspace("acme/one"), (error: Row) => error.status === expected && !String(error.message).includes("internal"));
  }
  const { loaded, asked } = github(() => ({ body: {} }), ["one"]);
  await assert.rejects(loaded.getRepositoryWorkspace("acme/two"), (error: Row) => error.status === 404);
  assert.equal(asked.length, 0);
});
