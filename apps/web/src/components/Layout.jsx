import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useSearchParams } from "react-router-dom";
import { Button, Icon, Modal } from "@expense/ui";
import { useAuth } from "../lib/auth";
import { useOnline } from "../lib/hooks";
import { flushQueue, queueSize } from "../lib/offlineQueue";
import { useToast } from "../lib/toast";
import { notifyDataChanged } from "../lib/hooks";
import NotificationBell from "./NotificationBell";
import TransactionForm from "./TransactionForm";

const NAV = [
  { to: "/", label: "Dashboard", icon: "home", end: true },
  { to: "/transactions", label: "Transactions", icon: "list" },
  { to: "/budgets", label: "Budgets", icon: "target" },
  { to: "/recurring", label: "Recurring", icon: "repeat" },
  { to: "/reports", label: "Reports", icon: "chart" },
  { to: "/import", label: "Import", icon: "upload" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

function useInstallPrompt() {
  const [evt, setEvt] = useState(null);
  useEffect(() => {
    const h = (e) => { e.preventDefault(); setEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  return evt && { install: async () => { evt.prompt(); await evt.userChoice; setEvt(null); } };
}

export default function Layout() {
  const { user, logout } = useAuth();
  const online = useOnline();
  const toast = useToast();
  const install = useInstallPrompt();
  const [pending, setPending] = useState(queueSize());
  const [adding, setAdding] = useState(false);
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    const h = () => setPending(queueSize());
    window.addEventListener("queue:changed", h);
    return () => window.removeEventListener("queue:changed", h);
  }, []);

  useEffect(() => {
    if (!online) return;
    flushQueue().then(({ sent }) => { if (sent) { toast(`Synced ${sent} offline transaction${sent > 1 ? "s" : ""}`, "good"); notifyDataChanged(); } });
  }, [online, toast]);

  useEffect(() => {
    if (params.get("add") === "1") { setAdding(true); params.delete("add"); setParams(params, { replace: true }); }
  }, [params, setParams]);

  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-ink-900 p-5 text-chalk md:flex">
        <div className="mb-8 flex items-center gap-2.5">
          <img src="/icons/icon.svg" alt="" className="h-8 w-8" />
          <span className="font-display text-lg font-bold leading-tight">Expense<br />Tracker</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? "bg-chalk text-ink-900" : "text-chalk/75 hover:bg-white/10 hover:text-chalk"}`}>
              <Icon name={n.icon} /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/15 pt-4 text-sm">
          <p className="truncate font-medium">{user?.name || user?.email}</p>
          <p className="truncate text-xs text-chalk/60">{user?.email}</p>
          <button onClick={logout} className="mt-3 flex items-center gap-2 text-chalk/70 hover:text-chalk"><Icon name="logout" size={16} /> Sign out</button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-ink-900/10 bg-chalk/90 px-4 py-3 backdrop-blur md:px-8">
          <div className="flex items-center gap-2 md:hidden">
            <img src="/icons/icon.svg" alt="" className="h-7 w-7" />
            <span className="font-display font-bold">Expense Tracker</span>
          </div>
          <div className="hidden items-center gap-2 text-sm md:flex">
            {!online ? (
              <span className="flex items-center gap-1.5 rounded-full bg-marigold/25 px-3 py-1 text-[#8a5a00]"><Icon name="wifiOff" size={14} /> Offline: changes will sync</span>
            ) : pending > 0 ? (
              <span className="rounded-full bg-marigold/25 px-3 py-1 text-[#8a5a00]">{pending} waiting to sync</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {install && <Button size="sm" variant="soft" onClick={install.install}><Icon name="download" size={14} /> Install app</Button>}
            <NotificationBell />
            <Button size="sm" variant="accent" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> Add</Button>
          </div>
        </header>
        {(!online || pending > 0) && (
          <div className="bg-marigold/25 px-4 py-1.5 text-center text-xs text-[#8a5a00] md:hidden">
            {!online ? "Offline: new transactions will sync later" : `${pending} waiting to sync`}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-10">
          <Outlet />
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-ink-900/10 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex min-w-[4.5rem] flex-1 flex-col items-center gap-0.5 px-2 py-2 text-[11px] font-medium ${isActive ? "text-pine" : "text-ink-500"}`}>
            <Icon name={n.icon} size={20} /> {n.label}
          </NavLink>
        ))}
      </nav>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add transaction">
        <TransactionForm onSaved={() => setAdding(false)} />
      </Modal>
    </div>
  );
}
