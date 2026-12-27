import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadSource, pureModules } from "./helpers-load-source.ts";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../../", import.meta.url));
const me = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const next = { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) }, after: () => {} };
const pure = pureModules();
const { hasPermission } = pure["@/lib/permissions"] as { hasPermission: (role: string, permission: string) => boolean };

type Call = { sql: string; params: unknown[] };
/** โหลด route จริง โดยจำลองเฉพาะตัวตนและ DB */
function route(path: string, role: string, answer: (call: Call) => unknown[] = () => []) {
  const calls: Call[] = [];
  const queryNeon = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    const rows = answer({ sql, params });
    return { rows, rowCount: rows.length };
  };
  const context = { userId: me, profile: { id: me, role, display_name: "Test" } };
  const getNeonAuthContext = async (options: { allowGuest?: boolean } = {}) =>
    role === "guest" && !options.allowGuest ? { ok: false, status: 403, error: "guest" } : { ok: true, context };
  const loaded = loadSource(`src/app/api/${path}/route.ts`, {
    ...pure,
    "next/server": next,
    "@/lib/neon/auth": {
      getNeonAuthContext,
      requireNeonEditor: getNeonAuthContext,
      requireNeonPermission: async (permission: string) => {
        const auth = await getNeonAuthContext();
        return auth.ok && !hasPermission(role, permission) ? { ok: false, status: 403, error: "denied" } : auth;
      },
    },
    "@/lib/neon/server": { queryNeon, withNeonTransaction: async (run: (client: unknown) => unknown) => run({ query: queryNeon }) },
    "@/lib/team-tags": { validateTeamTags: () => ({}) },
    "@/lib/types": { TEAM_ROLES: ["admin", "guest"] },
    "@/lib/notification-chat": {},
    "@/lib/push-server": loadSource("src/lib/push-server.ts", { "web-push": {} }),
  });
  return { loaded, calls };
}
const request = (body?: unknown, query = "", method = "POST") =>
  new Request(`http://localhost/api${query}`, body === undefined ? undefined : { method, body: JSON.stringify(body) });

function routeFiles(dir = join(root, "src/app/api")): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? routeFiles(join(dir, entry.name)) : entry.name === "route.ts" ? [join(dir, entry.name)] : []);
}

