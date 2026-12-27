"use client";

import { useCallback, useState } from "react";
import useSWR, { mutate as mutateCache } from "swr";
import { NeonRequestError, neonRequest, setNeonHooks } from "@/lib/neon/client";
import { affectedPrefixes, isAffected } from "./affected";

/** เวลาที่ได้ข้อมูลล่าสุดของแต่ละคำขอ ใช้กับข้อมูลที่ห้ามโชว์ของเก่านาน */
const fetchedAt = new Map<string, number>();

/** ล้างข้อมูลในหน่วยความจำทั้งหมด — ใช้ตอนออกจากระบบหรือเปลี่ยนผู้ใช้ */
export function clearData() {
  fetchedAt.clear();
  return mutateCache(() => true, undefined, { revalidate: false });
}

/** ให้ทุกหน้าที่ใช้ข้อมูลเหล่านี้เช็กของใหม่ */
export function refreshData(prefixes: string[]) {
  if (!prefixes.length) return Promise.resolve([]);
  return mutateCache((key) => isAffected(key, prefixes));
}

/** แก้ข้อมูลที่จำไว้ของคำขอหนึ่งจากนอกคอมโพเนนต์ ถ้ายังไม่เคยโหลดจะไม่ทำอะไร */
export function patchData<T>(key: string, update: (current: T) => T) {
  return mutateCache<T>(key, (current) => (current === undefined ? current : update(current)), { revalidate: false });
}

if (typeof window !== "undefined") {
  setNeonHooks({
    onWrite: (input, body) => { void refreshData(affectedPrefixes(input, body)); },
    onSignedOut: () => {
      void clearData();
      window.location.replace("/login");
    },
  });
}

async function fetcher<T>(key: string) {
  const data = await neonRequest<T>(key, { cache: "no-store" });
  fetchedAt.set(key, Date.now());
  return data;
}

type Options = {
  /** อายุสูงสุด (มิลลิวินาที) ที่ยอมโชว์ของเดิมระหว่างรอของใหม่ */
  maxAgeMs?: number;
  /** เช็กของใหม่เองทุกกี่มิลลิวินาทีเมื่อหน้าเปิดอยู่ */
  refreshMs?: number;
};

/**
 * อ่านข้อมูลผ่านแคชในหน่วยความจำ: เห็นของเดิมทันทีแล้วเช็กของใหม่เสมอ
 * key เป็น null = ยังไม่โหลด
 */
export function useData<T>(key: string | null, options: Options = {}) {
  const [tooOld] = useState(() => {
    const at = key ? fetchedAt.get(key) : undefined;
    return Boolean(options.maxAgeMs && at !== undefined && Date.now() - at > options.maxAgeMs);
  });
  const [settled, setSettled] = useState(false);
  const { data, error, isLoading, isValidating, mutate } = useSWR<T, Error>(key, fetcher, {
    dedupingInterval: 2_000,
    focusThrottleInterval: 15_000,
    refreshInterval: options.refreshMs ?? 0,
    errorRetryCount: 2,
    shouldRetryOnError: (cause: Error) => !(cause instanceof NeonRequestError) || cause.status === 0 || cause.status >= 500,
    onSuccess: () => setSettled(true),
    onError: () => setSettled(true),
  });
  const reload = useCallback(() => mutate(), [mutate]);
  const denied = error instanceof NeonRequestError && error.status === 403;
  const hidden = denied || (tooOld && !settled);
  return {
    data: hidden ? undefined : data,
    error: error ?? null,
    /** ยังไม่มีอะไรให้โชว์ */
    loading: Boolean(key) && !error && (isLoading || hidden) && (hidden || data === undefined),
    refreshing: isValidating,
    reload,
    /** เปลี่ยนสิ่งที่เห็นทันทีโดยยังไม่ยิงคำขอ */
    patch: (update: (current: T) => T) =>
      mutate((current) => (current === undefined ? current : update(current)), { revalidate: false }),
  };
}
