"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { HabitSummary } from "@/lib/queries";

export function Habits({ habits }: { habits: HabitSummary[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  if (habits.length === 0) return null;

  async function check(id: string) {
    setBusy(id);
    await fetch(`/api/habits/${id}/log`, { method: "POST" });
    setBusy(null);
    router.refresh();
  }

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Habits</h2>
      <ul className="space-y-2">
        {habits.map((h) => {
          const doneToday = h.last7[h.last7.length - 1]?.status != null;
          return (
            <li
              key={h.id}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm">{h.name}</div>
                <div className="mt-1 flex gap-1">
                  {h.last7.map((d) => (
                    <span
                      key={d.date}
                      title={d.date}
                      className={`h-3 w-3 rounded-sm ${
                        d.status ? "bg-emerald-500" : "bg-slate-200"
                      }`}
                    />
                  ))}
                </div>
              </div>
              <span className="shrink-0 text-sm tabular-nums text-slate-500">
                🔥 {h.streak}
              </span>
              <button
                onClick={() => check(h.id)}
                disabled={busy === h.id || doneToday}
                className="shrink-0 rounded-lg bg-ink px-3 py-1 text-xs font-medium text-white disabled:opacity-40"
              >
                {doneToday ? "Done" : "Check in"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
