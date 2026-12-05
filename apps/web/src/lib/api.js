export const API_BASE = (import.meta.env.VITE_API || "http://localhost:3001").replace(/\/$/, "");
const TOKEN_KEY = "t";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Turns a zod `flatten()` payload into { field: message } for forms. */
export function fieldErrors(err) {
  const f = err?.details?.fieldErrors;
  if (!f) return {};
  return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v?.[0]]));
}

export async function api(path, { method = "GET", body, form, query, signal } = {}) {
  const qs = query ? "?" + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString() : "";
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}${qs}`, { method, headers, body: payload, signal });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new ApiError("Can't reach the server. Check your connection.", 0, "network");
  }
  if (res.status === 204) return null;
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json().catch(() => ({})) : await res.text();
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith("/auth/login")) window.dispatchEvent(new Event("auth:expired"));
    throw new ApiError(data?.error || res.statusText || "Request failed", res.status, data?.code, data?.details);
  }
  return data;
}

export async function download(path, filename, query) {
  const token = getToken();
  const qs = query ? "?" + new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString() : "";
  const res = await fetch(`${API_BASE}${path}${qs}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError("Export failed", res.status);
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
