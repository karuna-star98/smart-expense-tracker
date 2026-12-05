export type BudgetPeriod = "monthly" | "weekly";
export interface Range { start: Date; end: Date } // end exclusive

const WEEK = 7 * 86400000;

export const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
export const addMonths = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
export const daysInUTCMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();

/** Budget window that contains `now`. Monthly = calendar month; weekly = 7-day windows anchored on startOn. */
export function budgetWindow(period: BudgetPeriod, startOn: Date, now: Date): Range & { upcoming: boolean } {
  if (period === "monthly") {
    const start = monthStart(now);
    const end = addMonths(start, 1);
    return { start, end, upcoming: startOn.getTime() >= end.getTime() };
  }
  if (startOn.getTime() > now.getTime()) {
    return { start: startOn, end: new Date(startOn.getTime() + WEEK), upcoming: true };
  }
  const k = Math.floor((now.getTime() - startOn.getTime()) / WEEK);
  const start = new Date(startOn.getTime() + k * WEEK);
  return { start, end: new Date(start.getTime() + WEEK), upcoming: false };
}

export type ReportPeriod = "week" | "month" | "year";

/** Current report window and the immediately preceding one (Monday-based weeks, calendar months/years, UTC). */
export function reportRange(kind: ReportPeriod, now: Date): { current: Range; previous: Range } {
  if (kind === "week") {
    const day = (now.getUTCDay() + 6) % 7; // Monday=0
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day));
    const end = new Date(start.getTime() + WEEK);
    return { current: { start, end }, previous: { start: new Date(start.getTime() - WEEK), end: start } };
  }
  if (kind === "year") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1));
    return { current: { start, end }, previous: { start: new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1)), end: start } };
  }
  const start = monthStart(now);
  return { current: { start, end: addMonths(start, 1) }, previous: { start: addMonths(start, -1), end: start } };
}
