"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Item } from "@/lib/types";

const LABELS: Record<string, string> = {
  task: "Task",
  complicated_task: "Complex",
  deadline: "Deadline",
  pending: "Pending",
};

export function OpenPoints({ items }: { items: Item[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function markDone(id?: string) {
    if (!id) return;
    setBusy(id);
    await fetch(`/api/items/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    setBusy(null);
    router.refresh();
  }

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Open points</h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">Nothing open. 🎉</p>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li
              key={it.id}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3"
            >
              <button
                onClick={() => markDone(it.id)}
                disabled={busy === it.id}
                aria-label="Mark done"
                className="h-5 w-5 shrink-0 rounded-full border-2 border-slate-300 hover:border-emerald-500 disabled:opacity-40"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{it.title}</div>
                {it.due_date && (
                  <div className="text-xs text-amber-600">due {it.due_date}</div>
                )}
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                {LABELS[it.category] ?? it.category}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
