import { after, NextResponse } from "next/server";
import { getNeonAuthContext } from "@/lib/neon/auth";
import { queryNeon, withNeonTransaction } from "@/lib/neon/server";
import { profileJson } from "@/lib/neon/columns";
import { ChatInputError, messageText, parseMessage, uuid } from "@/lib/chat/payload";
import { hasPermission } from "@/lib/permissions";
import { insertChatMessageNotifications, processChatMessageNotifications } from "@/lib/notification-chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const MESSAGE_PAGE = 200;
let typingSchemaPromise: Promise<void> | null = null;

const ACCESS_SQL = `(COALESCE(c.kind, 'channel') <> 'dm' OR c.created_by = $1 OR EXISTS (
  SELECT 1 FROM public.channel_members cm WHERE cm.channel_id = c.id AND cm.user_id = $1
))`;

/** แก้หรือลบห้องได้เฉพาะผู้สร้างหรือแอดมิน และไม่ใช่ห้องส่วนตัว */
const CHANNEL_MANAGE_SQL = `(COALESCE(c.kind, 'channel') <> 'dm' AND ($5::boolean OR c.created_by = $1))`;

const MESSAGE_SELECT = `SELECT m.*,
  (SELECT count(*)::int FROM public.messages t WHERE t.thread_id = m.id AND t.deleted_at IS NULL) AS thread_count,
  (SELECT jsonb_build_object('id', lt.id, 'title', lt.title, 'status', lt.status) FROM public.tasks lt WHERE lt.id = m.linked_task_id) AS linked_task,
  ${profileJson("sender")} AS sender,
  CASE WHEN reply.id IS NULL THEN NULL ELSE jsonb_build_object(
    'id', reply.id, 'content', reply.content, 'sender_id', reply.sender_id,
    'deleted_at', reply.deleted_at, 'file_name', reply.file_name,
    'sender', CASE WHEN reply_sender.id IS NULL THEN NULL ELSE jsonb_build_object('display_name', reply_sender.display_name) END
  ) END AS reply_to,
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'user_id', mr.user_id, 'read_at', mr.read_at,
    'reader', jsonb_build_object('id', rp.id, 'display_name', rp.display_name, 'username', rp.username)
  )) FROM public.message_reads mr LEFT JOIN public.profiles rp ON rp.id = mr.user_id WHERE mr.message_id = m.id), '[]'::jsonb) AS reads,
  COALESCE((SELECT jsonb_agg(to_jsonb(rx) || jsonb_build_object(
    'user', jsonb_build_object('id', ux.id, 'display_name', ux.display_name)
  )) FROM public.message_reactions rx LEFT JOIN public.profiles ux ON ux.id = rx.user_id WHERE rx.message_id = m.id), '[]'::jsonb) AS reactions
  FROM public.messages m
  JOIN public.channels c ON c.id = m.channel_id
  LEFT JOIN public.profiles sender ON sender.id = m.sender_id
  LEFT JOIN public.messages reply ON reply.id = m.reply_to_id
  LEFT JOIN public.profiles reply_sender ON reply_sender.id = reply.sender_id`;

function fail(error: unknown) {
  if (error instanceof ChatInputError) return NextResponse.json({ error: error.message }, { status: 400 });
  console.error("[neon/chat]", error);
  return NextResponse.json({ error: "จัดการข้อมูลแชทไม่สำเร็จ" }, { status: 500 });
}

