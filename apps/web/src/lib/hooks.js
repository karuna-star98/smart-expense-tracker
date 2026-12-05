import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

/** Tiny data hook: const { data, loading, error, reload } = useFetch("/reports/summary", { period: "month" }) */
export function useFetch(path, query, { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const key = path + JSON.stringify(query || {});
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!enabled) return;
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await api(path, { query });
      if (id === seq.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (id === seq.current) setState((s) => ({ data: s.data, loading: false, error }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onSync = () => load();
    window.addEventListener("data:changed", onSync);
    return () => window.removeEventListener("data:changed", onSync);
  }, [load]);

  return { ...state, reload: load };
}

/** Broadcast after any mutation so every mounted useFetch refreshes. */
export const notifyDataChanged = () => window.dispatchEvent(new Event("data:changed"));

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}
