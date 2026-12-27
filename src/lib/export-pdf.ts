import type { AccountingTransaction } from "./extras-types";
import type { AccountingSummary } from "./finance";
import { LCS_COMPANY } from "./invoice-documents";
import { formatBaht } from "./money";

function sanitizeFilename(name: string): string {
  return name.replace(/[/\\?%*:|"<>]/g, "-").trim() || "document";
}

export function documentPdfFilename(docNumber?: string | null, fallback = "document"): string {
  return `${sanitizeFilename(docNumber || fallback)}.pdf`;
}

const COLORS = ["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "outline-color", "text-decoration-color", "-webkit-text-stroke-color"];

/** html2canvas อ่านสีแบบ oklch ของธีมไม่ได้ จึงแปลงเป็น rgb ในสำเนาก่อนจับภาพ */
function plainColors(copy: Document, element: HTMLElement) {
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const view = copy.defaultView;
  if (!pen || !view) return;
  const known = new Map<string, string>();
  const toRgb = (value: string) => {
    const found = known.get(value);
    if (found) return found;
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = value;
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    const rgb = `rgba(${r}, ${g}, ${b}, ${a / 255})`;
    known.set(value, rgb);
    return rgb;
  };
  const parents: HTMLElement[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) parents.push(node);
  for (const node of [...parents, element, ...element.querySelectorAll<HTMLElement>("*")]) {
    const style = view.getComputedStyle(node);
    const changes = COLORS.map((name) => [name, style.getPropertyValue(name)] as const).filter(([, value]) => value && !value.startsWith("rgb"));
    if (style.boxShadow !== "none") node.style.boxShadow = "none";
    for (const [name, value] of changes) node.style.setProperty(name, toRgb(value));
  }
}

async function captureElement(element: HTMLElement): Promise<HTMLCanvasElement> {
  // โหลดไลบรารีเฉพาะตอนกดบันทึก PDF
  const { default: html2canvas } = await import("html2canvas");
  // Tailwind ตั้ง img เป็น block ทำให้ html2canvas วัดเส้นฐานผิด ตัวหนังสือตกลงมาจนขาด
  const baseline = document.createElement("style");
  baseline.textContent = "body > div > img { display: inline !important }";
  document.head.append(baseline);
  try {
    return await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      onclone: plainColors,
      width: element.scrollWidth,
      height: element.scrollHeight,
      windowWidth: element.scrollWidth,
      windowHeight: element.scrollHeight,
    });
  } finally {
    baseline.remove();
  }
}

async function canvasToPdf(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const imgData = canvas.toDataURL("image/jpeg", 0.92);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgHeight = (canvas.height * pageWidth) / canvas.width;

  let offsetY = 0;
  pdf.addImage(imgData, "JPEG", 0, offsetY, pageWidth, imgHeight, undefined, "FAST");

  let remaining = imgHeight - pageHeight;
  // เศษไม่ถึง 2 มม. มาจากการปัดขนาด ไม่ต้องเพิ่มหน้าเปล่า
  while (remaining > 2) {
    offsetY -= pageHeight;
    pdf.addPage();
    pdf.addImage(imgData, "JPEG", 0, offsetY, pageWidth, imgHeight, undefined, "FAST");
    remaining -= pageHeight;
  }

  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

/** 210 มม. ที่ 96 dpi */
const A4_WIDTH = 794;

export async function exportDocumentPdf(
  rootId: string,
  filename: string
): Promise<void> {
  const root = document.getElementById(rootId);
  if (!root) throw new Error("ไม่พบเอกสารสำหรับ export");

  const scrollParent = root.closest("#document-print-area") as HTMLElement | null;
  const prevMaxHeight = scrollParent?.style.maxHeight ?? "";
  const prevOverflow = scrollParent?.style.overflow ?? "";

  if (scrollParent) {
    scrollParent.style.maxHeight = "none";
    scrollParent.style.overflow = "visible";
  }

  // แผ่นเอกสารถูกย่อบนจอเล็ก — จับภาพที่ขนาดจริงเสมอ เพื่อให้ PDF เหมือนกันทุกอุปกรณ์
  const scaler = root.closest<HTMLElement>(".doc-scaler");
  const prevZoom = scaler?.style.getPropertyValue("--doc-zoom") ?? "";
  scaler?.style.setProperty("--doc-zoom", "1");
  // จัดหน้าที่ความกว้าง A4 ไม่ใช่ความกว้างหน้าต่าง ใบสั้นจึงจบในหน้าเดียวเหมือนตอนพิมพ์
  const prevStyle = root.getAttribute("style");
  root.style.cssText += `;box-sizing:border-box;width:${A4_WIDTH}px;min-width:${A4_WIDTH}px;max-width:none`;

  try {
    const canvas = await captureElement(root);
    await canvasToPdf(canvas, filename);
  } finally {
    if (prevStyle === null) root.removeAttribute("style");
    else root.setAttribute("style", prevStyle);
    if (scaler) scaler.style.setProperty("--doc-zoom", prevZoom || "1");
    if (scrollParent) {
      scrollParent.style.maxHeight = prevMaxHeight;
      scrollParent.style.overflow = prevOverflow;
    }
  }
}

const ROWS_PER_PAGE = 24;
const PAGE = `box-sizing:border-box;width:${A4_WIDTH}px;min-height:1123px;padding:48px;background:#ffffff;color:#18181b;font:14px/1.5 var(--font-ibm-plex),system-ui,sans-serif`;

function piece(tag: string, style: string, text = "") {
  const node = document.createElement(tag);
  node.style.cssText = style;
  node.textContent = text;
  return node;
}

function reportRow(cells: string[], heading = false) {
  const row = piece("div", `display:grid;grid-template-columns:96px 1fr 190px 120px;gap:12px;padding:7px 0;border-bottom:1px solid #d4d4d8;${heading ? "font-weight:600" : ""}`);
  cells.forEach((text, index) => row.append(piece("span", `overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${index === 3 ? "text-align:right" : ""}`, text)));
  return row;
}

/** รายงานบัญชีเป็น PDF วาดจากหน้าเว็บเพื่อให้ตัวหนังสือไทยถูกต้อง */
export async function exportAccountingReportPdf(input: {
  periodLabel: string;
  summary: AccountingSummary;
  transactions: AccountingTransaction[];
}): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const { income, expense, net, fund, vatIn, vatOut } = input.summary;
  const baht = (value: number) => `${value < 0 ? "-" : ""}${formatBaht(Math.abs(value))}`;
  const pages = Math.max(1, Math.ceil(input.transactions.length / ROWS_PER_PAGE));
  const holder = piece("div", "position:fixed;left:-10000px;top:0");
  document.body.append(holder);
  try {
    for (let page = 0; page < pages; page += 1) {
      const sheet = piece("div", PAGE);
      sheet.append(piece("p", "margin:0 0 4px;font-size:20px;font-weight:600", `รายงานบัญชี ${input.periodLabel}`));
      sheet.append(piece("p", "margin:0 0 16px;color:#52525b", `${LCS_COMPANY.name} · ${input.transactions.length} รายการ · หน้า ${page + 1} จาก ${pages}`));
      if (page === 0) {
        sheet.append(piece("p", "margin:0", `เงินเข้า ${baht(income)} · เงินออก ${baht(expense)} · สุทธิ ${baht(net)}`));
        sheet.append(piece("p", "margin:0 0 16px", `กองกลาง ${baht(fund)} · VAT ขาย ${baht(vatIn)} · VAT ซื้อ ${baht(vatOut)}`));
      }
      sheet.append(reportRow(["วันที่", "รายการ", "หมวดและผู้เกี่ยวข้อง", "จำนวนเงิน"], true));
      for (const entry of input.transactions.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE)) {
        sheet.append(reportRow([
          entry.transaction_date.slice(0, 10),
          entry.description,
          [entry.category?.name, entry.client?.name ?? entry.member?.display_name].filter(Boolean).join(" · "),
          `${entry.type === "income" ? "+" : "-"}${formatBaht(entry.amount)}`,
        ]));
      }
      holder.replaceChildren(sheet);
      const canvas = await captureElement(sheet);
      if (page > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, (canvas.height * 210) / canvas.width, undefined, "FAST");
    }
  } finally {
    holder.remove();
  }
  pdf.save(documentPdfFilename(`บัญชี-${input.periodLabel}`));
}