async function ensureTypingSchema() {
  if (!typingSchemaPromise) {
    typingSchemaPromise = (async () => {
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.chat_typing (
          channel_id UUID NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
          user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (channel_id, user_id)
        )
      `);
      await queryNeon(
        `CREATE INDEX IF NOT EXISTS idx_chat_typing_updated ON public.chat_typing(updated_at)`,
      );
    })().catch((error) => {
      typingSchemaPromise = null;
      throw error;
    });
  }
  await typingSchemaPromise;
}

async function typingIn(channelId: string, userId: string) {
  await ensureTypingSchema();
  const { rows } = await queryNeon<{ id: string; display_name: string }>(
    `SELECT p.id, p.display_name
     FROM public.chat_typing ct
     JOIN public.profiles p ON p.id = ct.user_id
     JOIN public.channels c ON c.id = ct.channel_id
     WHERE ct.channel_id = $2 AND ct.user_id <> $1
       AND ct.updated_at >= NOW() - INTERVAL '8 seconds' AND ${ACCESS_SQL}
     ORDER BY p.display_name`,
    [userId, channelId],
  );
  return rows;
}

export async function GET(request: Request) {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const url = new URL(request.url);
    const mode = url.searchParams.get("mode") ?? "";
    const userId = auth.context.userId;

    if (mode === "sidebar") {
      const [channels, unread, online] = await Promise.all([
        queryNeon(
          `SELECT c.*, COALESCE(cp.mute_forever, FALSE) AS mute_forever, cp.muted_until, last.message AS last_message
           FROM public.channels c
           LEFT JOIN public.chat_notification_preferences cp ON cp.channel_id=c.id AND cp.user_id=$1
           LEFT JOIN LATERAL (
             SELECT jsonb_build_object('created_at', m.created_at, 'content', left(m.content, 120), 'file_name', m.file_name,
               'sender_id', m.sender_id, 'sender_name', p.display_name) AS message
             FROM public.messages m LEFT JOIN public.profiles p ON p.id = m.sender_id
             WHERE m.channel_id = c.id AND m.thread_id IS NULL AND m.deleted_at IS NULL
             ORDER BY m.created_at DESC LIMIT 1
           ) last ON TRUE
           WHERE ${ACCESS_SQL} ORDER BY c.created_at`,
          [userId],
        ),
        queryNeon<{ channel_id: string; count: number }>(
          `SELECT c.id AS channel_id, count(m.id)::int AS count
           FROM public.channels c
           LEFT JOIN public.channel_reads cr ON cr.channel_id = c.id AND cr.user_id = $1
           LEFT JOIN public.messages m ON m.channel_id = c.id AND m.sender_id <> $1
             AND m.deleted_at IS NULL AND m.thread_id IS NULL
             AND (cr.last_read_at IS NULL OR m.created_at > cr.last_read_at)
           WHERE ${ACCESS_SQL}
           GROUP BY c.id`,
          [userId],
        ),
        queryNeon<{ id: string }>(`SELECT id FROM public.profiles WHERE last_seen_at >= NOW() - INTERVAL '2 minutes'`),
      ]);
      return NextResponse.json({
        channels: channels.rows,
        counts: Object.fromEntries(unread.rows.map((row) => [row.channel_id, row.count])),
        online: online.rows.map((row) => row.id),
      });
    }
    // room = ข้อความพร้อมคนที่กำลังพิมพ์ในคำขอเดียว
    if (mode === "messages" || mode === "room") {
      const channelId = uuid(url.searchParams.get("channelId"));
      if (!channelId) return NextResponse.json({ error: "รหัสช่องไม่ถูกต้อง" }, { status: 400 });
      const threadId = uuid(url.searchParams.get("threadId"));
      const before = uuid(url.searchParams.get("before"));
      const rawLimit = Number(url.searchParams.get("limit") ?? MESSAGE_PAGE);
      const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), MESSAGE_PAGE) : MESSAGE_PAGE;
      // หยิบข้อความล่าสุดก่อน แล้วค่อยเรียงเก่า→ใหม่ให้หน้าจอ · ข้อความต้นเธรดมาด้วยเสมอ
      const typing = mode === "room" ? typingIn(channelId, userId).catch(() => []) : null;
      const pins = mode === "room" ? queryNeon(
        `SELECT * FROM (
           SELECT m.id, m.content, m.file_name, m.created_at FROM public.messages m JOIN public.channels c ON c.id = m.channel_id
           WHERE m.channel_id = $2 AND m.pinned_at IS NOT NULL AND m.deleted_at IS NULL AND ${ACCESS_SQL}
           ORDER BY m.created_at DESC LIMIT 20
         ) pinned ORDER BY created_at`,
        [userId, channelId],
      ) : null;
      const [{ rows }, users, pinned] = await Promise.all([queryNeon<{ id: string; created_at: Date }>(
        `${MESSAGE_SELECT} WHERE m.channel_id = $2 AND ${ACCESS_SQL}
           AND CASE WHEN $3::uuid IS NULL THEN m.thread_id IS NULL ELSE (m.id = $3 OR m.thread_id = $3) END
           AND ($4::uuid IS NULL OR (m.created_at, m.id) < (
             SELECT cursor.created_at, cursor.id FROM public.messages cursor WHERE cursor.id = $4 AND cursor.channel_id = $2
           ))
         ORDER BY (m.id IS NOT DISTINCT FROM $3::uuid) DESC, m.created_at DESC, m.id DESC LIMIT $5`,
        [userId, channelId, threadId, before, limit + 1]
      ), typing, pins]);
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit);
      const root = threadId && page[0]?.id === threadId ? [page.shift()!] : [];
      return NextResponse.json({ messages: [...root, ...page.reverse()], hasMore, ...(users && { typing: users }), ...(pinned && { pinned: pinned.rows }) });
    }
    if (mode === "message") {
      const id = uuid(url.searchParams.get("id"));
      if (!id) return NextResponse.json({ error: "รหัสข้อความไม่ถูกต้อง" }, { status: 400 });
      const { rows } = await queryNeon(`${MESSAGE_SELECT} WHERE m.id = $2 AND ${ACCESS_SQL} LIMIT 1`, [userId, id]);
      return NextResponse.json({ message: rows[0] ?? null });
    }
    if (mode === "search") {
      const q = (url.searchParams.get("q") ?? "").trim();
      if (!q) return NextResponse.json({ messages: [] });
      const { rows } = await queryNeon(
        `SELECT m.id, m.content, m.channel_id,
          jsonb_build_object('name', c.name, 'kind', c.kind) AS channels
         FROM public.messages m JOIN public.channels c ON c.id = m.channel_id
         WHERE m.deleted_at IS NULL AND m.content ILIKE $2 AND ${ACCESS_SQL}
         ORDER BY m.created_at DESC LIMIT 6`,
        [userId, `%${q}%`]
      );
      return NextResponse.json({ messages: rows });
    }
    return NextResponse.json({ error: "โหมดไม่ถูกต้อง" }, { status: 400 });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const body = (await request.json()) as { action?: unknown; data?: Row };
    const data = body.data ?? {};
    const userId = auth.context.userId;

    if (body.action === "typing" || body.action === "stop-typing") {
      const channelId = uuid(data.channel_id);
      if (!channelId) return NextResponse.json({ error: "รหัสช่องไม่ถูกต้อง" }, { status: 400 });
      await ensureTypingSchema();
      const access = await queryNeon<{ ok: boolean }>(
        `SELECT TRUE AS ok FROM public.channels c WHERE c.id = $2 AND ${ACCESS_SQL}`,
        [userId, channelId],
      );
      if (!access.rows[0]) return NextResponse.json({ error: "ไม่มีสิทธิ์เข้าช่องนี้" }, { status: 403 });
      if (body.action === "stop-typing") {
        await queryNeon(`DELETE FROM public.chat_typing WHERE channel_id=$1 AND user_id=$2`, [channelId, userId]);
      } else {
        await queryNeon(
          `INSERT INTO public.chat_typing (channel_id,user_id,updated_at) VALUES ($1,$2,NOW())
           ON CONFLICT (channel_id,user_id) DO UPDATE SET updated_at=NOW()`,
          [channelId, userId],
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === "message") {
      const input = parseMessage(data);
      const channelId = input.channel_id;
      const access = await queryNeon<{ ok: boolean }>(
        `SELECT TRUE AS ok FROM public.channels c WHERE c.id = $2 AND ${ACCESS_SQL}`,
        [userId, channelId]
      );
      if (!access.rows[0]) return NextResponse.json({ error: "ไม่มีสิทธิ์เข้าช่องนี้" }, { status: 403 });
      // ข้อความที่ตอบกลับหรือเธรดต้องอยู่ห้องเดียวกัน
      const linkedIds = [...new Set([input.reply_to_id, input.thread_id].filter(Boolean))];
      if (linkedIds.length) {
        const linked = await queryNeon(
          `SELECT id FROM public.messages WHERE id = ANY($1::uuid[]) AND channel_id = $2`,
          [linkedIds, channelId],
        );
        if (linked.rows.length !== linkedIds.length) {
          return NextResponse.json({ error: "ข้อความอ้างอิงไม่อยู่ในห้องนี้" }, { status: 400 });
        }
      }
      const { message, repeated } = await withNeonTransaction(async (client) => {
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO public.messages
           (id, channel_id, sender_id, content, file_url, file_name, file_type, mentioned_ids, reply_to_id, thread_id, linked_task_id)
           VALUES (COALESCE($1::uuid, gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8::uuid[],$9,$10,$11)
           ON CONFLICT (id) DO NOTHING RETURNING id`,
          [input.id, channelId, userId, input.content, input.file_url, input.file_name, input.file_type,
            input.mentioned_ids, input.reply_to_id, input.thread_id, input.linked_task_id]
        );
        // รหัสซ้ำ = ครั้งก่อนส่งสำเร็จแต่คำตอบหาย ไม่แจ้งเตือนซ้ำ
        const repeated = !rows[0];
        if (!repeated) await insertChatMessageNotifications(client, rows[0].id);
        const saved = await client.query(
          `${MESSAGE_SELECT} WHERE m.id = $2 AND m.channel_id = $3 AND m.sender_id = $1 AND ${ACCESS_SQL} LIMIT 1`,
          [userId, rows[0]?.id ?? input.id, channelId],
        );
        return { message: saved.rows[0], repeated };
      });
      if (!message) return NextResponse.json({ error: "ส่งข้อความไม่สำเร็จ ลองพิมพ์ใหม่" }, { status: 409 });
      if (repeated) return NextResponse.json({ message });
      // Push delivery is independent of durable in-app delivery and the sender's tab.
      after(async () => {
        try { await processChatMessageNotifications(message.id); }
        catch (error) { console.error("[chat/push-notifications]", error); }
      });
      return NextResponse.json({ message }, { status: 201 });
    }
    if (body.action === "channel") {
      if (auth.context.profile.role === "guest") {
        return NextResponse.json({ error: "ไม่มีสิทธิ์สร้างช่องสนทนา" }, { status: 403 });
      }
      const name = typeof data.name === "string" ? data.name.trim() : "";
      if (!name || name.length > 100) return NextResponse.json({ error: "ชื่อช่องไม่ถูกต้อง" }, { status: 400 });
      const { rows } = await queryNeon(
        `INSERT INTO public.channels (name, description, kind, created_by)
         VALUES ($1,$2,'channel',$3) RETURNING *`,
        [name, data.description ?? null, userId]
      );
      return NextResponse.json({ channel: rows[0] }, { status: 201 });
    }
    if (body.action === "dm") {
      const otherId = uuid(data.other_user_id);
      if (!otherId || otherId === userId) return NextResponse.json({ error: "ผู้รับไม่ถูกต้อง" }, { status: 400 });
      const dmKey = [userId, otherId].sort().join(":");
      const channel = await withNeonTransaction(async (client) => {
        const result = await client.query(
          `INSERT INTO public.channels (name, description, kind, dm_key, created_by)
           VALUES ($1,'ข้อความส่วนตัว','dm',$2,$3)
           ON CONFLICT (dm_key) WHERE dm_key IS NOT NULL DO UPDATE SET dm_key=EXCLUDED.dm_key
           RETURNING *`,
          [`dm:${dmKey}`, dmKey, userId]
        );
        await client.query(
          `INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1,$2),($1,$3)
           ON CONFLICT DO NOTHING`,
          [result.rows[0].id, userId, otherId]
        );
        return result.rows[0];
      });
      return NextResponse.json({ channel }, { status: 201 });
    }
    if (body.action === "read") {
      const channelId = uuid(data.channel_id);
      const lastId = uuid(data.last_id);
      if (!channelId || !lastId) return NextResponse.json({ error: "รหัสห้องไม่ถูกต้อง" }, { status: 400 });
      const ids = Array.isArray(data.ids) ? data.ids.filter((id) => uuid(id)).slice(0, MESSAGE_PAGE) : [];
      const [, , cleared] = await Promise.all([
        // อ่านถึงข้อความสุดท้ายที่เห็นจริง ข้อความที่เข้ามาหลังจากนั้นยังนับว่าไม่ได้อ่าน
        queryNeon(
          `INSERT INTO public.channel_reads (channel_id, user_id, last_read_at)
           SELECT c.id, $1, m.created_at FROM public.channels c
           JOIN public.messages m ON m.id = $3 AND m.channel_id = c.id
           WHERE c.id = $2 AND ${ACCESS_SQL}
           ON CONFLICT (channel_id,user_id) DO UPDATE SET last_read_at=GREATEST(channel_reads.last_read_at, EXCLUDED.last_read_at)`,
          [userId, channelId, lastId]
        ),
        ids.length ? queryNeon(
          `INSERT INTO public.message_reads (message_id, user_id)
           SELECT m.id, $1 FROM public.messages m
           JOIN public.channels c ON c.id = m.channel_id
           WHERE m.id = ANY($2::uuid[]) AND m.channel_id = $3 AND ${ACCESS_SQL}
           ON CONFLICT (message_id,user_id) DO NOTHING`,
          [userId, ids, channelId]
        ) : null,
        queryNeon(
          `UPDATE public.notifications n SET read=TRUE
           WHERE n.user_id=$1 AND n.read=FALSE AND (
             (n.source_type='message' AND n.source_id IN (SELECT id FROM public.messages WHERE channel_id=$2))
             OR n.link=$3 OR n.link LIKE $4
           )`,
          [userId, channelId, `/chat?channel=${channelId}`, `/chat?channel=${channelId}&%`]
        ),
      ]);
      return NextResponse.json({ ok: true, cleared: cleared.rowCount ?? 0 });
    }
    if (body.action === "reaction") {
      const messageId = uuid(data.message_id);
      const emoji = typeof data.emoji === "string" ? data.emoji.slice(0, 32) : "";
      if (!messageId || !emoji) return NextResponse.json({ error: "ข้อมูลรีแอคไม่ถูกต้อง" }, { status: 400 });
      const { rows } = await queryNeon(
        `INSERT INTO public.message_reactions (message_id,user_id,emoji)
         SELECT m.id, $1, $3 FROM public.messages m
         JOIN public.channels c ON c.id = m.channel_id
         WHERE m.id = $2 AND ${ACCESS_SQL}
         ON CONFLICT (message_id,user_id,emoji) DO UPDATE SET emoji=EXCLUDED.emoji
         RETURNING *, jsonb_build_object('id',$1::uuid,'display_name',$4::text) AS "user"`,
        [userId, messageId, emoji, auth.context.profile.display_name]
      );
      if (!rows[0]) return NextResponse.json({ error: "ไม่พบข้อความหรือไม่มีสิทธิ์" }, { status: 404 });
      return NextResponse.json({ reaction: rows[0] }, { status: 201 });
    }
    return NextResponse.json({ error: "คำสั่งไม่ถูกต้อง" }, { status: 400 });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const body = (await request.json()) as { target?: unknown; id?: unknown; data?: Row };
    const id = uuid(body.id);
    if (!id || !body.data) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
    if (body.target === "channel") {
      if (auth.context.profile.role === "guest") {
        return NextResponse.json({ error: "ไม่มีสิทธิ์แก้ไขช่องสนทนา" }, { status: 403 });
      }
      const name = typeof body.data.name === "string" ? body.data.name.trim() : "";
      if (!name || name.length > 100) return NextResponse.json({ error: "ชื่อช่องไม่ถูกต้อง" }, { status: 400 });
      const { rows } = await queryNeon(
        `UPDATE public.channels c SET name=$2, description=$3
         WHERE c.id=$4 AND ${ACCESS_SQL} AND ${CHANNEL_MANAGE_SQL} RETURNING c.*`,
        [auth.context.userId, name, body.data.description ?? null, id, auth.context.profile.role === "admin"]
      );
      if (!rows[0]) return NextResponse.json({ error: "แก้ไขได้เฉพาะผู้สร้างช่องหรือแอดมิน" }, { status: 403 });
      return NextResponse.json({ channel: rows[0] });
    }
    if (body.target === "message") {
      const { userId, profile } = auth.context;
      const room = `channel_id IN (SELECT c.id FROM public.channels c WHERE ${ACCESS_SQL})`;
      const owner = `(sender_id = $1 OR $3::boolean)`;
      const isAdmin = profile.role === "admin";
      const change = async (sql: string, params: unknown[]) => {
        const { rows } = await queryNeon(`UPDATE public.messages ${sql} AND ${room} RETURNING id`, params);
        return rows[0]
          ? NextResponse.json({ ok: true })
          : NextResponse.json({ error: "ไม่พบข้อความหรือไม่มีสิทธิ์" }, { status: 404 });
      };
      // เวลาและตัวคนมาจาก server เสมอ client ส่งแค่ว่าต้องการทำอะไร
      if (body.data.deleted === true) {
        return change(`SET deleted_at = COALESCE(deleted_at, NOW()) WHERE id = $2 AND ${owner}`, [userId, id, isAdmin]);
      }
      if (typeof body.data.pinned === "boolean") {
        return change(
          `SET pinned_at = CASE WHEN $4::boolean THEN NOW() END, pinned_by = CASE WHEN $4::boolean THEN $1::uuid END
           WHERE id = $2 AND deleted_at IS NULL AND ${owner}`,
          [userId, id, isAdmin, body.data.pinned],
        );
      }
      if (body.data.linked_task_id !== undefined) {
        const taskId = uuid(body.data.linked_task_id);
        if (!taskId) return NextResponse.json({ error: "รหัสงานไม่ถูกต้อง" }, { status: 400 });
        if (!hasPermission(profile.role, "manage_tasks")) return NextResponse.json({ error: "ไม่มีสิทธิ์สร้างงาน" }, { status: 403 });
        return change(
          `SET linked_task_id = $3 WHERE id = $2 AND deleted_at IS NULL AND linked_task_id IS NULL
           AND EXISTS (SELECT 1 FROM public.tasks WHERE id = $3)`,
          [userId, id, taskId],
        );
      }
      const content = messageText(body.data.content);
      if (!content) return NextResponse.json({ error: "พิมพ์ข้อความก่อนบันทึก" }, { status: 400 });
      return change(`SET content = $3, edited_at = NOW() WHERE id = $2 AND sender_id = $1 AND deleted_at IS NULL`, [userId, id, content]);
    }
    return NextResponse.json({ error: "ประเภทข้อมูลไม่ถูกต้อง" }, { status: 400 });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const body = (await request.json()) as { target?: unknown; id?: unknown };
    const id = uuid(body.id);
    if (!id) return NextResponse.json({ error: "รหัสไม่ถูกต้อง" }, { status: 400 });
    if (body.target === "channel") {
      if (auth.context.profile.role === "guest") {
        return NextResponse.json({ error: "ไม่มีสิทธิ์ลบช่องสนทนา" }, { status: 403 });
      }
      const result = await queryNeon(
        `DELETE FROM public.channels c WHERE c.id=$2 AND c.name <> 'general' AND ${ACCESS_SQL}
           AND ${CHANNEL_MANAGE_SQL.replace("$5", "$3")}`,
        [auth.context.userId, id, auth.context.profile.role === "admin"]
      );
      if (!result.rowCount) return NextResponse.json({ error: "ลบได้เฉพาะผู้สร้างช่องหรือแอดมิน" }, { status: 403 });
      return NextResponse.json({ ok: true });
    }
    if (body.target === "reaction") {
      await queryNeon(`DELETE FROM public.message_reactions WHERE id=$1 AND user_id=$2`, [id, auth.context.userId]);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "ประเภทข้อมูลไม่ถูกต้อง" }, { status: 400 });
  } catch (error) {
    return fail(error);
  }
}
