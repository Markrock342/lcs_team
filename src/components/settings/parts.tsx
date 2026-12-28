import { Card, CardHeader } from "@/components/ui";

const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

/** แผ่นหนึ่งเรื่องในหน้าตั้งค่า */
export function Panel({ title, description, action, children, className = "p-4" }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={`overflow-clip ${BLEED}`}>
      <CardHeader title={title} description={description} action={action} />
      <div className={className}>{children}</div>
    </Card>
  );
}

/** แถวหนึ่งค่าตั้ง: ชื่อกับคำอธิบายซ้าย ตัวควบคุมขวา */
export function Setting({ title, note, children }: { title: string; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0"><p className="font-medium">{title}</p>{note && <p className="text-sm text-muted">{note}</p>}</div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}
