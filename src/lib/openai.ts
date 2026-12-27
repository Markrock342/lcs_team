const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const DEFAULT_MODEL = "gpt-5.4-mini";

type OpenAIResponsePayload = {
  id?: string;
  model?: string;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
  error?: { message?: string };
  usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
};

/** ข้อความที่แสดงให้ผู้ใช้เห็นได้ */
export class AssistantError extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}

export type AssistantTurn = { role: "user" | "assistant"; content: string };

export function getOpenAIConfig() {
  return {
    key: process.env.OPENAI_API_KEY?.trim() || "",
    model: process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL,
  };
}

function outputText(payload: OpenAIResponsePayload) {
  return (
    payload.output
      ?.flatMap((item) => item.content ?? [])
      .filter((item) => item.type === "output_text")
      .map((item) => item.text ?? "")
      .join("")
      .trim() ?? ""
  );
}

export async function createOpenAIResponse(
  turns: AssistantTurn[],
  options: { instructions: string; maxOutputTokens?: number },
) {
  const { key, model } = getOpenAIConfig();
  if (!key) throw new AssistantError("ผู้ช่วยยังไม่พร้อมใช้ แจ้งแอดมินให้ตั้งค่า AI ก่อน", 503);

  const response = await fetch(OPENAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      store: false,
      instructions: options.instructions,
      input: turns.map((turn) => ({ role: turn.role, content: turn.content })),
      max_output_tokens: options.maxOutputTokens ?? 4096,
    }),
    signal: AbortSignal.timeout(55_000),
  }).catch((cause) => {
    console.error("[openai]", cause);
    throw new AssistantError("AI ตอบช้าเกินไปหรือเชื่อมต่อไม่ได้ ลองถามอีกครั้ง หรือถามให้สั้นลง", 504);
  });

  const payload = (await response.json().catch(() => ({}))) as OpenAIResponsePayload;
  if (!response.ok) {
    console.error("[openai]", response.status, payload.error?.message);
    if (response.status === 429) throw new AssistantError("มีการใช้ AI มากเกินไปในช่วงนี้ รอสักครู่แล้วลองอีกครั้ง", 503);
    if (response.status === 401 || response.status === 403) throw new AssistantError("ผู้ช่วยยังใช้ไม่ได้ แจ้งแอดมินให้ตรวจการตั้งค่า AI", 503);
    throw new AssistantError("AI ตอบไม่สำเร็จ ลองอีกครั้ง");
  }

  const text = outputText(payload);
  if (!text) throw new AssistantError("AI ไม่ได้ส่งคำตอบกลับมา ลองถามอีกครั้ง");
  return {
    id: payload.id ?? null,
    text,
    model: payload.model || model,
    usage: payload.usage ?? null,
  };
}
