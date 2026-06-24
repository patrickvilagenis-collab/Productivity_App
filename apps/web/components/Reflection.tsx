import type { Item } from "@/lib/types";

const STYLES: Record<string, { label: string; cls: string }> = {
  learning: { label: "Learning", cls: "bg-sky-100 text-sky-700" },
  success: { label: "Win", cls: "bg-emerald-100 text-emerald-700" },
  failure: { label: "Lesson", cls: "bg-rose-100 text-rose-700" },
};

export function Reflection({ items }: { items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">Reflection</h2>
      <ul className="space-y-2">
        {items.map((it) => {
          const s = STYLES[it.category] ?? { label: it.category, cls: "bg-slate-100 text-slate-600" };
          return (
            <li key={it.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs ${s.cls}`}>{s.label}</span>
                {it.source_date && (
                  <span className="text-xs text-slate-400">{it.source_date}</span>
                )}
              </div>
              <p className="mt-1 text-sm">{it.title}</p>
              {it.details && <p className="mt-0.5 text-xs text-slate-500">{it.details}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
