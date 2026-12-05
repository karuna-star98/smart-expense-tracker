import { api, ApiError } from "./api";

/**
 * Offline-first writes: when the device is offline, new transactions are parked in localStorage
 * and replayed (oldest first) as soon as the connection returns.
 */
const KEY = "oq";

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const write = (q) => { localStorage.setItem(KEY, JSON.stringify(q)); window.dispatchEvent(new Event("queue:changed")); };

export const queueSize = () => read().length;
export const clearQueue = () => write([]);

export function enqueue(item) {
  write([...read(), { ...item, id: crypto.randomUUID?.() ?? String(Date.now() + Math.random()), queuedAt: Date.now() }]);
}

let flushing = false;
export async function flushQueue() {
  if (flushing || !navigator.onLine) return { sent: 0, failed: 0 };
  flushing = true;
  let sent = 0, failed = 0;
  try {
    for (const item of read()) {
      try {
        await api(item.path, { method: item.method, body: item.body });
        write(read().filter((q) => q.id !== item.id));
        sent++;
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) break; // still offline
        if (e instanceof ApiError && e.status >= 400 && e.status < 500) { // permanently invalid: drop it
          write(read().filter((q) => q.id !== item.id));
          failed++;
        } else break;
      }
    }
  } finally { flushing = false; }
  return { sent, failed };
}
