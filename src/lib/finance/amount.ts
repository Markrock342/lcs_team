/** คิดเงินเป็นสตางค์ (จำนวนเต็ม) เพื่อไม่ให้ทศนิยมคลาด แล้วค่อยแปลงกลับเป็นบาท */
export const toSatang = (baht: number) => Math.round(baht * 100);
export const toBaht = (satang: number) => satang / 100;

/** ยอดสูงสุดที่คอลัมน์เงินใน DB เก็บได้ */
export const MAX_BAHT = 9_999_999_999.99;

export const sumBaht = (values: number[]) => toBaht(values.reduce((sum, value) => sum + toSatang(value), 0));

type Line = { quantity: number; unitPrice: number };
export const linesTotal = (lines: Line[]) => sumBaht(lines.map((line) => line.quantity * line.unitPrice));

/** VAT ของเงินงวดนี้ คิดจากยอดสะสม รวมทุกงวดแล้วได้เท่า VAT ทั้งใบพอดี */
export function vatOfPayment(vat: number, total: number, paidBefore: number, paidAfter: number) {
  if (total <= 0 || vat <= 0) return 0;
  const upTo = (paid: number) => Math.round((toSatang(vat) * Math.min(toSatang(paid), toSatang(total))) / toSatang(total));
  return toBaht(upTo(paidAfter) - upTo(paidBefore));
}
