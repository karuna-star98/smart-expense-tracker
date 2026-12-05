import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { Button, ErrorNote, Field, Input, Select } from "@expense/ui";
import { useAuth } from "../lib/auth";
import { fieldErrors } from "../lib/api";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD", "AED", "JPY"];

export default function AuthPage() {
  const { user, login, register } = useAuth();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", currency: "INR" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(""); setErrors({});
    try {
      if (mode === "login") await login(form.email, form.password);
      else await register({ email: form.email, password: form.password, name: form.name || undefined, currency: form.currency });
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setError(Object.keys(fe).length ? "" : err.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-full md:grid-cols-[1.1fr_1fr]">
      <div className="hidden flex-col justify-between bg-ink-900 p-12 text-chalk md:flex">
        <div className="flex items-center gap-3"><img src="/icons/icon.svg" alt="" className="h-10 w-10" /><span className="font-display text-xl font-bold">Smart Expense Tracker</span></div>
        <div>
          <p className="font-display text-5xl font-bold leading-[1.05]">Know what's left<br />before you spend it.</p>
          <ul className="mt-8 space-y-3 text-chalk/80">
            <li>• Auto-categorises as you type, and learns from you</li>
            <li>• Budgets that warn you at 80%, not after 100%</li>
            <li>• Recurring bills, CSV imports, multi-currency</li>
            <li>• Works offline. Add it to your home screen</li>
          </ul>
        </div>
        <p className="text-sm text-chalk/50">Your data stays in your own database.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4" noValidate>
          <h1 className="font-display text-3xl font-bold">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="text-sm text-ink-500">{mode === "login" ? "Sign in to see your month at a glance." : "Takes 20 seconds. Default categories included."}</p>
          {mode === "register" && <Field label="Name" error={errors.name}><Input autoComplete="name" value={form.name} onChange={set("name")} /></Field>}
          <Field label="Email" error={errors.email}><Input type="email" autoComplete="email" required value={form.email} onChange={set("email")} /></Field>
          <Field label="Password" error={errors.password} hint={mode === "register" ? "At least 8 characters" : undefined}>
            <Input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required value={form.password} onChange={set("password")} />
          </Field>
          {mode === "register" && (
            <Field label="Base currency" hint="Reports are shown in this currency"><Select value={form.currency} onChange={set("currency")}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          )}
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">{mode === "login" ? "Sign in" : "Create account"}</Button>
          <p className="text-center text-sm text-ink-500">
            {mode === "login" ? "New here? " : "Already have an account? "}
            <button type="button" className="font-medium text-pine hover:underline" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); setErrors({}); }}>
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
