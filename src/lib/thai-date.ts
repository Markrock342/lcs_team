const THAI_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" });

/** วันที่ตามเวลาไทยในรูป YYYY-MM-DD ไม่ขึ้นกับเขตเวลาของเครื่องหรือ server */
export function thaiDay(at: Date = new Date()): string {
  return THAI_DAY.format(at);
}

/** เลื่อนวันแบบปฏิทิน */
export function shiftDay(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const SHORT = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", day: "numeric", month: "short" });
const SHORT_YEAR = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", day: "numeric", month: "short", year: "2-digit" });

/** 5 ม.ค. (ปีเดียวกัน) หรือ 5 ม.ค. 70 */
export function shortDay(day: string, today: string = thaiDay()): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return (day.slice(0, 4) === today.slice(0, 4) ? SHORT : SHORT_YEAR).format(date);
}
