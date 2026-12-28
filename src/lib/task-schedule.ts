import {
  differenceInCalendarDays,
  format,
  parseISO,
} from "date-fns";
import { th } from "date-fns/locale";

export function formatTaskDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(parseISO(iso), "d MMM yyyy", { locale: th });
  } catch {
    return iso;
  }
}

export function daysBetweenInclusive(start: string, end: string): number {
  return differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
}
