import assert from "node:assert/strict";
import test from "node:test";
import { loadSource, pureModules } from "./helpers-load-source.ts";
import { createOutbox, type NewMessage } from "../../src/lib/chat/outbox.ts";
import { draftKey, keepDraft, readDraft } from "../../src/lib/chat/drafts.ts";
import { isFollowUp, joinPages, splitText, taskFromMessage, toggleReaction, unreadIds } from "../../src/lib/chat/messages.ts";
import type { Message, Profile } from "../../src/lib/types.ts";

type Row = Record<string, unknown>;
type Call = { sql: string; params: unknown[] };
const me = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const room = "33333333-3333-4333-8333-333333333333";
const message = "44444444-4444-4444-8444-444444444444";
const pure = pureModules();
const rooms = loadSource("src/lib/chat/rooms.ts", { "@/lib/chat-workspace": loadSource("src/lib/chat-workspace.ts", {}) });
const json = { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) }, after: () => {} };
const makeMessage = (id: string, at: string, extra: Partial<Message> = {}) => ({ id, created_at: at, sender_id: other, content: id, ...extra }) as Message;

function api(path: string, answer: (call: Call) => unknown[], extra: Record<string, unknown> = {}, role = "backend") {
  const calls: Call[] = [];
  const query = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    const rows = answer({ sql, params });
    return { rows, rowCount: rows.length };
  };
  const auth = async () => ({ ok: true, context: { userId: me, profile: { id: me, role, display_name: "ฉัน" } } });
  const loaded = loadSource(`src/app/api/${path}/route.ts`, {
    ...pure,
    "next/server": json,
    "@/lib/neon/auth": { getNeonAuthContext: auth, requireNeonEditor: auth },
    "@/lib/neon/server": { queryNeon: query, withNeonTransaction: async (run: (db: unknown) => unknown) => run({ query }) },
    ...extra,
  });
  const send = async (method: string, body: Row) => {
    const response: Response = await loaded[method](new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
    return { status: response.status, body: await response.json() };
  };
  return { send, calls };
}

test("ข้อความต้องมีเนื้อหา และลิงก์ไฟล์รับเฉพาะ http(s)", () => {
  const { parseMessage } = pure["@/lib/chat/payload"] as { parseMessage: (data: Row) => Row };
  assert.equal(parseMessage({ channel_id: room, content: "  สวัสดี " }).content, "สวัสดี");
  assert.equal(parseMessage({ channel_id: room, file_url: "https://a.co/x.png", file_name: "x.png" }).file_name, "x.png");
  for (const bad of [
    { content: "ไม่มีห้อง" }, { channel_id: room, content: "   " }, { channel_id: room, content: "ก".repeat(10_001) },
    { channel_id: room, file_url: "javascript:alert(1)" }, { channel_id: room, file_url: "data:text/html,x" },
    { channel_id: room, content: "x", reply_to_id: "1" }, { channel_id: room, content: "x", id: "1" }, { channel_id: room, content: 5 },
  ]) assert.throws(() => parseMessage(bad), () => true, JSON.stringify(bad).slice(0, 80));
});

test("ส่งซ้ำด้วยรหัสเดิมได้ข้อความเดิม ไม่แจ้งเตือนซ้ำ และหยิบข้อความของคนอื่นไม่ได้", async () => {
  for (const [inserted, mine, status, notified] of [[true, true, 201, 1], [false, true, 200, 0], [false, false, 409, 0]] as const) {
    let notices = 0;
    const { send, calls } = api("neon/chat", ({ sql }) => {
      if (sql.includes("SELECT TRUE")) return [{ ok: true }];
      if (sql.includes("INSERT INTO public.messages")) return inserted ? [{ id: message }] : [];
      return mine ? [{ id: message }] : [];
    }, { "@/lib/notification-chat": { insertChatMessageNotifications: () => { notices += 1; } } });
    const result = await send("POST", { action: "message", data: { id: message, channel_id: room, content: "x" } });
    assert.equal(result.status, status);
    assert.equal(notices, notified);
    const saved = calls.at(-1)!;
    assert.match(saved.sql, /m\.sender_id = \$1/);
    assert.deepEqual(saved.params, [me, message, room]);
  }
});

