import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

/** ต้องสั้นกว่าเพดานของ Vercel เพื่อให้ fallback ไป login ก่อนเกิด 504 */
const AUTH_FETCH_TIMEOUT_MS = 2500;

const PROTECTED_PREFIXES = [
  "/today",
  "/dashboard",
  "/clients",
  "/sales",
  "/tasks",
  "/schedule",
  "/chat",
  "/code",
  "/assistant",
  "/finance",
  "/invoices",
  "/payouts",
  "/activity",
  "/notifications",
  "/settings",
  "/team",
  "/templates",
  "/more",
  "/press",
  "/search",
  "/time-reports",
  "/oauth/consent",
  "/mcp/approve",
];

const PUBLIC_PREFIXES = ["/login", "/portal", "/auth", "/sw.js", "/manifest.json", "/clear-sw.html"];

function isProtected(pathname: string) {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function isPublic(pathname: string) {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function hasAuthCookie(request: NextRequest) {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.includes("-auth-token") && Boolean(cookie.value));
}

function redirectTo(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.redirect(url);
}

export async function updateSession(request: NextRequest) {
  const env = getSupabaseEnv();
  const pathname = request.nextUrl.pathname;

  // หน้า setup ถูกลบแล้ว — redirect เก่าไป login
  if (pathname === "/setup" || pathname.startsWith("/setup/")) {
    return redirectTo(request, "/login");
  }

  // API / หน้า public ไม่ต้องรอ Auth — กัน MIDDLEWARE_INVOCATION_TIMEOUT
  if (pathname.startsWith("/api/") || isPublic(pathname)) {
    return NextResponse.next();
  }

  if (!env || !hasAuthCookie(request)) {
    if (pathname === "/" || isProtected(pathname)) {
      return redirectTo(request, "/login");
    }
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.key, {
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.timeout(AUTH_FETCH_TIMEOUT_MS),
        }),
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // อ่าน session จาก cookie ไม่ยิงเครือข่ายทุกหน้า (ต่ออายุให้เองเมื่อใกล้หมด)
  // ใช้แค่ตัดสินว่าจะพาไปหน้าไหน — layout และทุก API ยืนยันตัวตนจริงกับ Supabase อีกชั้น
  let user = null;
  try {
    const { data } = await supabase.auth.getSession();
    user = data.session ? data.session.access_token : null;
  } catch {
    // Auth ช้าหรือหลุด — ส่งไป login แทนการค้างจน Vercel ตัด 504
    if (pathname === "/" || isProtected(pathname)) {
      return redirectTo(request, "/login");
    }
    return supabaseResponse;
  }

  if (!user && isProtected(pathname)) {
    return redirectTo(request, "/login");
  }

  if (pathname === "/") {
    return redirectTo(request, user ? "/today" : "/login");
  }

  return supabaseResponse;
}
