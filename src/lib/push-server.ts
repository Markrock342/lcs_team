import webpush from "web-push";

const PUSH_HOSTS = new Set(["fcm.googleapis.com", "android.googleapis.com", "jmt17.google.com"]);
const PUSH_HOST_SUFFIXES = [".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"];

/** ยอมส่งเฉพาะบริการ push ของเบราว์เซอร์จริง */
export function isPushServiceEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2_000) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username &&
      (PUSH_HOSTS.has(url.hostname) || PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix)));
  } catch {
    return false;
  }
}

export function getVapidKeys() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT ?? "mailto:team@limitcode.dev";
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

export async function sendPushToUser(
  subscriptions: { endpoint: string; p256dh: string; auth: string }[],
  payload: { title: string; body: string; link?: string }
) {
  const keys = getVapidKeys();
  if (!keys || subscriptions.length === 0) return { sent: 0, failed: subscriptions.length, configured: !!keys };

  webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);

  const data = JSON.stringify(payload);

  const results = await Promise.allSettled(
    subscriptions.filter((sub) => isPushServiceEndpoint(sub.endpoint)).map((sub) =>
      webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        data,
        { timeout: 10000 }
      )
    )
  );
  return { sent: results.filter((result) => result.status === "fulfilled").length,
    failed: subscriptions.length - results.filter((result) => result.status === "fulfilled").length, configured: true };
}
