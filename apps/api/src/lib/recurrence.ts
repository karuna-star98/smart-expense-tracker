import { startOfUTCDay, addDaysUTC } from "../utils";

/**
 * Supported patterns (all evaluated in UTC, default time 09:00):
 *   "daily"            every day
 *   "weekly:N"         every week on weekday N (0=Sun..6=Sat)
 *   "monthly:N"        every month on day N (N>28 clamps to the last day of short months)
 *   "yearly:MM-DD"     every year on that date
 *   "m h dom mon dow"  5-field cron (numbers, *, lists, ranges, steps)
 */

type Field = { set: Set<number>; star: boolean };

interface CronSpec {
  kind: "cron";
  minutes: number[];
  hours: number[];
  dom: Field;
  months: Set<number>;
  dow: Field;
}
interface MonthlySpec { kind: "monthly"; day: number; }
export type Parsed = CronSpec | MonthlySpec;

const DEFAULT_HOUR = 9;

function parseField(raw: string, min: number, max: number, mapSeven = false): Field {
  const set = new Set<number>();
  const star = raw.startsWith("*");
  for (const part of raw.split(",")) {
    if (!part) throw new Error(`bad cron field "${raw}"`);
    const [rangePart, stepPart] = part.split("/");
    const step = stepPart === undefined ? 1 : Number(stepPart);
    if (!Number.isInteger(step) || step < 1) throw new Error(`bad step in "${raw}"`);
    let lo: number, hi: number;
    if (rangePart === "*") { lo = min; hi = max; }
    else if (/^\d+$/.test(rangePart)) { lo = Number(rangePart); hi = stepPart === undefined ? lo : max; }
    else if (/^\d+-\d+$/.test(rangePart)) { [lo, hi] = rangePart.split("-").map(Number); }
    else throw new Error(`bad cron field "${raw}"`);
    if (lo < min || hi > max || lo > hi) throw new Error(`cron value out of range in "${raw}"`);
    for (let v = lo; v <= hi; v += step) set.add(mapSeven && v === 7 ? 0 : v);
  }
  return { set, star };
}

export function parsePattern(pattern: string): Parsed {
  const p = pattern.trim();
  if (p === "daily") return parsePattern(`0 ${DEFAULT_HOUR} * * *`);
  let m = p.match(/^weekly:([0-6])$/);
  if (m) return parsePattern(`0 ${DEFAULT_HOUR} * * ${m[1]}`);
  m = p.match(/^monthly:(\d{1,2})$/);
  if (m) {
    const day = Number(m[1]);
    if (day < 1 || day > 31) throw new Error("monthly day must be 1-31");
    return { kind: "monthly", day };
  }
  m = p.match(/^yearly:(\d{1,2})-(\d{1,2})$/);
  if (m) return parsePattern(`0 ${DEFAULT_HOUR} ${Number(m[2])} ${Number(m[1])} *`);

  const parts = p.split(/\s+/);
  if (parts.length !== 5) throw new Error('pattern must be "daily", "weekly:N", "monthly:N", "yearly:MM-DD" or a 5-field cron');
  const minutes = [...parseField(parts[0], 0, 59).set].sort((a, b) => a - b);
  const hours = [...parseField(parts[1], 0, 23).set].sort((a, b) => a - b);
  return {
    kind: "cron",
    minutes,
    hours,
    dom: parseField(parts[2], 1, 31),
    months: parseField(parts[3], 1, 12).set,
    dow: parseField(parts[4], 0, 7, true),
  };
}

export function isValidPattern(pattern: string): boolean {
  try { parsePattern(pattern); return true; } catch { return false; }
}

const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** First occurrence strictly after `after`. */
export function nextRun(pattern: string, after: Date): Date {
  const spec = parsePattern(pattern);
  if (spec.kind === "monthly") {
    let y = after.getUTCFullYear();
    let m = after.getUTCMonth();
    for (let i = 0; i < 3; i++) {
      const cand = new Date(Date.UTC(y, m, Math.min(spec.day, daysInMonth(y, m)), DEFAULT_HOUR, 0));
      if (cand.getTime() > after.getTime()) return cand;
      m++; if (m > 11) { m = 0; y++; }
    }
  }
  if (spec.kind === "cron") {
    const day0 = startOfUTCDay(after);
    for (let i = 0; i < 366 * 8; i++) {
      const d = addDaysUTC(day0, i);
      if (!spec.months.has(d.getUTCMonth() + 1)) continue;
      const domOk = spec.dom.set.has(d.getUTCDate());
      const dowOk = spec.dow.set.has(d.getUTCDay());
      const match = spec.dom.star || spec.dow.star ? domOk && dowOk : domOk || dowOk;
      if (!match) continue;
      for (const h of spec.hours) {
        for (const mi of spec.minutes) {
          const cand = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, mi));
          if (cand.getTime() > after.getTime()) return cand;
        }
      }
    }
  }
  throw new Error(`pattern "${pattern}" never fires`);
}

export function upcomingRuns(pattern: string, count: number, from: Date): Date[] {
  const out: Date[] = [];
  let cur = from;
  for (let i = 0; i < count; i++) { cur = nextRun(pattern, cur); out.push(cur); }
  return out;
}
