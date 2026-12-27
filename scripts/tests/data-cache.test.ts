import assert from "node:assert/strict";
import test from "node:test";
import { loadSource } from "./helpers-load-source.ts";

const { affectedPrefixes, isAffected } = loadSource("src/lib/data/affected.ts", {});
const refreshes = (write: string, key: string, body?: string) => isAffected(key, affectedPrefixes(write, body));

test("แก้ข้อมูลแล้วทุกหน้าที่แสดงข้อมูลนั้นโหลดใหม่", () => {
  assert.equal(refreshes("/api/neon/tasks", "/api/neon/today"), true);
  assert.equal(refreshes("/api/neon/checklist", "/api/neon/tasks"), true);
  assert.equal(refreshes("/api/neon/clients", "/api/github/workspace?repo=a/b"), true);
  assert.equal(refreshes("/api/neon/tasks", "/api/neon/clients/abc"), true);
  // การรับเงินอยู่ใต้ /invoices/payments ต้องได้ผลเหมือนแก้ใบแจ้งหนี้
  assert.equal(refreshes("/api/neon/invoices/payments", "/api/neon/accounting"), true);
  assert.equal(refreshes("/api/neon/invoices/payments", "/api/neon/today"), true);
  assert.equal(refreshes("/api/assistant?id=1", "/api/assistant"), true);
});

test("งานเบื้องหลังและข้อมูลที่ไม่เกี่ยวไม่ทำให้โหลดซ้ำ", () => {
  assert.deepEqual(affectedPrefixes("/api/neon/profiles", JSON.stringify({ data: { last_seen_at: "x" } })), []);
  assert.deepEqual(affectedPrefixes("/api/neon/chat"), []);
  assert.equal(refreshes("/api/neon/tasks", "/api/neon/task-attachments"), false);
  assert.equal(isAffected(null, ["/api/neon/tasks"]), false);
});

function client(responses: Response[]) {
  const events: string[] = [];
  const loaded = loadSource("src/lib/neon/client.ts", {}, { fetch: async () => responses.shift() });
  loaded.setNeonHooks({ onWrite: (input: string) => events.push(`write ${input}`), onSignedOut: () => events.push("signed-out") });
  return { loaded, events };
}

test("แจ้งแคชเฉพาะเมื่อเขียนสำเร็จ และพาออกเมื่อหมดสิทธิ์เข้าใช้", async () => {
  const { loaded, events } = client([
    Response.json({ ok: true }), Response.json({ error: "ไม่ผ่าน" }, { status: 400 }), Response.json({}), Response.json({ error: "x" }, { status: 401 }),
  ]);
  await loaded.neonRequest("/api/neon/tasks", { method: "POST" });
  await assert.rejects(loaded.neonRequest("/api/neon/tasks", { method: "POST" }), { message: "ไม่ผ่าน", status: 400 });
  await loaded.neonRequest("/api/neon/tasks");
  assert.deepEqual(events, ["write /api/neon/tasks"]);
  await assert.rejects(loaded.neonRequest("/api/neon/tasks"), { status: 401 });
  assert.deepEqual(events, ["write /api/neon/tasks", "signed-out"]);
});

test("อ่านที่เริ่มก่อนบันทึกได้ข้อมูลเก่า หลังบันทึกต้องอ่านใหม่", async () => {
  const waiting: (() => void)[] = [];
  let reads = 0;
  const { neonRequest } = loadSource("src/lib/neon/client.ts", {}, {
    fetch: async (_: string, init?: RequestInit) => {
      if (init?.method === "PATCH") return Response.json({ ok: true });
      reads += 1;
      const mine = reads;
      if (mine === 1) await new Promise<void>((done) => waiting.push(done));
      return Response.json({ mine });
    },
  });
  const old = neonRequest("/api/a");
  await neonRequest("/api/a", { method: "PATCH" });
  assert.deepEqual(await neonRequest("/api/a"), { mine: 2 });
  waiting[0]();
  await old;
});

test("คำขออ่านเดียวกันที่ยังไม่เสร็จยิงครั้งเดียว", async () => {
  let calls = 0;
  const { neonRequest } = loadSource("src/lib/neon/client.ts", {}, { fetch: async () => { calls += 1; return Response.json({ calls }); } });
  await Promise.all([neonRequest("/api/a"), neonRequest("/api/a")]);
  assert.equal(calls, 1);
});
