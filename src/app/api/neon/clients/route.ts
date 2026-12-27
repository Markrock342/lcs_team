import { NextResponse } from "next/server";
import { ClientInputError, CLIENT_FIELDS, clientChangedByOther, parseClientChanges, parseNewClient } from "@/lib/clients/payload";
import { getNeonAuthContext, requireNeonPermission } from "@/lib/neon/auth";
import { queryNeon, withNeonTransaction } from "@/lib/neon/server";
import { hidePortalToken } from "@/lib/neon/columns";
import { normalizePgClient } from "@/lib/neon/normalize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REPO_ADMIN_ONLY = "เฉพาะแอดมินเท่านั้นที่เชื่อมหรือเปลี่ยน Repository ได้";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const reply = (error: string, status: number) => NextResponse.json({ error }, { status });

function failed(error: unknown) {
  if (error instanceof ClientInputError) return reply(error.message, 400);
  console.error("[neon/clients]", error);
  return reply("จัดการข้อมูลโปรเจกต์ไม่สำเร็จ ลองอีกครั้ง", 500);
}

export async function GET() {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return reply(auth.error, auth.status);

    const { rows } = await queryNeon(`
      SELECT *
      FROM public.clients
      ORDER BY created_at DESC NULLS LAST
    `);
    return NextResponse.json({ clients: rows.map((row) => hidePortalToken(normalizePgClient(row), auth.context.profile.role)) });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_clients");
    if (!auth.ok) return reply(auth.error, auth.status);

    const body = (await request.json()) as Record<string, unknown>;
    const values = parseNewClient(body);
    const id = body.id === undefined || body.id === null ? null : String(body.id);
    if (id !== null && !UUID_RE.test(id)) throw new ClientInputError("รหัสโปรเจกต์ไม่ถูกต้อง");
    if (values.repo_url && auth.context.profile.role !== "admin") return reply(REPO_ADMIN_ONLY, 403);

    // ส่งซ้ำด้วยรหัสเดิมต้องไม่ได้โปรเจกต์ซ้ำ
    const { rows } = await queryNeon(
      `INSERT INTO public.clients (id, created_by, ${CLIENT_FIELDS.join(", ")})
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, ${CLIENT_FIELDS.map((_, index) => `$${index + 3}`).join(", ")})
       ON CONFLICT (id) DO NOTHING RETURNING *`,
      [id, auth.context.userId, ...CLIENT_FIELDS.map((field) => values[field])],
    );
    if (rows[0]) return NextResponse.json({ client: normalizePgClient(rows[0]) }, { status: 201 });
    const saved = await queryNeon(`SELECT * FROM public.clients WHERE id = $1 AND created_by = $2`, [id, auth.context.userId]);
    if (!saved.rows[0]) return reply("รหัสโปรเจกต์นี้ถูกใช้แล้ว ลองสร้างใหม่อีกครั้ง", 409);
    return NextResponse.json({ client: normalizePgClient(saved.rows[0]), repeated: true });
  } catch (error) {
    return failed(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_clients");
    if (!auth.ok) return reply(auth.error, auth.status);

    const body = (await request.json()) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) return reply("รหัสโปรเจกต์ไม่ถูกต้อง", 400);

    if (Object.prototype.hasOwnProperty.call(body, "portal_enabled")) {
      if (typeof body.portal_enabled !== "boolean") return reply("สถานะพอร์ทัลไม่ถูกต้อง", 400);
      const { rows } = await queryNeon(
        `UPDATE public.clients
         SET portal_enabled = $1,
             portal_token = CASE
               WHEN $1 = TRUE THEN COALESCE(portal_token, gen_random_uuid())
               ELSE portal_token
             END,
             updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [body.portal_enabled, id],
      );
      if (!rows[0]) return reply("ไม่พบโปรเจกต์นี้", 404);
      return NextResponse.json({ client: normalizePgClient(rows[0]) });
    }

    const changes = parseClientChanges(body);
    const { userId, profile } = auth.context;
    return await withNeonTransaction(async (db) => {
      const { rows } = await db.query(`SELECT * FROM public.clients WHERE id = $1 FOR UPDATE`, [id]);
      const current = rows[0];
      if (!current) return reply("ไม่พบโปรเจกต์นี้", 404);
      if (changes.repo_url !== undefined && profile.role !== "admin") {
        if ((current.repo_url?.trim() || null) !== changes.repo_url) return reply(REPO_ADMIN_ONLY, 403);
        delete changes.repo_url;
      }
      if (clientChangedByOther(current, changes, body.expected)) {
        return reply("มีคนแก้โปรเจกต์นี้ไปก่อนแล้ว ตรวจข้อมูลล่าสุดแล้วลองอีกครั้ง", 409);
      }
      const fields = Object.keys(changes);
      const updated = fields.length
        ? await db.query(
            `UPDATE public.clients SET ${fields.map((field, index) => `${field} = $${index + 2}`).join(", ")}, updated_at = NOW()
             WHERE id = $1 RETURNING *`,
            [id, ...fields.map((field) => changes[field])],
          )
        : { rows };
      if (fields.length) {
        await db.query(
          `INSERT INTO public.activity_logs (user_id, action, entity_type, entity_id, entity_title, details)
           VALUES ($1, $2, 'client', $3, $4, $5::jsonb)`,
          [userId, changes.status !== undefined && changes.status !== current.status ? "status" : "update", id, updated.rows[0].name, JSON.stringify(changes.status === undefined ? { fields } : { fields, from: current.status, to: changes.status })],
        );
      }
      return NextResponse.json({ client: normalizePgClient(updated.rows[0]) });
    });
  } catch (error) {
    return failed(error);
  }
}

/** ลบถาวร: เฉพาะแอดมิน ต้องพิมพ์ชื่อตรง และต้องไม่มีใบแจ้งหนี้ที่จะหายตาม */
export async function DELETE(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_clients");
    if (!auth.ok) return reply(auth.error, auth.status);
    const { userId, profile } = auth.context;
    if (profile.role !== "admin") return reply("เฉพาะแอดมินเท่านั้นที่ลบโปรเจกต์ได้", 403);

    const body = (await request.json()) as { id?: unknown; name?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) return reply("รหัสโปรเจกต์ไม่ถูกต้อง", 400);
    return await withNeonTransaction(async (db) => {
      const { rows } = await db.query(`SELECT name FROM public.clients WHERE id = $1 FOR UPDATE`, [id]);
      if (!rows[0]) return reply("ไม่พบโปรเจกต์นี้", 404);
      if (typeof body.name !== "string" || body.name.trim() !== rows[0].name.trim()) return reply("ชื่อที่พิมพ์ไม่ตรงกับชื่อโปรเจกต์", 400);
      const invoices = await db.query(`SELECT count(*)::int AS total FROM public.invoices WHERE client_id = $1`, [id]);
      if (invoices.rows[0].total > 0) return reply(`โปรเจกต์นี้มีเอกสารการเงิน ${invoices.rows[0].total} ใบ ลบไม่ได้ เปลี่ยนสถานะเป็นพักงานแทน`, 409);
      await db.query(
        `INSERT INTO public.activity_logs (user_id, action, entity_type, entity_id, entity_title)
         VALUES ($1, 'delete', 'client', $2, $3)`,
        [userId, id, rows[0].name],
      );
      await db.query(`DELETE FROM public.clients WHERE id = $1`, [id]);
      return NextResponse.json({ ok: true });
    });
  } catch (error) {
    // 23503 = ยังมีข้อมูลอื่นอ้างถึง เช่น โปรเจกต์ย่อย
    if ((error as { code?: string }).code === "23503") return reply("ยังมีโปรเจกต์ย่อยหรือข้อมูลอื่นผูกอยู่ ลบไม่ได้ เปลี่ยนสถานะเป็นพักงานแทน", 409);
    return failed(error);
  }
}
