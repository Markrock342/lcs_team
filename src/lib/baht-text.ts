const DIGIT = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACE = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

/** จำนวนเต็มเป็นคำอ่าน กลุ่มละหกหลักต่อด้วย "ล้าน" */
function read(n: number, tail = false): string {
  if (n >= 1_000_000) return `${read(Math.floor(n / 1_000_000))}ล้าน${read(n % 1_000_000, true)}`;
  const digits = String(n).split("").map(Number);
  return digits.map((digit, index) => {
    const place = digits.length - 1 - index;
    if (!digit) return "";
    if (place === 1 && digit === 1) return "สิบ";
    if (place === 1 && digit === 2) return "ยี่สิบ";
    if (place === 0 && digit === 1 && (n > 10 || tail)) return "เอ็ด";
    return DIGIT[digit] + PLACE[place];
  }).join("");
}

/** จำนวนเงินเป็นตัวอักษรไทย เช่น 2,600.50 → สองพันหกร้อยบาทห้าสิบสตางค์ */
export function bahtToText(amount: number): string {
  const satang = Math.round(Math.abs(amount) * 100);
  const baht = Math.floor(satang / 100);
  const rest = satang % 100;
  if (!satang) return "ศูนย์บาทถ้วน";
  return `${baht ? `${read(baht)}บาท` : ""}${rest ? `${read(rest)}สตางค์` : "ถ้วน"}`;
}
