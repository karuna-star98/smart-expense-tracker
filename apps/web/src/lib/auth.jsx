import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getToken, setToken } from "./api";
import { clearQueue } from "./offlineQueue";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  const logout = useCallback(() => {
    setToken(null);
    clearQueue();
    setUser(null);
    navigator.serviceWorker?.controller?.postMessage("CLEAR_API");
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api("/auth/me").then((r) => setUser(r.user)).catch((e) => { if (e.status === 401) logout(); }).finally(() => setReady(true));
  }, [logout]);

  useEffect(() => {
    window.addEventListener("auth:expired", logout);
    return () => window.removeEventListener("auth:expired", logout);
  }, [logout]);

  const value = useMemo(() => ({
    user,
    ready,
    async login(email, password) {
      const r = await api("/auth/login", { method: "POST", body: { email, password } });
      setToken(r.token); setUser(r.user);
    },
    async register(payload) {
      const r = await api("/auth/register", { method: "POST", body: payload });
      setToken(r.token); setUser(r.user);
    },
    async updateProfile(patch) {
      const r = await api("/auth/me", { method: "PATCH", body: patch });
      setUser(r.user);
      return r.user;
    },
    logout,
  }), [user, ready, logout]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
