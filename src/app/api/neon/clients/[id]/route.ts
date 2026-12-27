import { NextResponse } from "next/server";
import { getNeonAuthContext } from "@/lib/neon/auth";
import { queryNeon } from "@/lib/neon/server";
import { hidePortalToken, profileJson } from "@/lib/neon/columns";
import { hasPermission } from "@/lib/permissions";
import { normalizePgClient, normalizePgInvoice } from "@/lib/neon/normalize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: unknown, status = 500) {
  console.error("[neon/clients/:id]", error);
  return NextResponse.json({ error: "โหลดข้อมูลโปรเจกต์ไม่สำเร็จ" }, { status });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    const role = auth.context.profile.role;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "รหัสโปรเจกต์ไม่ถูกต้อง" }, { status: 400 });
    }

    const [clientResult, activityResult, invoiceResult, fileResult, portalResult, feedbackResult] = await Promise.all([
      queryNeon(`SELECT * FROM public.clients WHERE id = $1 LIMIT 1`, [id]),
      queryNeon(
        `SELECT
           a.*,
           ${profileJson("p")} AS "user"
         FROM public.activity_logs a
         LEFT JOIN public.profiles p ON p.id = a.user_id
         WHERE a.entity_id = $1
            OR (a.entity_type = 'task' AND a.entity_id IN (
              SELECT id FROM public.tasks WHERE client_id = $1
            ))
         ORDER BY a.created_at DESC
         LIMIT 60`,
        [id]
      ),
      hasPermission(role, "manage_invoices")
        ? queryNeon(
            `SELECT * FROM public.invoices WHERE client_id = $1 ORDER BY updated_at DESC NULLS LAST`,
            [id]
          )
        : Promise.resolve({ rows: [] }),
      queryNeon(
        `SELECT * FROM public.client_files WHERE client_id = $1 ORDER BY created_at DESC`,
        [id]
      ),
      queryNeon(
        `SELECT author_name, content, created_at
         FROM public.portal_comments WHERE client_id = $1
         ORDER BY created_at DESC LIMIT 50`,
        [id]
      ),
      queryNeon(
        `SELECT f.task_id, f.author_name, f.status, f.comment, f.created_at, t.title AS task_title
         FROM public.portal_task_feedback f
         LEFT JOIN public.tasks t ON t.id = f.task_id
         WHERE f.client_id = $1
         ORDER BY f.created_at DESC LIMIT 50`,
        [id]
      ),
    ]);

    const client = clientResult.rows[0];
    if (!client) return NextResponse.json({ error: "ไม่พบโปรเจกต์นี้" }, { status: 404 });
    return NextResponse.json({
      client: hidePortalToken(normalizePgClient(client), role),
      activities: activityResult.rows,
      invoices: invoiceResult.rows.map(normalizePgInvoice),
      files: fileResult.rows,
      portalComments: portalResult.rows,
      portalFeedback: feedbackResult.rows,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
