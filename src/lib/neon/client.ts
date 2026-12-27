const inFlightGetRequests = new Map<string, Promise<unknown>>();

export class NeonRequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "NeonRequestError";
    this.status = status;
  }
}

type NeonHooks = {
  /** เรียกหลังเขียนข้อมูลสำเร็จ */
  onWrite?: (input: string, body: unknown) => void;
  /** เรียกเมื่อ server บอกว่ายังไม่ได้เข้าสู่ระบบ */
  onSignedOut?: () => void;
};
let hooks: NeonHooks = {};
export function setNeonHooks(next: NeonHooks) {
  hooks = next;
}

/** เบราว์เซอร์แจ้งเน็ตหลุดเป็นภาษาอังกฤษ แปลงเป็นข้อความที่ผู้ใช้ทำต่อได้ */
async function send(input: string, init: RequestInit) {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new NeonRequestError("เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง", 0);
  }
}

async function executeNeonRequest<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await send(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  const payload = (await response.json().catch(() => null)) as
    | { error?: string }
    | T
    | null;
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && payload.error
        ? payload.error
        : `เชื่อมต่อระบบไม่สำเร็จ (${response.status})`;
    if (response.status === 401) hooks.onSignedOut?.();
    throw new NeonRequestError(message, response.status);
  }
  return payload as T;
}

export function neonRequest<T>(input: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  if (method !== "GET") {
    return executeNeonRequest<T>(input, init).then((result) => {
      // คำขออ่านที่เริ่มก่อนการเขียนได้ข้อมูลเก่า ห้ามใช้ต่อ
      inFlightGetRequests.clear();
      hooks.onWrite?.(input, init?.body);
      return result;
    });
  }
  if (init?.signal) return executeNeonRequest<T>(input, init);

  const existing = inFlightGetRequests.get(input) as Promise<T> | undefined;
  if (existing) return existing;

  const request = executeNeonRequest<T>(input, init).finally(() => {
    if (inFlightGetRequests.get(input) === request) {
      inFlightGetRequests.delete(input);
    }
  });
  inFlightGetRequests.set(input, request);
  return request;
}
