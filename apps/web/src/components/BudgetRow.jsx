import React from "react";
import { Badge, Gauge } from "@expense/ui";
import { money } from "../lib/format";

export default function BudgetRow({ b, base, actions }) {
  const tone = b.state === "exceeded" ? "bad" : b.state === "warning" ? "warn" : b.state === "upcoming" ? "neutral" : "good";
  const text = { exceeded: "Over budget", warning: "Close to limit", ok: "On track", upcoming: "Starts later" }[b.state];
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-sm font-medium"><span aria-hidden="true">{b.icon}</span><span className="truncate">{b.categoryName}</span><Badge tone={tone}>{text}</Badge></p>
        {actions}
      </div>
      <Gauge percent={b.percent} alertAt={b.alertAt} state={b.state} label={`${b.categoryName} budget used`} />
      <p className="flex justify-between text-xs text-ink-500">
        <span className="num">{money(b.spent, base)} of {money(b.limit, base)} · {b.percent}%</span>
        <span className="num">{b.remaining >= 0 ? `${money(b.remaining, base)} left` : `${money(-b.remaining, base)} over`} · {b.period}</span>
      </p>
    </div>
  );
}
