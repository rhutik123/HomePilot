import type { Bill } from "../../api";

export type OverviewSummary = {
  metrics: {
    open_total: string;
    overdue_total: string;
    pending_total: string;
    paid_total?: string;
    overdue_count: number;
    pending_count: number;
    paid_count?: number;
    assigned_to_me_count: number;
  };
  overdue: Bill[];
  upcoming: Bill[];
  payday: string;
  before: string;
  history: { month: string; total: string }[];
};

export const billCount = (n: number) => `${n} ${n === 1 ? "bill" : "bills"}`;

/** Days between two YYYY-MM-DD local date strings (a - b). */
export function dayDiff(laterIso: string, earlierIso: string): number {
  const [y1, m1, d1] = laterIso.split("-").map(Number);
  const [y2, m2, d2] = earlierIso.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t1 - t2) / 86_400_000);
}

export function relativeOverdue(dueIso: string, todayIso: string): string {
  const days = dayDiff(todayIso, dueIso);
  if (days <= 0) return "Overdue";
  if (days === 1) return "Due yesterday";
  return `${days} days overdue`;
}

export function relativeUpcomingLabel(dueIso: string, todayIso: string): {
  label: string;
  tone: "today" | "soon" | "normal";
} {
  const days = dayDiff(dueIso, todayIso);
  if (days === 0) return { label: "Today", tone: "today" };
  if (days === 1) return { label: "Tomorrow", tone: "soon" };
  const formatted = new Date(dueIso + "T12:00:00").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
  return { label: formatted, tone: "normal" };
}

export function compactInr(value: number): string {
  if (value === 0) return "₹0";
  if (Math.abs(value) >= 100_000) {
    const l = value / 100_000;
    return `₹${Number.isInteger(l) ? l : l.toFixed(1)}L`;
  }
  if (Math.abs(value) >= 1_000) {
    const k = value / 1_000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₹${Math.round(value)}`;
}
