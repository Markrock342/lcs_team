"use client";

import { thaiDay } from "@/lib/thai-date";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus,
  Phone,
  Mail,
  CalendarClock,
  ChevronDown,
  Handshake,
  Trash2,
  Upload,
  BookOpen,
} from "lucide-react";
import { neonRequest } from "@/lib/neon/client";
import {
  Card,
  Button,
  Modal,
  Input,
  Select,
  Textarea,
  EmptyState,
  ErrorState,
  Avatar,
  StatusStamp,
} from "@/components/ui";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { shortDay } from "@/lib/thai-date";
import { useRole } from "@/components/RoleProvider";
import {
  PROSPECT_STATUS_COLORS,
  PROSPECT_STATUS_LABELS,
  PROSPECT_STATUSES,
  SALES_STAGE_LABELS,
  SALES_STAGES,
} from "@/lib/constants";
import { logActivity } from "@/lib/activity";
import { PLAYBOOK } from "@/lib/sales-playbook";
import { createClientFromWonDeal } from "@/lib/workspace-automation";
import { ProspectImportWizard } from "@/components/workspace/ProspectImportWizard";
import { ProspectDrawer } from "@/components/workspace/ProspectDrawer";
import { SavedViewsBar } from "@/components/workspace/SavedViewsBar";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { readLastFilters, writeLastFilters } from "@/lib/saved-views";
import type { MappedProspect } from "@/lib/prospect-import";
import {
  DEFAULT_PROSPECT_CATEGORY,
  extraText,
  isBrokenProspectName,
  prospectCategory,
} from "@/lib/prospect-import";
import type {
  Client,
  Profile,
  ProspectStatus,
  SalesDeal,
  SalesProspect,
  SalesStage,
} from "@/lib/types";
import { formatBaht } from "@/lib/money";

const emptyDeal = {
  title: "",
  client_id: "",
  company: "",
  contact_name: "",
  contact_phone: "",
  contact_email: "",
  value: "",
  stage: "lead" as SalesStage,
  owner_id: "",
  notes: "",
  next_follow_up: "",
};

function money(value: number | null) {
  if (value == null) return "—";
  return formatBaht(value);
}

function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function priorityLabel(value: string) {
  const map: Record<string, string> = { HOT: "ด่วน", WARM: "อุ่น", COLD: "เย็น" };
  return map[value.toUpperCase()] ?? value;
}

function prospectRow(item: SalesProspect) {
  return {
    id: item.id,
    name: item.name,
    company: item.company,
    contact_name: item.contact_name,
    contact_phone: item.contact_phone,
    contact_email: item.contact_email,
    address: item.address,
    province: item.province,
    source: item.source,
    status: item.status,
    owner_id: item.owner_id,
    next_follow_up: item.next_follow_up,
    notes: item.notes,
    deal_id: item.deal_id,
    client_id: item.client_id,
    import_batch_id: item.import_batch_id,
    extra: item.extra,
    created_by: item.created_by,
    external_key: item.external_key,
  };
}

// มือถือแผ่นชิดขอบจอ
const SHEET = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";
const TABLE_HEAD = "border-b border-border bg-surface-soft px-4 py-1.5 text-sm text-muted";
const PROSPECT_COLUMNS_EDIT = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_7rem_minmax(0,1.2fr)_9rem_8rem] lg:gap-3";
const PROSPECT_COLUMNS_VIEW = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_7rem_minmax(0,1.2fr)] lg:gap-3";
const TODAY_COLUMNS = "lg:grid lg:grid-cols-[minmax(0,1fr)_12rem_6rem] lg:gap-4";
const CONTACT_LINK = "flex size-11 items-center justify-center rounded-lg text-accent hover:underline lg:size-auto lg:min-h-6 lg:max-w-full lg:justify-start";
const DELETE_BUTTON = "flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-lg text-muted hover:bg-(--status-red-bg) hover:text-(--status-red-fg) lg:size-8";

function toneFromClass(value: string) {
  return value.replace("status-", "") as "slate" | "blue" | "amber" | "violet" | "green" | "red";
}

function ProspectStamp({ item, priority }: { item: SalesProspect; priority: string }) {
  return (
    <StatusStamp
      label={priority ? priorityLabel(priority) : PROSPECT_STATUS_LABELS[item.status]}
      tone={priority.toUpperCase() === "HOT" ? "red" : toneFromClass(PROSPECT_STATUS_COLORS[item.status])}
    />
  );
}

type SalesView = "prospects" | "today" | "pipeline";
const salesView = (value: string | null | undefined): SalesView | null =>
  value === "prospects" || value === "today" || value === "pipeline" ? value : null;

