const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export type DateFormat = "auto" | "DMY" | "MDY" | "YMD";

const utcNoon = (y: number, m: number, d: number): Date | null => {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  // reject overflow like 31 Feb
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : null;
};

/**
 * Lenient date parser used by CSV import and the API.
 * Date-only values are stored at 12:00 UTC so they never shift a calendar day in any timezone.
 */
export function parseDateLoose(raw: string, fmt: DateFormat = "auto"): Date | null {
  const s = (raw || "").trim();
  if (!s) return null;

  // ISO with time -> keep exact instant
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) {
    const d = new Date(s.includes("T") ? s : s.replace(" ", "T"));
    return isNaN(d.getTime()) ? null : d;
  }

  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return utcNoon(+m[1], +m[2], +m[3]);

  m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3,9})[-/. ,]+(\d{2,4})$/); // 05-Mar-2025
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi >= 0) return utcNoon(fullYear(+m[3]), mi + 1, +m[1]);
  }

  m = s.match(/^([A-Za-z]{3,9})[-/. ]+(\d{1,2}),?[-/. ]+(\d{2,4})$/); // Mar 5, 2025
  if (m) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (mi >= 0) return utcNoon(fullYear(+m[3]), mi + 1, +m[2]);
  }

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const a = +m[1], b = +m[2], y = fullYear(+m[3]);
    let order: "DMY" | "MDY";
    if (fmt === "DMY" || fmt === "MDY") order = fmt;
    else if (a > 12) order = "DMY";
    else if (b > 12) order = "MDY";
    else order = "DMY"; // ambiguous: default to day-first (India / EU)
    return order === "DMY" ? utcNoon(y, b, a) : utcNoon(y, a, b);
  }

  const fallback = new Date(s);
  return isNaN(fallback.getTime()) ? null : fallback;
}

function fullYear(y: number) {
  return y < 100 ? 2000 + y : y;
}

/** Date input from API/UI: "YYYY-MM-DD" or any ISO string. */
export function parseApiDate(raw: string): Date | null {
  return parseDateLoose(raw, "YMD");
}
