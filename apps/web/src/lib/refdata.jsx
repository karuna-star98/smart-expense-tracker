import React, { createContext, useContext, useEffect } from "react";
import { useFetch } from "./hooks";
import { useAuth } from "./auth";

const Ctx = createContext({ categories: [], accounts: [], currencies: ["INR", "USD"], base: "INR", reload() {} });
export const useRefData = () => useContext(Ctx);

/** Categories, accounts and currency list used by every form. */
export function RefDataProvider({ children }) {
  const { user } = useAuth();
  const cats = useFetch("/categories", null, { enabled: !!user });
  const accs = useFetch("/accounts", null, { enabled: !!user });
  const rates = useFetch("/rates", null, { enabled: !!user });

  useEffect(() => {
    const h = () => { cats.reload(); accs.reload(); };
    window.addEventListener("ref:changed", h);
    return () => window.removeEventListener("ref:changed", h);
  });

  const value = {
    categories: cats.data || [],
    accounts: accs.data?.items || [],
    netWorth: accs.data?.netWorth,
    currencies: rates.data?.currencies || ["INR", "USD", "EUR", "GBP"],
    base: user?.currency || "INR",
    reload: () => { cats.reload(); accs.reload(); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
