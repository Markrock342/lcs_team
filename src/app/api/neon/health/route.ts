import { NextResponse } from "next/server";
import { requireNeonPermission } from "@/lib/neon/auth";
import {
  getNeonHealthSnapshot,
  isNeonConfigured,
} from "@/lib/neon/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireNeonPermission("manage_team");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!isNeonConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error: "DATABASE_URL is not configured on this server",
      },
      { status: 503 }
    );
  }

  try {
    const snapshot = await getNeonHealthSnapshot();
    return NextResponse.json({ ok: true, snapshot });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Neon connection failed",
      },
      { status: 503 }
    );
  }
}
