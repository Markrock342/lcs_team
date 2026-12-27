import { NextResponse } from "next/server";
import { requireNeonPermission } from "@/lib/neon/auth";
import { generateGeminiText } from "@/lib/gemini";
import { assistPrompt, type AssistMode } from "@/lib/sales-playbook";

const MODES: AssistMode[] = ["email", "call", "summary", "next_action"];

export async function POST(request: Request) {
  const auth = await requireNeonPermission("manage_clients");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await request.json()) as {
    mode?: AssistMode;
    context?: string;
    extra?: string;
  };

  if (!body.mode || !MODES.includes(body.mode) || !body.context?.trim()) {
    return NextResponse.json({ error: "ข้อมูลไม่ครบ" }, { status: 400 });
  }

  try {
    const text = await generateGeminiText(
      assistPrompt(body.mode, body.context, body.extra),
      { maxOutputTokens: 8192 }
    );
    return NextResponse.json({ text, model: "gemini-3.7-flash" });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "เรียก AI ไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