test("อ่านถึงข้อความที่เห็นจริง ไม่ใช่เวลาปัจจุบัน และจำกัดในห้องที่เข้าได้", async () => {
  const { send, calls } = api("neon/chat", () => [], { "@/lib/notification-chat": {} });
  assert.equal((await send("POST", { action: "read", data: { channel_id: room } })).status, 400);
  assert.equal((await send("POST", { action: "read", data: { channel_id: room, last_id: message, ids: [message, "x"] } })).status, 200);
  const [upTo, seen, notices] = calls;
  assert.match(upTo.sql, /m\.created_at FROM/);
  assert.match(upTo.sql, /GREATEST/);
  assert.doesNotMatch(upTo.sql, /NOW\(\)/);
  assert.deepEqual(seen.params, [me, [message], room]);
  for (const call of [upTo, seen]) assert.match(call.sql, /channel_members/);
  assert.match(notices.sql, /n\.user_id=\$1/);
});

test("แก้ ลบ ปักหมุด: เวลาและสิทธิ์มาจาก server", async () => {
  const change = async (role: string, data: Row) => {
    const { send, calls } = api("neon/chat", () => [{ id: message }], { "@/lib/notification-chat": {} }, role);
    return { ...(await send("PATCH", { target: "message", id: message, data })), call: calls[0] };
  };
  const edited = await change("admin", { content: "ใหม่", edited_at: "2000-01-01" });
  assert.match(edited.call.sql, /sender_id = \$1 AND deleted_at IS NULL/);
  assert.deepEqual(edited.call.params, [me, message, "ใหม่"]);
  for (const [role, admin] of [["backend", false], ["admin", true]] as const) {
    for (const data of [{ deleted: true }, { pinned: true }]) {
      const { call } = await change(role, data);
      assert.match(call.sql, /sender_id = \$1 OR \$3::boolean/);
      assert.match(call.sql, /channel_members/);
      assert.equal(call.params[2], admin);
    }
  }
  assert.equal((await change("backend", { content: " " })).status, 400);
  assert.equal((await change("backend", { deleted_at: "2000-01-01" })).status, 400);
  assert.equal((await change("sale", { linked_task_id: other })).status, 403);
  const linked = await change("backend", { linked_task_id: other });
  assert.match(linked.call.sql, /linked_task_id IS NULL/);
});

test("ห้องที่มีข้อความใหม่อยู่บน แล้วเรียงตามที่คุยล่าสุด แยกห้องกับคน", () => {
  const channel = (id: string, at: string | null, extra: Row = {}) => ({ id, name: id, created_at: "2026-01-01", last_message: at && { created_at: at }, ...extra });
  const list = [channel("เงียบ", null), channel("general", "2026-03-01"), channel("ใหม่", "2026-02-01"), channel("dm", "2026-02-02", { kind: "dm", dm_key: `${me}:${other}` })];
  assert.deepEqual(rooms.sortRooms(list, { ใหม่: 2, dm: 1 }).map((row: Row) => row.id), ["ใหม่", "general", "เงียบ"]);
  const people = rooms.listPeople([{ id: me, display_name: "ฉัน" }, { id: "a", display_name: "ก" }, { id: "g", display_name: "แขก", role: "guest" }, { id: other, display_name: "ฮ" }], list, { dm: 1 }, me);
  assert.deepEqual(people.map((person: { profile: Profile; unread: number }) => [person.profile.id, person.unread]), [[other, 1], ["a", 0]]);
  assert.equal(rooms.defaultRoom(list, "ใหม่").id, "ใหม่");
  assert.equal(rooms.defaultRoom(list, "ถูกลบไปแล้ว").id, "general");
  assert.equal(rooms.findRoom("ไม่มี", list), null);
});

test("ต่อข้อความเก่ากับล่าสุดไม่ซ้ำ และไม่ปล่อยให้มีช่องหายเงียบๆ", () => {
  const list = (...ids: string[]) => ids.map((id) => makeMessage(id, "2026-01-01"));
  const ids = (page: { items: Message[] }) => page.items.map((row) => row.id).join("");
  const older = { items: list("a", "b", "c"), hasMore: true };
  assert.equal(ids(joinPages(older, list("c", "d"), true)), "abcd");
  assert.equal(joinPages(older, list("c", "d"), false).hasMore, true);
  assert.deepEqual([ids(joinPages(older, list("x", "y"), true)), joinPages(older, list("x"), true).hasMore], ["xy", true]);
  assert.equal(ids(joinPages(undefined, list("c"), false)), "c");
});

