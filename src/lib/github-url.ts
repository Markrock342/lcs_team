/** ชื่อ "เจ้าของ/repo" จากลิงก์ GitHub หรือชื่อสั้น คืน null เมื่อไม่ใช่ */
export function parseGitHubRepository(value: string | null | undefined) {
  if (!value) return null;
  const trimmed = value.trim().replace(/\/+$/, "").replace(/\.git$/i, "");

  const shorthand = trimmed.match(/^([A-Za-z0-9_-]+)\/([A-Za-z0-9_.-]+)$/);
  if (shorthand) return `${shorthand[1]}/${shorthand[2]}`;

  try {
    const url = new URL(/^https?:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!/^(www\.)?github\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    const name = parts[1].replace(/\.git$/i, "");
    if (!/^[A-Za-z0-9_.-]+$/.test(parts[0]) || !/^[A-Za-z0-9_.-]+$/.test(name)) return null;
    return `${parts[0]}/${name}`;
  } catch {
    return null;
  }
}
