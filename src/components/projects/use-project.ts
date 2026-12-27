"use client";

import { useRole } from "@/components/RoleProvider";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { useData } from "@/lib/data/use-data";
import { neonRequest } from "@/lib/neon/client";
import type { ActivityLog, ClientFile, Invoice, PortalComment, PortalTaskFeedback } from "@/lib/extras-types";
import type { Client } from "@/lib/types";

export type Project = Client & { portal_enabled?: boolean; portal_token?: string | null };
export type ProjectChanges = Partial<Record<keyof Client, string | number | null>>;
type ProjectData = {
  client: Project;
  activities: ActivityLog[];
  invoices: Invoice[];
  files: ClientFile[];
  portalComments: PortalComment[];
  portalFeedback: (PortalTaskFeedback & { task_title: string | null })[];
};

export function useProject(id: string) {
  const { can, isAdmin } = useRole();
  const { toast } = useActionFeedback();
  const { data, error, loading, reload, patch } = useData<ProjectData>(`/api/neon/clients/${encodeURIComponent(id)}`);

  /** เปลี่ยนบนจอทันที แล้วคืนค่าเดิมเมื่อ server ไม่รับ */
  async function save(changes: ProjectChanges, seen: ProjectChanges = {}): Promise<boolean> {
    if (!data) return false;
    const expected = Object.fromEntries(Object.keys(changes).map((field) => [field, field in seen ? seen[field as keyof Client] : data.client[field as keyof Client]]));
    void patch((current) => ({ ...current, client: { ...current.client, ...changes } as Project }));
    try {
      const { client } = await neonRequest<{ client: Project }>("/api/neon/clients", { method: "PATCH", body: JSON.stringify({ id, ...changes, expected }) });
      // server อาจปรับรูปแบบค่า เช่น เติม https:// จึงใช้ค่าที่บันทึกจริง
      const stored = Object.fromEntries(Object.keys(changes).map((field) => [field, client[field as keyof Client]]));
      void patch((current) => ({ ...current, client: { ...current.client, ...stored } as Project }));
      return true;
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "บันทึกโปรเจกต์ไม่สำเร็จ ลองอีกครั้ง");
      const before = Object.fromEntries(Object.keys(changes).map((field) => [field, data.client[field as keyof Client]]));
      void patch((current) => ({ ...current, client: { ...current.client, ...before } as Project }));
      await reload().catch(() => undefined);
      return false;
    }
  }

  return { data, error, loading, reload, save, canEdit: can("manage_clients"), isAdmin };
}

export type ProjectApi = ReturnType<typeof useProject>;
export type ProjectPart = { data: ProjectData; api: ProjectApi };
