import React from "react";
import { Badge, Icon } from "@expense/ui";
import { dateShort, money } from "../lib/format";

export default function TransactionList({ items, base, onEdit, onDelete }) {
  return (
    <ul className="divide-y divide-ink-900/5">
      {items.map((t) => {
        const expense = t.amount < 0;
        return (
          <li key={t.id} className="group flex items-center gap-3 px-1 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg" style={{ background: `${t.category?.color || "#8D99AE"}22` }} aria-hidden="true">
              {t.category?.icon || "❔"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{t.description || t.category?.name || "Untitled"}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-500">
                <span>{t.category?.name || "Uncategorised"}</span>
                <span aria-hidden="true">·</span>
                <span>{dateShort(t.date)}</span>
                {t.account && <><span aria-hidden="true">·</span><span>{t.account.name}</span></>}
                {t.autoCategorized && <Badge tone="good" className="!py-0">auto</Badge>}
                {t.recurringId && <Badge className="!py-0"><Icon name="repeat" size={10} /> recurring</Badge>}
                {t.source === "csv" && <Badge className="!py-0">csv</Badge>}
              </p>
            </div>
            <div className="text-right">
              <p className={`num text-sm font-semibold ${expense ? "text-ink-900" : "text-pine"}`}>{money(t.amount, t.currency, { sign: true })}</p>
              {t.currency !== base && <p className="num text-xs text-ink-500">{money(t.amountBase, base)}</p>}
            </div>
            {(onEdit || onDelete) && (
              <div className="flex gap-0.5 md:opacity-0 md:transition md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                {onEdit && <button onClick={() => onEdit(t)} aria-label={`Edit ${t.description || "transaction"}`} className="rounded-md p-1.5 text-ink-500 hover:bg-ink-900/5"><Icon name="edit" size={16} /></button>}
                {onDelete && <button onClick={() => onDelete(t)} aria-label={`Delete ${t.description || "transaction"}`} className="rounded-md p-1.5 text-coral hover:bg-coral/10"><Icon name="trash" size={16} /></button>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
