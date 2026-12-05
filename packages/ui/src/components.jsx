import React, { useEffect, useId } from "react";
import { Icon } from "./icons";

const cx = (...a) => a.filter(Boolean).join(" ");

export function Button({ variant = "primary", size = "md", loading = false, className = "", children, disabled, type = "button", ...rest }) {
  const base = "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-pine focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";
  const sizes = { sm: "px-3 py-1.5 text-sm", md: "px-4 py-2.5 text-sm", lg: "px-5 py-3 text-base" };
  const variants = {
    primary: "bg-ink-900 text-chalk hover:bg-ink-700",
    accent: "bg-pine text-white hover:bg-pine-dark",
    soft: "bg-ink-900/5 text-ink-900 hover:bg-ink-900/10",
    ghost: "text-ink-700 hover:bg-ink-900/5",
    danger: "bg-coral/10 text-coral hover:bg-coral/20",
  };
  return (
    <button type={type} disabled={disabled || loading} className={cx(base, sizes[size], variants[variant], className)} {...rest}>
      {loading && <Spinner size={14} />}
      {children}
    </button>
  );
}

export function Spinner({ size = 18 }) {
  return <span role="status" aria-label="Loading" style={{ width: size, height: size }} className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

export function Field({ label, error, hint, children, className = "" }) {
  const id = useId();
  const child = React.isValidElement(children) ? React.cloneElement(children, { id: children.props.id || id }) : children;
  return (
    <div className={className}>
      {label && <label htmlFor={React.isValidElement(children) ? children.props.id || id : undefined} className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</label>}
      {child}
      {hint && !error && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-xs text-coral">{error}</p>}
    </div>
  );
}

const inputCls = "w-full rounded-lg border border-ink-900/15 bg-white px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/25";
export const Input = React.forwardRef(function Input({ className = "", ...rest }, ref) {
  return <input ref={ref} className={cx(inputCls, className)} {...rest} />;
});
export const Select = React.forwardRef(function Select({ className = "", children, ...rest }, ref) {
  return <select ref={ref} className={cx(inputCls, "pr-8", className)} {...rest}>{children}</select>;
});

export function Card({ title, action, children, className = "", flush = false }) {
  return (
    <section className={cx("rounded-2xl border border-ink-900/10 bg-white", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4">
          {title && <h2 className="font-display text-base font-semibold text-ink-900">{title}</h2>}
          {action}
        </header>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function Badge({ tone = "neutral", children, className = "" }) {
  const tones = {
    neutral: "bg-ink-900/5 text-ink-700",
    good: "bg-pine/10 text-pine-dark",
    warn: "bg-marigold/20 text-[#8a5a00]",
    bad: "bg-coral/10 text-coral",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", tones[tone], className)}>{children}</span>;
}

/** Budget gauge: fill + a tick at the alert threshold. */
export function Gauge({ percent = 0, alertAt = 80, state = "ok", height = 10, label }) {
  const pct = Math.max(0, Math.min(100, percent));
  const color = state === "exceeded" ? "bg-coral" : state === "warning" ? "bg-marigold" : "bg-pine";
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-label={label} className="relative w-full overflow-hidden rounded-full bg-ink-900/10" style={{ height }}>
      <div className={cx("h-full rounded-full transition-all duration-500", color)} style={{ width: `${pct}%` }} />
      <div className="absolute inset-y-0 w-px bg-ink-900/40" style={{ left: `${alertAt}%` }} title={`Alert at ${alertAt}%`} />
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cx("max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl", wide ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <header className="flex items-center justify-between border-b border-ink-900/10 px-5 py-4">
          <h3 className="font-display text-lg font-semibold">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-ink-500 hover:bg-ink-900/5"><Icon name="x" /></button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ icon = "sparkle", title, hint, action }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="rounded-full bg-ink-900/5 p-3 text-ink-500"><Icon name={icon} size={22} /></span>
      <p className="font-display font-semibold text-ink-900">{title}</p>
      {hint && <p className="max-w-sm text-sm text-ink-500">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return <p role="alert" className="rounded-lg bg-coral/10 px-3 py-2 text-sm text-coral">{children}</p>;
}
