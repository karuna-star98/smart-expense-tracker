const localeFor = (cur) => (cur === "INR" ? "en-IN" : undefined);

export function money(n, currency = "INR", { compact = false, sign = false } = {}) {
  const v = Number(n) || 0;
  try {
    const fd = compact || Math.abs(v) >= 1000 ? 0 : 2;
    const s = new Intl.NumberFormat(localeFor(currency), {
      style: "currency",
      currency,
      minimumFractionDigits: fd,
      maximumFractionDigits: fd,
      ...(compact ? { notation: "compact" } : {}),
    }).format(Math.abs(v));
    const prefix = v < 0 ? "−" : sign && v > 0 ? "+" : "";
    return prefix + s;
  } catch {
    return `${v < 0 ? "−" : ""}${currency} ${Math.abs(v).toFixed(2)}`;
  }
}

export const dateShort = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
export const dateLong = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const monthLabel = (ym) => new Date(`${ym}-01T12:00:00Z`).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });
export const dayLabel = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
export const todayISO = () => new Date().toISOString().slice(0, 10);
export const timeAgo = (iso) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
