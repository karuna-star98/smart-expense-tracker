import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Spinner } from "@expense/ui";
import { useAuth } from "./lib/auth";
import { RefDataProvider } from "./lib/refdata";
import Layout from "./components/Layout";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import Transactions from "./pages/Transactions";
import Budgets from "./pages/Budgets";
import Recurring from "./pages/Recurring";
import Reports from "./pages/Reports";
import Import from "./pages/Import";
import Settings from "./pages/Settings";

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="grid h-full place-items-center"><Spinner size={28} /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <RefDataProvider>{children}</RefDataProvider>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="budgets" element={<Budgets />} />
        <Route path="recurring" element={<Recurring />} />
        <Route path="reports" element={<Reports />} />
        <Route path="import" element={<Import />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
