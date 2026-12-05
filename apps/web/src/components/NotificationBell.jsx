import React, { useEffect, useRef, useState } from "react";
import { Icon } from "@expense/ui";
import { api } from "../lib/api";
import { useFetch } from "../lib/hooks";
import { timeAgo } from "../lib/format";

export default function NotificationBell() {
  const { data, reload } = useFetch("/notifications");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const t = setInterval(reload, 60000);
    return () => clearInterval(t);
  }, [reload]);
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const unread = data?.unread || 0;
  const markAll = async () => { await api("/notifications/read-all", { method: "POST" }); reload(); };
  const dismiss = async (id) => { await api(`/notifications/${id}`, { method: "DELETE" }); reload(); };
  const tone = { BUDGET_EXCEEDED: "bg-coral", BUDGET_WARNING: "bg-marigold", RECURRING_POSTED: "bg-pine" };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} className="relative rounded-lg p-2 text-ink-700 hover:bg-ink-900/5">
        <Icon name="bell" size={20} />
        {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-xl border border-ink-900/10 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-ink-900/10 px-4 py-2.5">
            <span className="font-display text-sm font-semibold">Notifications</span>
            {unread > 0 && <button onClick={markAll} className="text-xs font-medium text-pine hover:underline">Mark all read</button>}
          </div>
          <ul className="max-h-80 divide-y divide-ink-900/5 overflow-y-auto">
            {(data?.items || []).length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-500">You're all caught up.</li>}
            {(data?.items || []).map((n) => (
              <li key={n.id} className={`flex gap-3 px-4 py-3 ${n.read ? "opacity-60" : ""}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${tone[n.type] || "bg-ink-400"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{n.title}</p>
                  <p className="text-xs text-ink-500">{n.message}</p>
                  <p className="mt-0.5 text-[11px] text-ink-400">{timeAgo(n.createdAt)}</p>
                </div>
                <button onClick={() => dismiss(n.id)} aria-label="Dismiss" className="self-start text-ink-400 hover:text-ink-900"><Icon name="x" size={14} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
