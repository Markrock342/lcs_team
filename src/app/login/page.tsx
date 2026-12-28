"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/auth-errors";
import { Eye, EyeOff } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { EntryFrame } from "@/components/EntryFrame";
import { FormError } from "@/components/form-ui";
import { TEAM } from "@/lib/constants";
import { getAuthCallbackUrl } from "@/lib/env";

const supabaseConfigured =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
  !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() &&
  !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("your-project") &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== "your-anon-key";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    let supabase;
    try {
      supabase = createClient();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ยังไม่ได้ตั้งค่า Supabase"
      );
      setLoading(false);
      return;
    }

    try {
      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (authError) {
          setError(getAuthErrorMessage(authError));
          setLoading(false);
          return;
        }
      } else {
        const username = email.split("@")[0].toLowerCase();
        const teamMember = TEAM.members.find((m) => m.username === username);
        const { data, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: getAuthCallbackUrl(),
            data: {
              username,
              display_name: teamMember?.displayName ?? username,
              ...(teamMember ? { role: teamMember.role } : {}),
            },
          },
        });

        if (authError) {
          setError(getAuthErrorMessage(authError));
          setLoading(false);
          return;
        }

        if (data.user && !data.session) {
          setSuccess(
            "สมัครแล้ว เปิดอีเมลเพื่อยืนยันบัญชี แล้วกลับมาเข้าสู่ระบบ"
          );
          setLoading(false);
          return;
        }
      }

      const authorizationId = new URLSearchParams(window.location.search).get("authorization_id");
      router.push(
        authorizationId
          ? `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`
          : "/today",
      );
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch";
      setError(
        getAuthErrorMessage({
          name: "AuthRetryableFetchError",
          message,
        })
      );
      setLoading(false);
    }
  }

  return (
    <EntryFrame>
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-5">
        <h1 className="text-2xl font-semibold">{mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}</h1>
        {!supabaseConfigured && (
          <p className="rounded-lg bg-(--status-amber-bg) p-4 text-sm text-(--status-amber-fg) wrap-anywhere" role="status">
            เพิ่ม <code>NEXT_PUBLIC_SUPABASE_URL</code> และ <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> ใน Vercel แล้ว Redeploy
          </p>
        )}
        <FormError message={error} />
        {success && <p className="rounded-lg bg-(--status-green-bg) p-4 text-sm text-(--status-green-fg)" role="status">{success}</p>}

        <Input label="อีเมล" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@email.com" className="lg:min-h-11" required />
        <div className="relative">
          <Input
            label="รหัสผ่าน"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-12 lg:min-h-11"
            required
            minLength={6}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute bottom-0 right-0 flex size-11 items-center justify-center rounded-lg text-muted hover:text-foreground"
            aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        <Button type="submit" loading={loading} className="min-h-12 w-full text-base">{mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}</Button>
        <p className="text-sm text-muted">
          {mode === "login" ? "ยังไม่มีบัญชี" : "มีบัญชีแล้ว"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError("");
              setSuccess("");
            }}
            className="min-h-11 px-1 font-semibold text-accent hover:underline"
          >
            {mode === "login" ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}
          </button>
        </p>
      </form>
    </EntryFrame>
  );
}
