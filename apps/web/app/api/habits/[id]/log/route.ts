// POST /api/habits/:id/log   { status?: 'done'|'partial'|'skipped', note? }
// Upsert today's check-in for a habit (idempotent on habit_id + log_date).

import { NextResponse } from "next/server";
import { serverClient } from "@/lib/supabase";
import { localDateStr } from "@/lib/time";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => ({}));
  const tz = process.env.USER_TIMEZONE ?? "UTC";
  const db = serverClient();

  const { error } = await db.from("habit_logs").upsert(
    {
      habit_id: params.id,
      log_date: localDateStr(tz),
      status: body.status ?? "done",
      note: body.note ?? null,
    },
    { onConflict: "habit_id,log_date" }
  );
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