test("แยกลิงก์กับชื่อคน และทำงานจากข้อความ", () => {
  const kinds = (text: string) => splitText(text).filter((part) => part.kind !== "text").map((part) => [part.kind, part.text]);
  assert.deepEqual(kinds("ดูhttps://a.co/x?y=1 แล้วบอก @nan, ที่ /tasks?open=1 ไม่ใช่ /tmp หรือ a@b.co"), [["link", "https://a.co/x?y=1"], ["mention", "@nan"], ["page", "/tasks?open=1"]]);
  assert.equal(splitText("ก\n  ข @nan!").map((part) => part.text).join(""), "ก\n  ข @nan!");
  const task = taskFromMessage(makeMessage("1", "2026-01-01", { content: `แก้หน้าแรก\nปุ่มเบี้ยว`, sender: { display_name: "นัน" } as Profile }), "#งาน", "/chat?x");
  assert.equal(task.title, "แก้หน้าแรก");
  assert.match(task.description, /ปุ่มเบี้ยว[\s\S]*จากแชท #งาน โดย นัน: \/chat\?x/);
  assert.equal(taskFromMessage(makeMessage("1", "2026-01-01", { content: "ก".repeat(300) }), "", "").title.length, 120);
  assert.equal(taskFromMessage(makeMessage("1", "2026-01-01", { content: null, file_name: "a.pdf" }), "", "").title, "a.pdf");
});

test("รวมข้อความติดกัน อีโมจิ และข้อความที่ยังไม่อ่าน", () => {
  const first = makeMessage("a", "2026-01-01T05:00:00Z");
  assert.equal(isFollowUp(first, makeMessage("b", "2026-01-01T05:04:00Z")), true);
  assert.equal(isFollowUp(first, makeMessage("b", "2026-01-01T05:06:00Z")), false);
  assert.equal(isFollowUp(first, makeMessage("b", "2026-01-01T05:01:00Z", { sender_id: me })), false);
  assert.equal(isFollowUp(undefined, first), false);
  const user = { id: me, display_name: "ฉัน" };
  const liked = toggleReaction(first, "👍", user);
  assert.equal(liked.reactions!.length, 1);
  assert.equal(toggleReaction(liked, "👍", user).reactions!.length, 0);
  assert.deepEqual(unreadIds([first, makeMessage("mine", "", { sender_id: me }), makeMessage("read", "", { reads: [{ user_id: me }] as Message["reads"] }), makeMessage("gone", "", { deleted_at: "x" })], me), ["a"]);
});

test("ร่างและไฟล์แนบแยกตามห้อง เธรด และคน", () => {
  const file = new File(["x"], "a.txt");
  keepDraft(draftKey(me, "r1"), { text: "ค้างไว้", file, gif: null, task: null });
  assert.equal(readDraft(draftKey(me, "r1")).file, file);
  for (const key of [draftKey(me, "r2"), draftKey(me, "r1", "t1"), draftKey(other, "r1")]) assert.deepEqual(readDraft(key), { text: "", file: null, gif: null, task: null });
  keepDraft(draftKey(me, "r1"), { text: " ", file: null, gif: null, task: null });
  assert.equal(readDraft(draftKey(me, "r1")).text, "");
});

const outgoing = (roomId: string, content: string, file: File | null = null): NewMessage => ({ userId: me, roomId, threadId: null, content, file, gif: null, task: null, replyTo: null, mentionIds: [] });

test("ส่งตามลำดับในห้อง ล้มแล้วลองใหม่ด้วยรหัสเดิมและไม่อัปโหลดซ้ำ", async () => {
  const posts: Row[] = [];
  const sent: string[] = [];
  let uploads = 0;
  let broken = true;
  const box = createOutbox({
    upload: async () => { uploads += 1; await new Promise((done) => setTimeout(done, 20)); return "https://a.co/f"; },
    post: async (data) => { posts.push(data); if (broken && data.content === "ไฟล์") throw new Error("เน็ตหลุด"); return { id: data.id, content: data.content } as Message; },
    onSent: (row) => sent.push(row.content!),
  });
  const first = box.send(outgoing("r1", "ไฟล์", new File(["x"], "f.txt")));
  const second = box.send(outgoing("r1", "ตามมา"));
  assert.deepEqual(box.get().map((item) => item.status), ["queued", "queued"]);
  await Promise.all([first, second]);
  assert.deepEqual(posts.map((data) => data.content), ["ไฟล์", "ตามมา"]);
  assert.deepEqual(sent, ["ตามมา"]);
  const [failed] = box.get();
  assert.deepEqual([box.get().length, failed.status, failed.error], [1, "failed", "เน็ตหลุด"]);
  broken = false;
  await box.retry(failed.id);
  assert.equal(posts[2].id, posts[0].id);
  assert.equal(posts[2].file_url, "https://a.co/f");
  assert.deepEqual([uploads, box.get().length, sent], [1, 0, ["ตามมา", "ไฟล์"]]);
});

test("ยกเลิกระหว่างอัปโหลดแล้วต้องไม่ส่ง แต่ที่กำลังส่งถึง server แล้วเอาออกไม่ได้", async () => {
  const posts: Row[] = [];
  let release = () => {};
  const box = createOutbox({
    upload: () => new Promise((done) => { release = () => done("https://a.co/f"); }),
    post: async (data) => { posts.push(data); box.discard(data.id as string); assert.equal(box.get().length, 1); return { id: data.id } as Message; },
    onSent: () => {},
  });
  const cancelled = box.send(outgoing("r1", "ยกเลิก", new File(["x"], "f.txt")));
  await Promise.resolve();
  box.discard(box.get()[0].id);
  await cancelled; // ไม่ต้องรอไฟล์อัปโหลดจบ
  release();
  assert.equal(posts.length, 0);
  await box.send(outgoing("r1", "ส่งจริง"));
  assert.equal(posts.length, 1);
});

class AssistantError extends Error { status = 502; }
function assistant(options: { answer?: () => Promise<Row>; saved?: Row[]; owned?: boolean; key?: string }) {
  let asked = 0;
  const wrote: Call[] = [];
  const { send } = api("assistant", (call) => {
    if (/INSERT INTO|UPDATE/.test(call.sql)) wrote.push(call);
    if (call.sql.includes("ai_messages asked")) return options.saved ?? [];
    if (call.sql.includes("SELECT id FROM public.ai_conversations")) return options.owned ? [{ id: room }] : [];
    return call.sql.includes("RETURNING") ? [{ id: room }] : [];
  }, {
    "@/lib/openai": { AssistantError, getOpenAIConfig: () => ({ key: options.key ?? "k", model: "m" }), createOpenAIResponse: async () => { asked += 1; return options.answer ? options.answer() : { text: "ตอบ", model: "m" }; } },
    "@/lib/github": { GitHubWorkspaceError: class extends Error {} },
  });
  return { ask: (body: Row = {}) => send("POST", { action: "message", id: message, content: "ถาม", ...body }), wrote, asked: () => asked };
}

test("ผู้ช่วย: AI ล้มแล้วไม่มีอะไรค้างใน DB และไม่เผยรายละเอียดภายใน", async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    const failed = assistant({ answer: async () => { throw new Error("connect ECONNREFUSED 10.0.0.1 OpenAI"); } });
    const result = await failed.ask();
    assert.equal(result.status, 500);
    assert.doesNotMatch(result.body.error, /10\.0\.0\.1|OpenAI/);
    assert.equal(failed.wrote.length, 0);
    const unready = assistant({ key: "" });
    unready.wrote.length = 0;
    assert.equal(typeof (await unready.ask()).body.error, "string");
    assert.equal(unready.asked(), 0);
  } finally { console.error = quiet; }
});

test("ผู้ช่วย: บันทึกคำถามกับคำตอบพร้อมกัน ส่งซ้ำไม่ถาม AI ใหม่ และใช้บทสนทนาคนอื่นไม่ได้", async () => {
  const fresh = assistant({});
  assert.equal((await fresh.ask()).status, 201);
  const questions = fresh.wrote.filter((call) => call.sql.includes("INSERT INTO public.ai_messages"));
  assert.deepEqual([questions.length, questions[0].params[0]], [2, message]);
  for (const call of questions) assert.match(call.sql, /clock_timestamp/);
  const again = assistant({ saved: [{ id: message, conversation_id: room }] });
  assert.deepEqual([(await again.ask()).body.conversationId, again.asked(), again.wrote.length], [room, 0, 0]);
  const foreign = assistant({ owned: false });
  assert.deepEqual([(await foreign.ask({ conversationId: other })).status, foreign.asked()], [404, 0]);
});
