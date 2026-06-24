// Seed the single app_user row and a couple of starter habits.
// Run once after applying the schema:  npm run seed
//
// Requires in env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//                  TELEGRAM_OWNER_CHAT_ID, USER_TIMEZONE

import { createClient } from "@supabase/supabase-js";

export {}; // make this a module (enables top-level await)

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

const { data: existing } = await db.from("app_user").select("id").maybeSingle();
if (existing) {
  console.log("app_user already exists — skipping.");
} else {
  await db.from("app_user").insert({
    display_name: "You",
    timezone: process.env.USER_TIMEZONE ?? "Europe/Madrid",
    telegram_chat_id: process.env.TELEGRAM_OWNER_CHAT_ID ?? null,
    closing_time: process.env.CLOSING_REMINDER_LOCAL_TIME ?? "21:30",
    morning_time: process.env.MORNING_BRIEFING_LOCAL_TIME ?? "07:30",
  });
  console.log("✅ app_user created.");
}

const { count } = await db.from("habits").select("*", { count: "exact", head: true });
if (!count) {
  await db.from("habits").insert([
    { name: "Read 30m", cadence: "daily", target: 1 },
    { name: "Exercise", cadence: "daily", target: 1 },
  ]);
  console.log("✅ Starter habits created.");
}

console.log("Done.");
process.exit(0);
