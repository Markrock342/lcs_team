"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Check, Code2, FolderKanban, MessageSquareText, ShieldCheck, Users } from "lucide-react";
import { EntryFrame } from "@/components/EntryFrame";
import { FormError } from "@/components/form-ui";
import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

type AuthorizationDetails = {
  authorization_id: string;
  redirect_uri: string;
  client: { id: string; name: string; uri: string; logo_uri: string };
  user: { id: string; email: string };
  scope: string;
};

const SCOPE_LABELS: Record<string, string> = {
  openid: "ยืนยันตัวตนบัญชี LCS",
  profile: "อ่านชื่อและบทบาทในทีม",
  email: "อ่านอีเมลสำหรับระบุบัญชี",
};

const ABILITIES = [
  { icon: FolderKanban, text: "อ่านโปรเจกต์และงานที่เกี่ยวข้องกับบัญชีคุณ" },
  { icon: MessageSquareText, text: "อ่านข้อความในห้องแชทที่คุณมีสิทธิ์เข้าถึง" },
  { icon: Code2, text: "อ่านโค้ดจาก repository ที่ทีมอนุญาต" },
  { icon: Bot, text: "ถ้าเปิดใช้เลขาคิม ส่งข้อความได้ทันทีเมื่อคุณสั่ง เฉพาะในห้องที่แอดมินอนุญาตไว้" },
  { icon: ShieldCheck, text: "แอดมินและ PM สร้างงานได้เมื่อยืนยันงานนั้น และมีประวัติบันทึกไว้" },
  { icon: Users, text: "แอดมิน PM และเซลส์ เพิ่มหรือแก้ลูกค้าและโปรเจกต์ได้ถ้าระบบเปิดใช้ หลังคุณอนุมัติรายการนั้นบนเว็บนี้" },
];

export default function OAuthConsentPage() {
  const router = useRouter();
  const [details, setDetails] = useState<AuthorizationDetails | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(null);

  useEffect(() => {
    async function load() {
      const authorizationId = new URLSearchParams(window.location.search).get("authorization_id");
      if (!authorizationId) {
        setError("ไม่พบรหัสคำขอเชื่อมต่อ กรุณาเริ่มเชื่อมจาก ChatGPT อีกครั้ง");
        setLoading(false);
        return;
      }

      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        router.replace(`/login?authorization_id=${encodeURIComponent(authorizationId)}`);
        return;
      }

      const { data, error: authError } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
      if (authError || !data) {
        setError(authError?.message || "โหลดรายละเอียดการเชื่อมต่อไม่สำเร็จ");
        setLoading(false);
        return;
      }
      if ("redirect_url" in data) {
        window.location.assign(data.redirect_url);
        return;
      }
      setDetails(data as AuthorizationDetails);
      setLoading(false);
    }
    void load();
  }, [router]);

  async function decide(action: "approve" | "deny") {
    if (!details) return;
    setSubmitting(action);
    setError("");
    const supabase = createClient();
    const result = action === "approve"
      ? await supabase.auth.oauth.approveAuthorization(details.authorization_id, { skipBrowserRedirect: true })
      : await supabase.auth.oauth.denyAuthorization(details.authorization_id, { skipBrowserRedirect: true });
    if (result.error || !result.data?.redirect_url) {
      setError(result.error?.message || "บันทึกการอนุญาตไม่สำเร็จ กรุณาลองใหม่");
      setSubmitting(null);
      return;
    }
    window.location.assign(result.data.redirect_url);
  }

  return (
    <EntryFrame>
      <section className="w-full max-w-lg" aria-busy={loading}>
        <h1 className="text-2xl font-semibold">{details?.client.name || "ChatGPT"} ขอเชื่อมกับ LCS Team</h1>
        {details?.user.email && <p className="mt-1 truncate text-muted">ใช้บัญชี {details.user.email}</p>}

        {loading ? <p className="py-10 text-muted" role="status">กำลังตรวจคำขอเชื่อมต่อ</p>
          : error ? (
            <div className="mt-6 space-y-4">
              <FormError message={error} />
              <Button variant="secondary" onClick={() => window.location.reload()}>ลองใหม่</Button>
            </div>
          ) : details ? (
            <div className="mt-6 space-y-6">
              <div>
                <h2 className="font-semibold">สิ่งที่ทำได้เมื่ออนุญาต</h2>
                <ul className="mt-2 divide-y divide-border border-y border-border">
                  {ABILITIES.map(({ icon: Icon, text }) => <li key={text} className="flex items-center gap-3 py-2"><Icon size={19} aria-hidden className="shrink-0 text-accent" />{text}</li>)}
                </ul>
              </div>
              <div>
                <h2 className="font-semibold">ข้อมูลบัญชีที่ขอ</h2>
                <ul className="mt-2 space-y-1.5 text-muted">
                  {details.scope.split(/\s+/).filter(Boolean).map((scope) => <li key={scope} className="flex items-center gap-2"><Check size={16} aria-hidden className="shrink-0 text-(--status-green-fg)" />{SCOPE_LABELS[scope] ?? scope}</li>)}
                </ul>
              </div>
              <p className="rounded-lg bg-(--status-amber-bg) p-4 text-sm text-(--status-amber-fg)">แก้หรือลบงาน แก้โค้ด merge และ deploy ไม่ได้ ยกเลิกสิทธิ์ภายหลังได้จาก Supabase Auth grants</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Button className="min-h-12" loading={submitting === "approve"} disabled={Boolean(submitting)} onClick={() => void decide("approve")}>อนุญาตให้เชื่อม</Button>
                <Button className="min-h-12" variant="secondary" loading={submitting === "deny"} disabled={Boolean(submitting)} onClick={() => void decide("deny")}>ไม่อนุญาต</Button>
              </div>
            </div>
          ) : null}
      </section>
    </EntryFrame>
  );
}
