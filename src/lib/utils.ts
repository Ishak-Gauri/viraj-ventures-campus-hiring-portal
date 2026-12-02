import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(d));
}

export function formatDuration(sec: number | null | undefined) {
  if (sec == null) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}h ${m}m` : `${m}m ${s}s`;
}

export function pct(n: number | null | undefined) {
  return n == null ? "—" : `${n.toFixed(1)}%`;
}

export function titleCase(s: string) {
  return s
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Parse "a, b\nc" into a trimmed, de-duplicated list. */
export function parseList(s: FormDataEntryValue | null | undefined): string[] {
  if (!s || typeof s !== "string") return [];
  return [...new Set(s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean))];
}

export function toDateTimeLocal(d: Date | null | undefined) {
  if (!d) return "";
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}
