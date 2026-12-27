export type TreeNode = { name: string; path: string; children: TreeNode[] | null };

/** รายการไฟล์แบบยาวเป็นโฟลเดอร์ซ้อน โฟลเดอร์อยู่บน เรียงตามชื่อ */
export function buildTree(paths: string[]): TreeNode[] {
  const root: TreeNode = { name: "", path: "", children: [] };
  const folders = new Map<string, TreeNode>([["", root]]);
  function folder(path: string): TreeNode {
    const known = folders.get(path);
    if (known) return known;
    const cut = path.lastIndexOf("/");
    const node: TreeNode = { name: path.slice(cut + 1), path, children: [] };
    folders.set(path, node);
    folder(cut < 0 ? "" : path.slice(0, cut)).children!.push(node);
    return node;
  }
  for (const path of paths) {
    const cut = path.lastIndexOf("/");
    folder(cut < 0 ? "" : path.slice(0, cut)).children!.push({ name: path.slice(cut + 1), path, children: null });
  }
  for (const node of folders.values()) node.children!.sort((a, b) => Number(b.children !== null) - Number(a.children !== null) || a.name.localeCompare(b.name));
  return root.children!;
}

/** เวลาที่ผ่านมาแบบอ่านง่าย */
export function timeAgo(value: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "เมื่อครู่";
  if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} ชั่วโมงที่แล้ว`;
  return `${Math.floor(minutes / 60 / 24)} วันที่แล้ว`;
}
