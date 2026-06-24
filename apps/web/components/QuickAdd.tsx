"use client";

// Secondary input path: type a note from the web, run it through the same
// transcribe-skipping categorizer the voice pipeline uses.

import { useState } from "react";
import { useRouter } from "next/navigation";

export function QuickAdd() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    await fetch("/api/captures", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    setText("");
    setBusy(false);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Quick add — type a note, it gets auto-categorized…"
        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-ink"
      />
      <button
        disabled={busy}
        className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "…" : "Add"}
      </button>
    </form>
  );
}
