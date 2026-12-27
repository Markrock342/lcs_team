import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { getNeonAuthContext, requireNeonPermission } from "@/lib/neon/auth";
import { queryNeon, withNeonTransaction } from "@/lib/neon/server";
import { clientJson, hidePortalToken, profileColumns, profileJson } from "@/lib/neon/columns";
import { normalizePgClient } from "@/lib/neon/normalize";
import {
  TASK_FIELDS,
  TaskInputError,
  UUID_RE,
  changedByOther,
  parseAssignees,
  parseNewTask,
  parseTaskChanges,
  withDuration,
  type TaskField,
  type TaskValues,
} from "@/lib/tasks/payload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failed(error: unknown) {
  if (error instanceof TaskInputError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("[neon/tasks]", error);
  return NextResponse.json({ error: "จัดการข้อมูลงานไม่สำเร็จ ลองอีกครั้ง" }, { status: 500 });
}

const TASK_SELECT = `
  SELECT
    t.*,
    ${clientJson("c")} AS client,
    ${profileJson("p")} AS assignee,
    COALESCE(cl.total, 0) AS checklist_total,
    COALESCE(cl.done, 0) AS checklist_done,
    COALESCE(att.total, 0) AS attachment_count
  FROM public.tasks t
  LEFT JOIN public.clients c ON c.id = t.client_id
  LEFT JOIN public.profiles p ON p.id = t.assigned_to
  LEFT JOIN (
    SELECT task_id, count(*)::int AS total, count(*) FILTER (WHERE done)::int AS done
    FROM public.task_checklist_items GROUP BY task_id
  ) cl ON cl.task_id = t.id
  LEFT JOIN (SELECT task_id, count(*)::int AS total FROM public.task_attachments GROUP BY task_id) att ON att.task_id = t.id
`;

export async function GET() {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const [tasksResult, clientsResult, profilesResult] = await Promise.all([
      queryNeon(`${TASK_SELECT} ORDER BY t.created_at DESC NULLS LAST`),
      queryNeon(`SELECT * FROM public.clients ORDER BY name`),
      queryNeon(`SELECT ${profileColumns("p")} FROM public.profiles p ORDER BY p.display_name`),
    ]);
    return NextResponse.json({
      tasks: tasksResult.rows,
      clients: clientsResult.rows.map((row) => hidePortalToken(normalizePgClient(row), auth.context.profile.role)),
      profiles: profilesResult.rows,
    });
  } catch (error) {
    return failed(error);
  }
}

const COLUMNS = TASK_FIELDS.join(", ");

function insertTask(db: PoolClient, values: TaskValues, userId: string, id: string | null) {
  const params = TASK_FIELDS.map((_, index) => `$${index + 3}`).join(", ");
  // ส่งซ้ำด้วยรหัสเดิม (เน็ตหลุดแล้วกดใหม่) ต้องไม่ได้งานซ้ำ
  return db.query(
    `INSERT INTO public.tasks (id, created_by, ${COLUMNS})
     VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, ${params})
     ON CONFLICT (id) DO NOTHING RETURNING *`,
    [id, userId, ...TASK_FIELDS.map((field) => values[field])],
  );
}

export async function POST(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_tasks");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const body = (await request.json()) as Record<string, unknown>;
    const values = parseNewTask(body);
    const assignees = parseAssignees(body.assignees);
    const id = body.id === undefined || body.id === null ? null : String(body.id);
    if (id !== null && !UUID_RE.test(id)) throw new TaskInputError("รหัสงานไม่ถูกต้อง");
    if (assignees.length && values.parent_id) throw new TaskInputError("แบ่งงานย่อยต่ออีกชั้นไม่ได้");
    const { userId } = auth.context;

    // คนเดียว = งานใบเดียว · หลายคน = งานหลักหนึ่งใบ กับงานย่อยคนละใบ
    const split = assignees.length > 1;
    if (assignees.length) values.assigned_to = split ? null : assignees[0];

    const result = await withNeonTransaction(async (db) => {
      const { rows } = await insertTask(db, values, userId, id);
      if (!rows[0]) {
        const saved = await db.query(`SELECT * FROM public.tasks WHERE id = $1 AND created_by = $2`, [id, userId]);
        if (!saved.rows[0]) throw new TaskInputError("รหัสงานนี้ถูกใช้แล้ว ลองสร้างใหม่อีกครั้ง", 409);
        const children = await db.query(`SELECT * FROM public.tasks WHERE parent_id = $1 ORDER BY created_at`, [id]);
        return { task: saved.rows[0], subtasks: children.rows, repeated: true };
      }
      const subtasks: unknown[] = [];
      if (split) for (const person of assignees) {
        const child = await insertTask(db, { ...values, parent_id: rows[0].id, assigned_to: person, description: null, image_url: null, progress: 0 }, userId, null);
        subtasks.push(child.rows[0]);
      }
      return { task: rows[0], subtasks, repeated: false };
    });
    return NextResponse.json(result, { status: result.repeated ? 200 : 201 });
  } catch (error) {
    return failed(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_tasks");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const body = (await request.json()) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) throw new TaskInputError("รหัสงานไม่ถูกต้อง");
    let changes = parseTaskChanges(body);
    const { userId } = auth.context;

    const task = await withNeonTransaction(async (db) => {
      const { rows } = await db.query(`SELECT * FROM public.tasks WHERE id = $1 FOR UPDATE`, [id]);
      const current = rows[0];
      if (!current) throw new TaskInputError("ไม่พบงานนี้ อาจถูกลบไปแล้ว", 404);
      if (changedByOther(current, changes, body.expected)) {
        throw new TaskInputError("มีคนแก้งานนี้ไปก่อนแล้ว ตรวจข้อมูลล่าสุดแล้วลองอีกครั้ง", 409);
      }
      if (changes.start_date !== undefined || changes.due_date !== undefined) {
        const dates = withDuration({ start_date: changes.start_date === undefined ? current.start_date : changes.start_date, due_date: changes.due_date === undefined ? current.due_date : changes.due_date });
        if ("duration_days" in dates) changes = { ...changes, duration_days: dates.duration_days as number };
      }

      const fields = Object.keys(changes) as TaskField[];
      const updated = await db.query(
        `UPDATE public.tasks SET ${fields.map((field, index) => `${field} = $${index + 2}`).join(", ")}, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id, ...fields.map((field) => changes[field])],
      );
      if (changes.status !== undefined && changes.status !== current.status) {
        await db.query(
          `INSERT INTO public.activity_logs (user_id, action, entity_type, entity_id, entity_title, details)
           VALUES ($1, 'status', 'task', $2, $3, $4::jsonb)`,
          [userId, id, updated.rows[0].title, JSON.stringify({ from: current.status, to: changes.status })],
        );
      }
      return updated.rows[0];
    });
    return NextResponse.json({ task });
  } catch (error) {
    return failed(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_tasks");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const body = (await request.json()) as { id?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) return NextResponse.json({ error: "รหัสงานไม่ถูกต้อง" }, { status: 400 });
    const result = await queryNeon(`DELETE FROM public.tasks WHERE id = $1`, [id]);
    if (!result.rowCount) return NextResponse.json({ error: "ไม่พบงานนี้ อาจถูกลบไปแล้ว" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failed(error);
  }
}