test("ทุก API ต้องผ่านด่านสิทธิ์กลาง ยกเว้นรายการที่เปิดไว้โดยตั้งใจ", () => {
  // พอร์ทัลใช้รหัสลิงก์ · MCP ใช้ token ของตัวเอง
  const open = ["api/portal/", "api/mcp/"];
  const missing = routeFiles()
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => !open.some((prefix) => file.includes(prefix)))
    .filter((file) => !/getNeonAuthContext\(|requireNeon(Permission|Editor)\(/.test(readFileSync(file, "utf8")));
  assert.deepEqual(missing, []);
});

test("ทุก method ที่เปิดรับมีด่านสิทธิ์ของตัวเอง", () => {
  const missing: string[] = [];
  for (const file of routeFiles()) {
    const name = file.replaceAll("\\", "/").split("src/app/")[1];
    if (/^api\/(portal|mcp)\//.test(name)) continue;
    const parts = readFileSync(file, "utf8").split(/export async function (?=GET|POST|PATCH|PUT|DELETE)/).slice(1);
    for (const part of parts) if (!/getNeonAuthContext\(|requireNeon(Permission|Editor)\(|await authenticate\(\)/.test(part)) missing.push(`${name} ${part.match(/^\w+/)}`);
  }
  assert.deepEqual(missing, []);
});

test("ทุกคำสั่งเขียนปฏิเสธบทบาทที่ไม่มีสิทธิ์ก่อนแตะ DB", async () => {
  const cases: [string, string, string[]][] = [
    ["neon/tasks", "sale", ["POST", "PATCH", "DELETE"]],
    ["neon/clients", "accounting", ["POST", "PATCH", "DELETE"]],
    ["neon/invoices", "backend", ["POST", "PATCH", "DELETE"]],
    ["neon/invoices/payments", "backend", ["POST"]],
    ["neon/templates", "sale", ["POST", "PATCH", "DELETE"]],
  ];
  for (const [path, role, methods] of cases) for (const method of methods) {
    const { loaded, calls } = route(path, role);
    if (!loaded[method]) continue;
    const response = await loaded[method](request({ id: other }, "", method));
    assert.equal(response.status, 403, `${path} ${method} ${role}`);
    assert.equal(calls.length, 0, `${path} ${method}`);
  }
});

test("รหัสพอร์ทัลไม่หลุดผ่านงาน และใบแจ้งหนี้ไม่หลุดผ่านหน้าโปรเจกต์กับวันนี้", async () => {
  const { clientJson } = pure["@/lib/neon/columns"] as { clientJson: (alias: string) => string };
  assert.match(clientJson("c"), /- 'portal_token'/);
  for (const [role, visible] of [["backend", false], ["pm", true]] as const) {
    const project = route("neon/clients/[id]", role, ({ sql }) => sql.includes("FROM public.clients") ? [{ id: other, portal_token: "token" }] : []);
    const body = await (await project.loaded.GET(request(), { params: Promise.resolve({ id: other }) })).json();
    assert.equal(JSON.stringify(body).includes("token\":\"token"), visible, role);
    assert.equal(project.calls.some((call) => call.sql.includes("public.invoices")), visible, role);
    const today = route("neon/today", role, () => [{ deals: [], prospects: [], invoices: [], notifications: [], channels: [] }]);
    assert.equal((await today.loaded.GET(request())).status, 200, role);
    assert.deepEqual(today.calls[0].params.slice(0, 3), [me, visible, visible], role);
    assert.match(today.calls[0].sql, /FROM public\.invoices[\s\S]{0,60}\$3/);
  }
});

test("ประวัติกิจกรรมซ่อนรายการเงินจากคนที่ไม่เห็นหน้าการเงิน", async () => {
  for (const [role, hidden] of [["backend", ["payout", "fund_contribution", "accounting_transaction", "invoice"]], ["sale", ["payout", "fund_contribution", "accounting_transaction"]], ["accounting", []], ["admin", []]] as const) {
    const { loaded, calls } = route("neon/activity", role);
    await loaded.GET(request());
    assert.deepEqual(calls[0].params[1], hidden, role);
    assert.match(calls[0].sql, /entity_type <> ALL\(\$2/);
  }
});

test("แจ้งเตือนเก่าที่ชี้ออกนอกเว็บถูกตัดลิงก์ และผู้ถูกลดเป็น guest ปิดแจ้งเตือนได้", async () => {
  const { loaded } = route("neon/notifications", "backend", ({ sql }) => sql.includes("n.*") ? [{ id: other, link: "https://evil.test" }, { id: me, link: "/tasks" }] : []);
  const { notifications } = await (await loaded.GET(request())).json();
  assert.deepEqual(notifications.map((item: { link: string | null }) => item.link), [null, "/tasks"]);
  assert.equal((await route("push/subscribe", "guest").loaded.DELETE()).status, 200);
  assert.equal((await route("push/subscribe", "guest").loaded.POST(request({}))).status, 403);
  const bad = await route("push/subscribe", "backend").loaded.POST(request({ endpoint: "https://127.0.0.1/x", keys: { p256dh: "a", auth: "b" } }));
  assert.equal(bad.status, 400);
});

test("ส่งแจ้งเตือนตัดลิงก์ภายนอกและไม่ส่งให้ guest", async () => {
  const calls: Call[] = [];
  const { deliverNotifications } = loadSource("src/lib/notification-server.ts", {
    ...pure,
    "@/lib/push-server": { sendPushToUser: async () => ({ sent: 0 }) },
    "@/lib/neon/server": { queryNeon: async (sql: string, params: unknown[]) => {
      calls.push({ sql, params });
      return { rows: sql.includes("public.profiles") ? [{ id: me }] : [] };
    } },
  });
  await deliverNotifications([{ userId: me, title: "x", body: "y", link: "https://evil.test" }]);
  assert.match(calls[0].sql, /role <> 'guest'/);
  assert.equal(calls.find((call) => call.sql.includes("INSERT"))?.params[3], null);
});

test("คนที่ไม่ใช่แอดมินแก้โปรเจกต์โดยไม่เขียนช่อง repo ทับ", async () => {
  const { loaded, calls } = route("neon/clients", "pm", () => [{ id: other, repo_url: null }]);
  await loaded.PATCH(request({ id: other, name: "ใหม่" }, "", "PATCH"));
  const update = calls.find((call) => call.sql.startsWith("UPDATE"))!;
  assert.doesNotMatch(update.sql, /repo_url/);
  assert.equal(update.params[0], other);
  assert.match(update.sql, /id = \$1\b/);
});

test("เตือนงานค้างได้แม้ DB คืนเวลาเป็น Date และลิงก์เปิดงานนั้น", () => {
  const { buildTaskDeadlineNotifications } = loadSource("src/lib/task-deadline-reminders.ts", { ...pure, "@/lib/task-schedule": { formatTaskDate: (value: string) => value } });
  const items = buildTaskDeadlineNotifications([{ id: other, title: "งาน", due_date: "2026-12-30", assigned_to: me, created_by: null, status: "in_progress", updated_at: new Date("2026-12-01T00:00:00Z") }], new Date("2026-12-27T05:00:00Z"));
  assert.deepEqual(items.map((item: { sourceType: string }) => item.sourceType), ["task_deadline_3d", "task_stalled"]);
  assert.equal(items[0].link, `/tasks?open=${other}`);
});

test("ไม่มี API ใดส่งโปรไฟล์ทั้งแถวออกไป", () => {
  for (const file of [...routeFiles(), join(root, "src/lib/neon/auth.ts"), join(root, "src/lib/mcp-auth.ts")]) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /SELECT \* FROM public\.profiles/, file);
    assert.doesNotMatch(source, /ELSE to_jsonb\((?!c\) END AS category)/, file);
  }
});

test("guest ถูกปฏิเสธก่อนแตะ DB และเห็นได้เฉพาะโปรไฟล์ตัวเอง", async () => {
  for (const path of ["neon/tasks", "neon/clients", "neon/invoices", "neon/profiles", "neon/chat", "neon/sales", "neon/today"]) {
    const { loaded, calls } = route(path, "guest");
    assert.equal((await loaded.GET(request())).status, 403, path);
    assert.equal(calls.length, 0, path);
  }
  const { loaded, calls } = route("neon/profiles", "guest", () => [{ id: me }]);
  assert.equal((await loaded.GET(request(undefined, "?me=1"))).status, 200);
  assert.deepEqual(calls[0].params, [me]);
});

test("เลขบัญชีและรหัสพอร์ทัลส่งให้เฉพาะคนที่มีสิทธิ์", async () => {
  for (const [role, bank] of [["backend", false], ["pm", false], ["accounting", true], ["admin", true]] as const) {
    const { loaded, calls } = route("neon/profiles", role);
    await loaded.GET(request());
    assert.equal(calls[0].sql.includes("bank_account_number"), bank, role);
  }
  for (const [role, visible] of [["backend", false], ["accounting", false], ["sale", true], ["pm", true]] as const) {
    const { loaded } = route("neon/clients", role, () => [{ id: other, name: "ลูกค้า", portal_token: "token" }]);
    const { clients } = await (await loaded.GET(request())).json();
    assert.equal("portal_token" in clients[0], visible, role);
  }
});

test("ใบแจ้งหนี้ใช้ได้เฉพาะแอดมิน บัญชี PM เซลส์", async () => {
  for (const [role, status] of [["admin", 200], ["accounting", 200], ["pm", 200], ["sale", 200], ["backend", 403], ["frontend", 403], ["design", 403]] as const) {
    const { loaded } = route("neon/invoices", role, ({ sql }) => (sql.includes("sum(amount)") ? [{ paid: 0 }] : sql.includes("document_meta->>") ? [] : [{ id: other, title: "ใบ" }]));
    assert.equal((await loaded.GET(request())).status, status, role);
    assert.equal((await loaded.DELETE(request({ id: other }, "", "DELETE"))).status, status, role);
    const payments = route("neon/invoices/payments", role, ({ sql }) => (sql.includes("sum(amount)") ? [{ paid: 0 }] : sql.startsWith("SELECT * FROM public.invoice_payments") ? [] : [{ id: other, title: "ใบ", total: 10, vat: 0, status: "sent" }]));
    const paid = await payments.loaded.POST(request({ invoice_id: other, amount: 10, paid_at: "2026-01-05" }));
    assert.equal(paid.status, status === 200 ? 201 : 403, role);
  }
});

test("เฉพาะแอดมินเชื่อมหรือเปลี่ยน repository ได้", async () => {
  const data = { name: "โปรเจกต์", repo_url: "https://github.com/acme/new" };
  for (const [role, create, change] of [["pm", 403, 403], ["admin", 201, 200]] as const) {
    const { loaded } = route("neon/clients", role, () => [{ id: other, repo_url: "https://github.com/acme/old" }]);
    assert.equal((await loaded.POST(request(data))).status, create, role);
    assert.equal((await loaded.PATCH(request({ ...data, id: other }, "", "PATCH"))).status, change, role);
  }
  const { loaded } = route("neon/clients", "pm", () => [{ id: other, repo_url: "https://github.com/acme/old" }]);
  const same = await loaded.PATCH(request({ id: other, name: "ใหม่", repo_url: "https://github.com/acme/old" }, "", "PATCH"));
  assert.equal(same.status, 200);
});

test("แก้หรือลบห้องแชทต้องเป็นผู้สร้างหรือแอดมินที่เข้าห้องได้", async () => {
  for (const [role, isAdmin] of [["backend", false], ["admin", true]] as const) {
    const { loaded, calls } = route("neon/chat", role);
    const edit = await loaded.PATCH(request({ target: "channel", id: other, data: { name: "ใหม่" } }, "", "PATCH"));
    const remove = await loaded.DELETE(request({ target: "channel", id: other }, "", "DELETE"));
    assert.equal(edit.status, 403);
    assert.equal(remove.status, 403);
    for (const call of calls) {
      assert.match(call.sql, /channel_members/);
      assert.match(call.sql, /c\.created_by = \$1\)/);
      assert.equal(call.params.at(-1), isAdmin);
      assert.equal(call.params[0], me);
    }
  }
});

test("แชทคืนข้อความล่าสุดเรียงเก่าไปใหม่ พร้อมบอกว่ายังมีก่อนหน้า", async () => {
  const newestFirst = [5, 4, 3].map((n) => ({ id: `m${n}` }));
  const { loaded, calls } = route("neon/chat", "backend", () => newestFirst);
  const body = await (await loaded.GET(request(undefined, `?mode=messages&channelId=${other}&limit=2&before=${me}`))).json();
  assert.deepEqual(body, { messages: [{ id: "m4" }, { id: "m5" }], hasMore: true });
  assert.match(calls[0].sql, /m\.created_at DESC/);
  assert.deepEqual(calls[0].params, [me, other, null, me, 3]);
});

test("ข้อความตอบกลับต้องอยู่ในห้องเดียวกัน", async () => {
  const { loaded, calls } = route("neon/chat", "backend", ({ sql }) => sql.includes("SELECT TRUE") ? [{ ok: true }] : []);
  const response = await loaded.POST(request({ action: "message", data: { channel_id: other, content: "x", reply_to_id: me } }));
  assert.equal(response.status, 400);
  assert.equal(calls.some((call) => call.sql.includes("INSERT")), false);
});

test("รับเฉพาะลิงก์ภายในและบริการ push จริง", () => {
  const { internalLink } = pure["@/lib/internal-link"] as { internalLink: (value: unknown) => string | null };
  assert.equal(internalLink("/tasks?open=1"), "/tasks?open=1");
  for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "", null, 5]) assert.equal(internalLink(bad), null);
  const { isPushServiceEndpoint } = loadSource("src/lib/push-server.ts", { "web-push": {} });
  for (const good of ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/x", "https://web.push.apple.com/x"]) assert.equal(isPushServiceEndpoint(good), true);
  for (const bad of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com:8443/x", null]) assert.equal(isPushServiceEndpoint(bad), false);
});

test("คอลัมน์วันที่คืนเป็น YYYY-MM-DD ไม่คลาดตามเขตเวลา", () => {
  const pg = require("pg") as typeof import("pg");
  loadSource("src/lib/neon/server.ts", { "@vercel/functions": { attachDatabasePool: () => {} } });
  assert.equal(pg.types.getTypeParser(1082)("2026-12-13"), "2026-12-13");
});

/** จำลอง Supabase แล้วรันการยืนยันตัวตนจริง */
function authContext(tokenUser: string, verified: string | null, role = "admin", accountType = "HUMAN") {
  const loads: string[] = [];
  const token = `x.${Buffer.from(JSON.stringify({ sub: tokenUser })).toString("base64url")}.x`;
  const loaded = loadSource("src/lib/neon/auth.ts", {
    ...pure,
    "@/lib/supabase/server": { createClient: async () => ({ auth: {
      getSession: async () => ({ data: { session: { access_token: token } } }),
      getUser: async () => ({ data: { user: verified ? { id: verified } : null } }),
    } }) },
    "@/lib/neon/server": { queryNeon: async (_sql: string, [id]: string[]) => { loads.push(id); return { rows: [{ id, role, account_type: accountType }] }; } },
  });
  return { loaded, loads };
}

test("ตัวตนยึดจากที่ยืนยันแล้วเท่านั้น แม้ token บอกเป็นคนอื่น", async () => {
  const same = authContext(me, me);
  assert.equal((await same.loaded.getNeonAuthContext()).context.profile.id, me);
  assert.deepEqual(same.loads, [me]);
  const forged = authContext(other, me);
  const result = await forged.loaded.getNeonAuthContext();
  assert.equal(result.context.userId, me);
  assert.equal(result.context.profile.id, me);
  assert.equal((await authContext(me, null).loaded.getNeonAuthContext()).status, 401);
});

test("guest และ bot ถูกปฏิเสธที่ด่านกลาง", async () => {
  assert.equal((await authContext(me, me, "guest").loaded.getNeonAuthContext()).status, 403);
  assert.equal((await authContext(me, me, "guest").loaded.requireNeonEditor()).status, 403);
  assert.equal((await authContext(me, me, "guest").loaded.getNeonAuthContext({ allowGuest: true })).ok, true);
  assert.equal((await authContext(me, me, "admin", "BOT").loaded.getNeonAuthContext({ allowGuest: true })).status, 403);
  assert.equal((await authContext(me, me, "sale").loaded.requireNeonPermission("manage_tasks")).status, 403);
});
