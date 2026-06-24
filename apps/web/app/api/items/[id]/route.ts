// PATCH /api/items/:id   { status?, priority?, due_date?, title?, details? }
// Update a single item from the dashboard (mark done, reprioritize, edit).

import { NextResponse } from "next/server";
import { serverClient } from "@/lib/supabase";

export const runtime = "nodejs";

const ALLOWED = ["status", "priority", "due_date", "title", "details", "category", "tags"] as const;

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const key of ALLOWED) {
    if (key in body) patch[key] = body[key];
  }
  // Stamp completion time when transitioning to done/closed.
  if (patch.status === "done" || patch.status === "closed") {
    patch.completed_at = new Date().toISOString();
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, error: "no fields" }, { status: 400 });
  }

  const db = serverClient();
  const { error } = await db.from("items").update(patch).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const db = serverClient();
  const { error } = await db.from("items").update({ status: "archived" }).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