function SalesPageInner() {
  const { can, profile } = useRole();
  const canEdit = can("manage_clients");
  const { toast, setSaving, confirm } = useActionFeedback();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [deals, setDeals] = useState<SalesDeal[]>([]);
  const [prospects, setProspects] = useState<SalesProspect[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [editing, setEditing] = useState<SalesDeal | null>(null);
  const [form, setForm] = useState(emptyDeal);
  const [saving, setFormSaving] = useState(false);
  const [mobileStage, setMobileStage] = useState<SalesStage | "all">("all");
  const [loadError, setLoadError] = useState("");
  // ค่าเริ่มต้องเท่ากันทั้ง server และเบราว์เซอร์ จึงอ่านตัวกรองที่จำไว้หลังหน้าขึ้นแล้ว
  const [view, setView] = useState<SalesView>(() => salesView(searchParams.get("view")) ?? "prospects");
  const [statusFilter, setStatusFilter] = useState<ProspectStatus | "all">("all");
  const [restored, setRestored] = useState(false);
  const [openProspect, setOpenProspect] = useState<SalesProspect | null>(null);
  const [categoryFilter, setCategoryFilter] = useState(DEFAULT_PROSPECT_CATEGORY);
  const [regionFilter, setRegionFilter] = useState<string | null>(null);
  const [provinceFilter, setProvinceFilter] = useState<string | null>(null);

  useEffect(() => {
    const nextView = searchParams.get("view");
    // URL drives the selected sales work view after client navigation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (nextView === "today" || nextView === "pipeline" || nextView === "prospects") setView(nextView);
    if (searchParams.get("import") === "1") setImportOpen(true);
    if (searchParams.get("create") === "deal") {
      setEditing(null);
      setForm({ ...emptyDeal, owner_id: profile?.id ?? "" });
      setModalOpen(true);
    }
  }, [searchParams, profile?.id]);

  useEffect(() => {
    const saved = readLastFilters("sales");
    const savedView = salesView(saved.view);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedView && !salesView(new URLSearchParams(window.location.search).get("view"))) setView(savedView);
    if (saved.status) setStatusFilter(saved.status as ProspectStatus | "all");
    setRestored(true);
  }, []);

  useEffect(() => {
    if (restored) writeLastFilters("sales", { view, status: statusFilter });
  }, [restored, view, statusFilter]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function fetchAll() {
    return Promise.all([
      neonRequest<{ deals: SalesDeal[]; prospects: SalesProspect[] }>("/api/neon/sales", { cache: "no-store" }),
      neonRequest<{ clients: Client[] }>("/api/neon/clients", { cache: "no-store" }),
      neonRequest<{ profiles: Profile[] }>("/api/neon/profiles", { cache: "no-store" }),
    ]);
  }

  async function load() {
    let data: Awaited<ReturnType<typeof fetchAll>>;
    try {
      data = await fetchAll();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "โหลดงานขายไม่สำเร็จ");
      setLoading(false);
      return;
    }
    const [salesData, clientData, profileData] = data;
    setDeals(salesData.deals ?? []);
    setClients(clientData.clients ?? []);
    setProfiles(profileData.profiles ?? []);
    setProspects(salesData.prospects ?? []);
    setLoadError("");
    setLoading(false);

    const openId = searchParams.get("open");
    if (openId) {
      const foundProspect = (salesData.prospects ?? []).find(
        (item) => item.id === openId
      );
      if (foundProspect) {
        setOpenProspect(foundProspect);
      } else {
        const foundDeal = (salesData.deals ?? []).find((item) => item.id === openId);
        if (foundDeal) openEdit(foundDeal);
      }
    }
  }

  function openCreate() {
    setEditing(null);
    setForm({
      ...emptyDeal,
      owner_id: profile?.id ?? "",
    });
    setModalOpen(true);
  }

  function openEdit(deal: SalesDeal) {
    setEditing(deal);
    setForm({
      title: deal.title,
      client_id: deal.client_id ?? "",
      company: deal.company ?? "",
      contact_name: deal.contact_name ?? "",
      contact_phone: deal.contact_phone ?? "",
      contact_email: deal.contact_email ?? "",
      value: deal.value != null ? String(deal.value) : "",
      stage: deal.stage,
      owner_id: deal.owner_id ?? "",
      notes: deal.notes ?? "",
      next_follow_up: deal.next_follow_up ?? "",
    });
    setModalOpen(true);
  }

  async function saveDeal() {
    if (!form.title.trim()) {
      toast("กรอกชื่อดีลก่อน");
      return;
    }
    setFormSaving(true);
    const payload = {
      title: form.title.trim(),
      client_id: form.client_id || null,
      company: form.company.trim() || null,
      contact_name: form.contact_name.trim() || null,
      contact_phone: form.contact_phone.trim() || null,
      contact_email: form.contact_email.trim() || null,
      value: form.value ? Number(form.value) : null,
      stage: form.stage,
      owner_id: form.owner_id || null,
      notes: form.notes.trim() || null,
      next_follow_up: form.next_follow_up || null,
      created_by: profile?.id ?? null,
    };

    let errorMessage = "";
    try {
      const result = await neonRequest<{ row: SalesDeal }>("/api/neon/sales", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({ resource: "deal", id: editing?.id, data: payload }),
      });
      await logActivity(editing ? "update" : "create", "sales_deal", result.row.id, form.title);
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : "บันทึกดีลไม่สำเร็จ";
    }

    setFormSaving(false);
    if (errorMessage) {
      toast(errorMessage);
      return;
    }
    setModalOpen(false);
    toast("บันทึกดีลแล้ว");
    await load();
  }

  async function moveDeal(deal: SalesDeal, stage: SalesStage) {
    if (!canEdit || deal.stage === stage) return;
    const previous = deal.stage;
    try {
      await neonRequest("/api/neon/sales", {
        method: "PATCH",
        body: JSON.stringify({ resource: "deal", id: deal.id, data: { stage } }),
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : "ย้ายสถานะไม่สำเร็จ");
      return;
    }
    setDeals((prev) => prev.map((item) => (item.id === deal.id ? { ...item, stage } : item)));
    await logActivity("update", "sales_deal", deal.id, deal.title, { stage });
    if (stage === "won") {
      const result = await createClientFromWonDeal({ ...deal, stage });
      if (result.error) toast(result.error);
    }
    toast(`ย้ายเป็น${SALES_STAGE_LABELS[stage]}`, async () => {
      await neonRequest("/api/neon/sales", {
        method: "PATCH",
        body: JSON.stringify({ resource: "deal", id: deal.id, data: { stage: previous } }),
      });
      await load();
    });
  }

  async function deleteDeal(deal: SalesDeal) {
    if (!canEdit) return;
    const ok = await confirm({
      title: "ลบดีล",
      message: `ลบดีล “${deal.title}” หรือไม่?`,
      confirmLabel: "ลบ",
      danger: true,
    });
    if (!ok) return;
    await neonRequest("/api/neon/sales", {
      method: "DELETE",
      body: JSON.stringify({ resource: "deal", id: deal.id }),
    });
    await logActivity("delete", "sales_deal", deal.id, deal.title);
    setDeals((prev) => prev.filter((item) => item.id !== deal.id));
    toast("ลบดีลแล้ว", async () => {
      await neonRequest("/api/neon/sales", {
        method: "POST",
        body: JSON.stringify({ resource: "deal", data: {
        id: deal.id,
        title: deal.title,
        client_id: deal.client_id,
        company: deal.company,
        contact_name: deal.contact_name,
        contact_phone: deal.contact_phone,
        contact_email: deal.contact_email,
        value: deal.value,
        stage: deal.stage,
        owner_id: deal.owner_id,
        notes: deal.notes,
        next_follow_up: deal.next_follow_up,
        } }),
      });
      await load();
    });
  }

  async function importProspects(
    rows: MappedProspect[],
    ownerId: string | null,
    options: { category: string; replaceBroken: boolean }
  ) {
    setSaving(true);
    if (options.replaceBroken) {
      const brokenIds = prospects.filter((item) => isBrokenProspectName(item.name)).map((item) => item.id);
      if (brokenIds.length) {
        await neonRequest("/api/neon/sales", {
          method: "DELETE",
          body: JSON.stringify({ resource: "prospect", ids: brokenIds }),
        });
      }
    }
    const batch = new Date().toISOString();
    const seen = new Set(
      prospects
        .filter((item) => !options.replaceBroken || !isBrokenProspectName(item.name))
        .map((item) => item.external_key)
        .filter(Boolean) as string[]
    );
    const unique: MappedProspect[] = [];
    for (const row of rows) {
      if (seen.has(row.external_key)) continue;
      seen.add(row.external_key);
      unique.push(row);
    }
    if (!unique.length) {
      setSaving(false);
      return "ทุกรายชื่อซ้ำกับที่มีอยู่แล้ว";
    }
    try {
      await neonRequest("/api/neon/sales", {
        method: "POST",
        body: JSON.stringify({ resource: "prospect", data: unique.map((row) => ({
        name: row.name,
        company: row.company,
        contact_name: row.contact_name,
        contact_phone: row.contact_phone,
        contact_email: row.contact_email,
        address: row.address,
        province: row.province,
        notes: row.notes,
        extra: { ...row.extra, category: options.category },
        owner_id: ownerId,
        status: ownerId ? "assigned" : "new",
        source: "excel",
        import_batch_id: batch,
        external_key: row.external_key,
        })) }),
      });
    } catch (error) {
      setSaving(false);
      return error instanceof Error ? error.message : "นำเข้ารายชื่อไม่สำเร็จ";
    }
    setSaving(false);
    const skipped = rows.length - unique.length;
    toast(skipped ? `นำเข้า ${unique.length} รายชื่อ (ข้ามซ้ำ ${skipped})` : `นำเข้า ${unique.length} รายชื่อ`);
    setCategoryFilter(options.category);
    setRegionFilter(null);
    setProvinceFilter(null);
    await load();
    router.replace("/sales?view=prospects");
    return null;
  }

  async function assignProspect(item: SalesProspect, ownerId: string) {
    if (!canEdit) return;
    try {
      await neonRequest("/api/neon/sales", {
        method: "PATCH",
        body: JSON.stringify({ resource: "prospect", id: item.id, data: {
        owner_id: ownerId || null,
        status: ownerId && item.status === "new" ? "assigned" : item.status,
        } }),
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : "มอบหมายไม่สำเร็จ");
      return;
    }
    toast(ownerId ? "มอบหมายแล้ว" : "ยกเลิกการมอบหมายแล้ว");
    await load();
  }

  async function deleteProspect(item: SalesProspect, alreadyConfirmed = false) {
    if (!canEdit) return;
    if (!alreadyConfirmed) {
      const ok = await confirm({
        title: "ลบรายชื่อ",
        message: `ลบรายชื่อ “${item.name}” หรือไม่?`,
        confirmLabel: "ลบ",
        danger: true,
      });
      if (!ok) return;
    }
    setSaving(true);
    let deleteError = "";
    try {
      await neonRequest("/api/neon/sales", { method: "DELETE", body: JSON.stringify({ resource: "prospect", id: item.id }) });
    } catch (error) {
      deleteError = error instanceof Error ? error.message : "ลบรายชื่อไม่สำเร็จ";
    }
    setSaving(false);
    if (deleteError) {
      toast(deleteError);
      return;
    }
    if (openProspect?.id === item.id) setOpenProspect(null);
    setProspects((prev) => prev.filter((row) => row.id !== item.id));
    toast("ลบรายชื่อแล้ว", async () => {
      await neonRequest("/api/neon/sales", { method: "POST", body: JSON.stringify({ resource: "prospect", data: prospectRow(item) }) });
      await load();
    });
  }

  async function deleteBrokenProspects() {
    if (!canEdit) return;
    const broken = prospects.filter((item) => isBrokenProspectName(item.name));
    if (!broken.length) return;
    const ok = await confirm({
      title: "ลบรายการนำเข้าผิด",
      message: `ลบรายชื่อนำเข้าผิด ${broken.length} รายการ หรือไม่?`,
      confirmLabel: "ลบ",
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    let deleteError = "";
    try {
      await neonRequest("/api/neon/sales", {
        method: "DELETE",
        body: JSON.stringify({ resource: "prospect", ids: broken.map((item) => item.id) }),
      });
    } catch (error) {
      deleteError = error instanceof Error ? error.message : "ลบรายการไม่สำเร็จ";
    }
    setSaving(false);
    if (deleteError) {
      toast(deleteError);
      return;
    }
    const brokenIds = new Set(broken.map((item) => item.id));
    setProspects((prev) => prev.filter((item) => !brokenIds.has(item.id)));
    toast(`ลบรายการผิด ${broken.length} รายการแล้ว`, async () => {
      await neonRequest("/api/neon/sales", { method: "POST", body: JSON.stringify({ resource: "prospect", data: broken.map(prospectRow) }) });
      await load();
    });
  }

  const today = thaiDay();
  const followUps = useMemo(
    () =>
      [
        ...prospects.filter(
          (item) =>
            item.next_follow_up &&
            item.next_follow_up <= today &&
            item.status !== "converted" &&
            item.status !== "not_interested"
        ),
        ...deals.filter(
          (item) =>
            item.next_follow_up &&
            item.next_follow_up <= today &&
            item.stage !== "won" &&
            item.stage !== "lost"
        ),
      ].sort((a, b) => (a.next_follow_up ?? "").localeCompare(b.next_follow_up ?? "")),
    [prospects, deals, today]
  );
  const visibleProspects = prospects.filter(
    (item) => statusFilter === "all" || item.status === statusFilter
  );
  const brokenCount = prospects.filter((item) => isBrokenProspectName(item.name)).length;
  const categoryCounts = new Map<string, number>();
  for (const item of visibleProspects) {
    const category = prospectCategory(item.extra);
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
  }
  const activeCategory = categoryCounts.has(categoryFilter)
    ? categoryFilter
    : [...categoryCounts.keys()][0] ?? categoryFilter;
  const categorized = visibleProspects.filter(
    (item) => prospectCategory(item.extra) === activeCategory
  );
  const regionGroups = new Map<string, SalesProspect[]>();
  for (const item of categorized) {
    const region = extraText(item.extra, ["ภูมิภาค", "region"]) || "ไม่ระบุภาค";
    regionGroups.set(region, [...(regionGroups.get(region) ?? []), item]);
  }
  const regionProspects = regionFilter
    ? categorized.filter(
        (item) => (extraText(item.extra, ["ภูมิภาค", "region"]) || "ไม่ระบุภาค") === regionFilter
      )
    : categorized;
  const provinceGroups = new Map<string, SalesProspect[]>();
  for (const item of regionProspects) {
    const province = item.province?.trim() || "ไม่ระบุจังหวัด";
    provinceGroups.set(province, [...(provinceGroups.get(province) ?? []), item]);
  }
  const courtProspects = provinceFilter
    ? regionProspects.filter((item) => (item.province?.trim() || "ไม่ระบุจังหวัด") === provinceFilter)
    : [];
  const pipelineValue = deals.filter((d) => d.stage !== "lost").reduce((sum, d) => sum + (d.value ?? 0), 0);
  const openCount = deals.filter((d) => d.stage !== "won" && d.stage !== "lost").length;
  const wonCount = deals.filter((d) => d.stage === "won").length;

  const statusSelect = (
    <Select
      aria-label="กรองสถานะ"
      value={statusFilter}
      onChange={(e) => setStatusFilter(e.target.value as ProspectStatus | "all")}
    >
      <option value="all">ทุกสถานะ</option>
      {PROSPECT_STATUSES.map((status) => (
        <option key={status} value={status}>
          {PROSPECT_STATUS_LABELS[status]}
        </option>
      ))}
    </Select>
  );

  // ฟอร์มวาดหลังข้อมูลมาแล้ว ปุ่มที่เปิดฟอร์มจึงต้องรอด้วย
  const ready = canEdit && !loading && !(loadError && !prospects.length && !deals.length);
  const header = (
    <PageHeader
      title="แผนกขาย"
      description="รายชื่อเป้าหมาย การติดตาม และท่อขาย"
      tabs={
        <SegmentedTabs<typeof view>
          label="เลือกมุมมองงานขาย"
          active={view}
          onChange={setView}
          tabs={[
            { key: "prospects", label: "เป้าหมาย", count: loading ? undefined : prospects.length },
            { key: "today", label: "ตามวันนี้", count: loading ? undefined : followUps.length },
            { key: "pipeline", label: "ท่อขาย", count: loading ? undefined : deals.length },
          ]}
        />
      }
      // มือถือย้ายตัวกรองไปไว้ในแถบพับ เนื้อหาจะได้ไม่ถูกดันลง
      tools={view === "prospects" ? <div className="w-48">{statusSelect}</div> : undefined}
      toolsClosed
      more={ready ? [{ label: "คู่มือคุย", icon: <BookOpen size={17} />, onClick: () => setPlaybookOpen(true) }, { label: "นำเข้า Excel", icon: <Upload size={17} />, onClick: () => setImportOpen(true) }] : []}
      primary={ready && { label: "เพิ่มดีล", icon: <Plus size={20} />, onClick: openCreate }}
    />
  );

  if (loading) {
    return (
      <PageShell>
        {header}
        <ListSkeleton rows={8} label="กำลังโหลดงานขาย" />
      </PageShell>
    );
  }

  if (loadError && !prospects.length && !deals.length) {
    return (
      <PageShell>
        {header}
        <ErrorState title="โหลดงานขายไม่สำเร็จ" description={loadError} onRetry={() => void load()} />
      </PageShell>
    );
  }

  const columns = canEdit ? PROSPECT_COLUMNS_EDIT : PROSPECT_COLUMNS_VIEW;
  const groupRows = (heading: string, groups: Map<string, SalesProspect[]>, onPick: (key: string) => void) => (
    <>
      <div aria-hidden className={`flex justify-between gap-3 max-lg:hidden ${TABLE_HEAD}`}><span>{heading}</span><span>จำนวน</span></div>
      <ul className="divide-y divide-border">
        {[...groups.entries()]
          .sort((a, b) => a[0].localeCompare(b[0], "th"))
          .map(([key, items]) => (
            <li key={key}>
              <button type="button" onClick={() => onPick(key)} className="flex min-h-14 w-full touch-manipulation items-center justify-between gap-3 px-4 py-2 text-left hover:bg-card-hover active:bg-card-hover lg:min-h-12">
                <span className="min-w-0 truncate font-medium">{key}</span>
                <span className="shrink-0 text-sm tabular-nums text-muted">{items.length} สนาม</span>
              </button>
            </li>
          ))}
      </ul>
    </>
  );

  return (
    <PageShell>
      {header}

      <Card className={`overflow-clip max-lg:-mt-4 max-lg:border-t-0! ${SHEET}`}>
        <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1 px-4 py-3 text-sm">
          <div className="flex items-baseline gap-2">
            <dt className="text-muted">มูลค่าในท่อ</dt>
            <dd className="text-lg font-semibold tabular-nums">{money(pipelineValue)}</dd>
          </div>
          {[
            ["เป้าหมาย", prospects.filter((p) => p.status !== "converted").length],
            ["ต้องตามวันนี้", followUps.length],
            ["ดีลที่กำลังคุย", openCount],
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline gap-1.5">
              <dt className="text-muted">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <details className="group border-t border-border">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium hover:bg-card-hover lg:min-h-9 [&::-webkit-details-marker]:hidden">
            {view === "prospects" ? "ตัวกรองและมุมมอง" : view === "pipeline" ? "สถานะดีลและมุมมอง" : "มุมมองที่บันทึก"}
            <ChevronDown size={17} aria-hidden className="text-muted transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-3 px-4 py-3">
            {view === "prospects" && <div className="lg:hidden">{statusSelect}</div>}
            {view === "pipeline" && (
              <div className="xl:hidden">
                <Select label="ดูตามสถานะ" value={mobileStage} onChange={(e) => setMobileStage(e.target.value as SalesStage | "all")}>
                  <option value="all">ทุกสถานะ</option>
                  {SALES_STAGES.map((stage) => (
                    <option key={stage} value={stage}>{SALES_STAGE_LABELS[stage]}</option>
                  ))}
                </Select>
              </div>
            )}
            <SavedViewsBar
              page="sales"
              filters={{ view, status: statusFilter }}
              onApply={(filters) => {
                if (filters.view === "today" || filters.view === "pipeline" || filters.view === "prospects") {
                  setView(filters.view);
                }
                if (filters.status) setStatusFilter(filters.status as ProspectStatus | "all");
              }}
            />
          </div>
        </details>
      </Card>

      {loadError && <ErrorState description={loadError} onRetry={() => void load()} />}

      {view === "prospects" && (
        <>
          {brokenCount > 0 && canEdit && (
            <div className="rounded-2xl bg-(--status-amber-bg) p-4 text-(--status-amber-fg)">
              <p className="font-semibold">รายชื่อนำเข้าผิด {brokenCount} รายการ</p>
              <p className="mt-1 text-sm">
                ไฟล์มีแถวหัวเรื่องก่อนตาราง เลยอ่านเลขลำดับเป็นชื่อสนาม นำเข้าใหม่อีกครั้งได้เลย
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setImportOpen(true)}>
                  นำเข้าใหม่
                </Button>
                <Button variant="danger" onClick={() => void deleteBrokenProspects()}>
                  ลบรายการผิด
                </Button>
              </div>
            </div>
          )}
          {visibleProspects.length === 0 ? (
            <Card className={SHEET}>
              <EmptyState
                icon={<Handshake size={28} />}
                title="ยังไม่มีรายชื่อเป้าหมาย"
                description="นำเข้าไฟล์ Excel รายชื่อสนาม ระบบจะจัดหมวดและจังหวัดให้อัตโนมัติ"
                action={
                  canEdit ? (
                    <Button onClick={() => setImportOpen(true)}>
                      <Upload size={18} /> นำเข้า Excel
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <Card className={`overflow-clip ${SHEET}`}>
              <div className="flex gap-2 overflow-x-auto border-b border-border px-4 py-2">
                {[...categoryCounts.keys()].sort((a, b) => a.localeCompare(b, "th")).map((category) => (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={activeCategory === category}
                    onClick={() => {
                      setCategoryFilter(category);
                      setRegionFilter(null);
                      setProvinceFilter(null);
                    }}
                    className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 text-sm font-medium lg:min-h-8 ${
                      activeCategory === category
                        ? "bg-accent-soft text-accent"
                        : "text-muted hover:bg-card-hover hover:text-foreground"
                    }`}
                  >
                    {category} ({categoryCounts.get(category)})
                  </button>
                ))}
              </div>

              {!regionFilter && regionGroups.size > 1 &&
                groupRows("ภาค", regionGroups, (region) => {
                  setRegionFilter(region);
                  setProvinceFilter(null);
                })}

              {(regionFilter || regionGroups.size <= 1) && !provinceFilter && (
                <>
                  {regionFilter && (
                    <div className="border-b border-border px-2 py-1">
                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() => {
                          setRegionFilter(null);
                          setProvinceFilter(null);
                        }}
                      >
                        กลับไปเลือกภาค
                      </Button>
                    </div>
                  )}
                  {groupRows("จังหวัด", provinceGroups, setProvinceFilter)}
                </>
              )}

              {provinceFilter && (
                <>
                  <div className="border-b border-border px-2 py-1">
                    <Button variant="ghost" type="button" onClick={() => setProvinceFilter(null)}>
                      กลับไปเลือกจังหวัด
                    </Button>
                  </div>
                  <div aria-hidden className={`max-lg:hidden ${TABLE_HEAD} ${columns}`}>
                    <span>ชื่อสนาม</span><span>สถานะ</span><span>ติดต่อ</span>
                    {canEdit && <><span>ผู้รับผิดชอบ</span><span /></>}
                  </div>
                  <ul className="divide-y divide-border">
                    {courtProspects.map((item) => {
                      const priority = extraText(item.extra, ["Priority", "priority"]);
                      return (
                        <li key={item.id} className={`flex min-h-16 items-center gap-1 px-4 py-2 hover:bg-card-hover lg:min-h-14 ${columns}`}>
                          <button type="button" onClick={() => setOpenProspect(item)} className="min-h-11 min-w-0 flex-1 rounded-lg text-left">
                            <span className="block truncate font-medium">{item.name}</span>
                            <span className="flex items-center gap-2 text-sm text-muted">
                              <span className="shrink-0 lg:hidden">
                                <ProspectStamp item={item} priority={priority} />
                              </span>
                              <span className="truncate">
                                {item.owner?.display_name
                                  ? `มอบหมายแล้ว · ${item.owner.display_name}`
                                  : item.province || item.contact_name || item.company || "ยังไม่มีผู้ติดต่อ"}
                              </span>
                            </span>
                          </button>
                          <span className="max-lg:hidden">
                            <ProspectStamp item={item} priority={priority} />
                          </span>
                          <div className="flex shrink-0 items-center text-sm lg:min-w-0 lg:shrink lg:flex-col lg:items-start">
                            {item.contact_phone && (
                              <a href={telHref(item.contact_phone)} aria-label={`โทร ${item.contact_phone}`} className={CONTACT_LINK}>
                                <Phone size={16} aria-hidden className="lg:hidden" />
                                <span className="truncate max-lg:hidden">{item.contact_phone}</span>
                              </a>
                            )}
                            {item.contact_email && (
                              <a href={`mailto:${item.contact_email}`} aria-label={`ส่งอีเมลถึง ${item.contact_email}`} className={CONTACT_LINK}>
                                <Mail size={16} aria-hidden className="lg:hidden" />
                                <span className="truncate max-lg:hidden">{item.contact_email}</span>
                              </a>
                            )}
                          </div>
                          {canEdit && (
                            <>
                              <select
                                aria-label={`มอบหมาย ${item.name}`}
                                value={item.owner_id ?? ""}
                                onChange={(e) => void assignProspect(item, e.target.value)}
                                className="min-h-10 min-w-0 rounded-lg border border-control bg-card px-2 text-sm max-lg:hidden"
                              >
                                <option value="">ยังไม่กำหนด</option>
                                {profiles.map((profile) => (
                                  <option key={profile.id} value={profile.id}>
                                    {profile.display_name}
                                  </option>
                                ))}
                              </select>
                              <div className="flex items-center justify-end max-lg:hidden">
                                <Button variant="ghost" type="button" onClick={() => setOpenProspect(item)}>
                                  แก้ไข
                                </Button>
                                <button type="button" aria-label={`ลบ ${item.name}`} onClick={() => void deleteProspect(item)} className={DELETE_BUTTON}>
                                  <Trash2 size={16} aria-hidden />
                                </button>
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </Card>
          )}
        </>
      )}

      {view === "today" && (
        <Card className={`overflow-clip ${SHEET}`}>
          {followUps.length === 0 ? (
            <EmptyState icon={<CalendarClock size={28} />} title="วันนี้ยังไม่มีนัด" description="เมื่อบันทึกวันติดตาม รายการจะโชว์ที่นี่" />
          ) : (
            <>
              <div aria-hidden className={`max-lg:hidden ${TABLE_HEAD} ${TODAY_COLUMNS}`}><span>นัดที่ถึงกำหนด</span><span>วันนัด</span><span /></div>
              <ul className="divide-y divide-border">
                {followUps.map((item) => {
                  const isDeal = "stage" in item;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`flex min-h-16 w-full touch-manipulation items-center gap-3 px-4 py-2 text-left hover:bg-card-hover active:bg-card-hover lg:min-h-12 ${TODAY_COLUMNS}`}
                        onClick={() => {
                          if (isDeal) openEdit(item as SalesDeal);
                          else setOpenProspect(item as SalesProspect);
                        }}
                      >
                        <span className="min-w-0 flex-1 lg:contents">
                          <span className="block truncate font-medium">{"title" in item ? item.title : item.name}</span>
                          <span className="block text-sm tabular-nums text-muted">นัด {item.next_follow_up ? shortDay(item.next_follow_up.slice(0, 10)) : ""}</span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold text-accent lg:justify-self-end">ทำต่อ</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>
      )}

      {view === "pipeline" && (
        deals.length === 0 ? (
          <Card className={SHEET}>
            <EmptyState
              icon={<Handshake size={28} />}
              title="ยังไม่มีดีล"
              description="แปลงรายชื่อที่สนใจเป็นดีล หรือเพิ่มดีลใหม่"
              action={canEdit ? <Button onClick={openCreate}><Plus size={18} /> เพิ่มดีล</Button> : undefined}
            />
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-5 xl:gap-3">
              {SALES_STAGES.map((stage) => {
                const column = deals.filter((d) => d.stage === stage);
                const total = column.reduce((sum, d) => sum + (d.value ?? 0), 0);
                return (
                  <Card
                    key={stage}
                    className={`min-w-0 overflow-clip ${SHEET} ${mobileStage !== "all" && mobileStage !== stage || (mobileStage === "all" && !column.length) ? "hidden xl:block" : ""}`}
                    aria-label={`${SALES_STAGE_LABELS[stage]} ${column.length} ดีล`}
                  >
                    <header className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-border bg-surface-soft px-4 py-2 xl:px-3">
                      <h2 className="text-sm font-semibold">{SALES_STAGE_LABELS[stage]}</h2>
                      <p className="text-xs tabular-nums text-muted">{column.length} ดีล{total > 0 ? ` · ${money(total)}` : ""}</p>
                    </header>
                    <ul className="divide-y divide-border">
                      {column.map((deal) => (
                        <li key={deal.id} className="flex min-h-16 items-center gap-2 px-4 py-2 xl:block xl:space-y-2 xl:px-3 xl:py-3">
                          <button type="button" onClick={() => openEdit(deal)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left xl:w-full">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium xl:whitespace-normal">{deal.title}</span>
                              <span className="block truncate text-xs text-muted xl:whitespace-normal">
                                <span className="font-semibold tabular-nums text-foreground xl:block xl:text-base">{money(deal.value)}</span>
                                <span className="xl:block"><span className="xl:hidden"> · </span>{deal.client?.name ?? deal.company ?? "ยังไม่ผูกลูกค้า"}</span>
                                {deal.next_follow_up && <span className="xl:block"><span className="xl:hidden"> · </span>นัด {shortDay(deal.next_follow_up.slice(0, 10))}</span>}
                                {deal.contact_phone && <span className="xl:block"><span className="xl:hidden"> · </span>{deal.contact_phone}</span>}
                              </span>
                            </span>
                            {deal.owner && <span className="shrink-0 max-sm:hidden"><Avatar name={deal.owner.display_name} src={deal.owner.avatar_url} size="sm" /></span>}
                          </button>
                          {canEdit && (
                            <div className="flex shrink-0 items-center gap-1">
                              <select
                                aria-label={`ย้ายสถานะของดีล ${deal.title}`}
                                value={deal.stage}
                                onChange={(e) => void moveDeal(deal, e.target.value as SalesStage)}
                                className="min-h-11 w-28 min-w-0 rounded-lg border border-control bg-card px-2 text-sm lg:min-h-8 xl:w-auto xl:flex-1"
                              >
                                {SALES_STAGES.map((s) => <option key={s} value={s}>{SALES_STAGE_LABELS[s]}</option>)}
                              </select>
                              <button type="button" onClick={() => void deleteDeal(deal)} className={DELETE_BUTTON} aria-label={`ลบดีล ${deal.title}`}>
                                <Trash2 size={16} aria-hidden />
                              </button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}
            </div>
            <p className="text-sm text-muted">ปิดได้แล้ว {wonCount} ดีล</p>
          </>
        )
      )}

      <ProspectImportWizard
        open={importOpen}
        onClose={() => setImportOpen(false)}
        profiles={profiles}
        currentUserId={profile?.id}
        brokenCount={brokenCount}
        onImport={importProspects}
      />
      <ProspectDrawer
        prospect={openProspect}
        profiles={profiles}
        onClose={() => setOpenProspect(null)}
        onChanged={() => void load()}
        onDeleted={(item) => void deleteProspect(item, true)}
      />
      <Modal open={playbookOpen} onClose={() => setPlaybookOpen(false)} title="คู่มือคุยสนามแบด">
        <div className="space-y-3 text-sm">
          <p>{PLAYBOOK.intro}</p>
          <p className="font-semibold">คำถามคัดกรอง</p>
          <ul className="list-disc space-y-1 pl-5">
            {PLAYBOOK.qualify.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p>{PLAYBOOK.offer}</p>
        </div>
      </Modal>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} guard title={editing ? "แก้ดีล" : "เพิ่มดีล"}>
        <div className="space-y-3">
          <Input label="ชื่องาน / ดีล" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <Select
            label="ลูกค้าในระบบ"
            value={form.client_id}
            onChange={(e) => {
              const client = clients.find((c) => c.id === e.target.value);
              setForm({
                ...form,
                client_id: e.target.value,
                company: client?.company ?? form.company,
                contact_name: client?.contact_name ?? form.contact_name,
                contact_phone: client?.contact_phone ?? form.contact_phone,
                contact_email: client?.contact_email ?? form.contact_email,
              });
            }}
          >
            <option value="">ยังไม่ผูก</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="บริษัท" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            <Input label="ผู้ติดต่อ" value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="เบอร์โทร" type="tel" inputMode="tel" autoComplete="tel" value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
            <Input label="อีเมล" type="email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="มูลค่าโดยประมาณ" type="number" min="0" inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            <Input label="นัดติดตาม" type="date" value={form.next_follow_up} onChange={(e) => setForm({ ...form, next_follow_up: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select label="สถานะ" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as SalesStage })}>
              {SALES_STAGES.map((stage) => <option key={stage} value={stage}>{SALES_STAGE_LABELS[stage]}</option>)}
            </Select>
            <Select label="ผู้รับผิดชอบ" value={form.owner_id} onChange={(e) => setForm({ ...form, owner_id: e.target.value })}>
              <option value="">ยังไม่กำหนด</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
            </Select>
          </div>
          <Textarea label="หมายเหตุ" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex gap-2 pt-2">
            <Button onClick={() => void saveDeal()} loading={saving} className="flex-1">บันทึก</Button>
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>ยกเลิก</Button>
          </div>
        </div>
      </Modal>
    </PageShell>
  );
}

export default function SalesPage() {
  return (
    <Suspense fallback={<PageShell><ListSkeleton rows={8} label="กำลังโหลดงานขาย" /></PageShell>}>
      <SalesPageInner />
    </Suspense>
  );
}
