// All database reads/aggregations live here so route handlers and the dashboard
// share one definition of "open points", "streak", etc. Uses the server
// (service-role) client — call only from server code.

import { serverClient } from "./supabase";
import { addDays } from "./time";
import type {
  ClosingSnapshot,
  MorningSnapshot,
  Item,
  ItemCategory,
} from "./types";

type DB = ReturnType<typeof serverClient>;

const OPEN_CATEGORIES: ItemCategory[] = ["task", "complicated_task", "deadline", "pending"];

// ── Dashboard ───────────────────────────────────────────────────────────────

export interface DashboardData {
  metrics: {
    openCount: number;
    closedToday: number;
    deadlines7d: number;
    winsThisWeek: number;
    failuresThisWeek: number;
  };
  openPoints: Item[];
  reflection: Item[]; // learnings / successes / failures, recent
  habits: HabitSummary[];
}

export interface HabitSummary {
  id: string;
  name: string;
  streak: number;
  last7: { date: string; status: string | null }[];
}

export async function getDashboardData(tz: string, today: string): Promise<DashboardData> {
  const db = serverClient();
  const weekAgo = addDays(today, -6);

  const [openRes, closedRes, deadlineRes, winsRes, failRes, reflectRes] = await Promise.all([
    db.from("v_open_points").select("*"),
    db.from("items").select("id").in("status", ["done", "closed"]).eq("source_date", today),
    db.from("items").select("id").eq("status", "open").not("due_date", "is", null).gte("due_date", today).lte("due_date", addDays(today, 7)),
    db.from("items").select("id").eq("category", "success").gte("source_date", weekAgo),
    db.from("items").select("id").eq("category", "failure").gte("source_date", weekAgo),
    db.from("items").select("*").in("category", ["learning", "success", "failure"]).order("created_at", { ascending: false }).limit(30),
  ]);

  return {
    metrics: {
      openCount: openRes.data?.length ?? 0,
      closedToday: closedRes.data?.length ?? 0,
      deadlines7d: deadlineRes.data?.length ?? 0,
      winsThisWeek: winsRes.data?.length ?? 0,
      failuresThisWeek: failRes.data?.length ?? 0,
    },
    openPoints: (openRes.data ?? []) as Item[],
    reflection: (reflectRes.data ?? []) as Item[],
    habits: await getHabitSummaries(db, today),
  };
}

// ── Habits + streaks ────────────────────────────────────────────────────────

export async function getHabitSummaries(db: DB, today: string): Promise<HabitSummary[]> {
  const { data: habits } = await db.from("habits").select("*").eq("active", true).order("created_at");
  if (!habits?.length) return [];

  const since = addDays(today, -60);
  const { data: logs } = await db
    .from("habit_logs")
    .select("habit_id, log_date, status")
    .gte("log_date", since);

  const byHabit = new Map<string, Map<string, string>>();
  for (const l of logs ?? []) {
    if (!byHabit.has(l.habit_id)) byHabit.set(l.habit_id, new Map());
    byHabit.get(l.habit_id)!.set(l.log_date, l.status);
  }

  return habits.map((h) => {
    const dates = byHabit.get(h.id) ?? new Map();
    return {
      id: h.id,
      name: h.name,
      streak: computeStreak(dates, today),
      last7: lastNDays(dates, today, 7),
    };
  });
}

// Consecutive days (ending today or yesterday) marked done/partial.
function computeStreak(dates: Map<string, string>, today: string): number {
  let streak = 0;
  // Allow the streak to "hold" if today isn't logged yet; start from today.
  let cursor = today;
  // If today not logged, begin counting from yesterday so a 5-day streak at
  // 9am (before today's check-in) still reads as 5, not 0.
  if (!isDone(dates.get(today))) cursor = addDays(today, -1);
  while (isDone(dates.get(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function isDone(status?: string): boolean {
  return status === "done" || status === "partial";
}

function lastNDays(dates: Map<string, string>, today: string, n: number) {
  const out: { date: string; status: string | null }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    out.push({ date: d, status: dates.get(d) ?? null });
  }
  return out;
}

// ── Snapshots for the Claude agent ──────────────────────────────────────────

export async function buildClosingSnapshot(date: string): Promise<ClosingSnapshot> {
  const db = serverClient();
  const tomorrow = addDays(date, 1);

  const [completed, open, deadlines, habitSummaries] = await Promise.all([
    db.from("items").select("title").eq("source_date", date).in("category", ["completed_task", "success"]),
    db.from("items").select("title, category, due_date").eq("status", "open").in("category", OPEN_CATEGORIES),
    db.from("items").select("title").eq("status", "open").eq("due_date", tomorrow),
    getHabitSummaries(db, date),
  ]);

  const { data: doneLogs } = await db.from("habit_logs").select("habit_id, status").eq("log_date", date);
  const doneIds = new Set((doneLogs ?? []).filter((l) => isDone(l.status)).map((l) => l.habit_id));

  return {
    date,
    completed: (completed.data ?? []) as { title: string }[],
    still_open: (open.data ?? []) as ClosingSnapshot["still_open"],
    deadlines_tomorrow: (deadlines.data ?? []) as { title: string }[],
    habits_done: habitSummaries.filter((h) => doneIds.has(h.id)).map((h) => h.name),
    habits_missed: habitSummaries.filter((h) => !doneIds.has(h.id)).map((h) => h.name),
  };
}

export async function buildMorningSnapshot(today: string): Promise<MorningSnapshot> {
  const db = serverClient();
  const yesterday = addDays(today, -1);

  const [topTasks, deadlines, openPoints, learning, success, failure, habits] = await Promise.all([
    db.from("items").select("title, priority").eq("status", "open").in("category", ["task", "complicated_task"]).order("priority", { ascending: true, nullsFirst: false }).limit(3),
    db.from("items").select("title, due_date").eq("status", "open").not("due_date", "is", null).gte("due_date", today).lte("due_date", addDays(today, 7)).order("due_date"),
    db.from("items").select("title").eq("status", "open").in("category", OPEN_CATEGORIES).limit(10),
    db.from("items").select("title, details").eq("category", "learning").eq("source_date", yesterday).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("items").select("title").eq("category", "success").eq("source_date", yesterday).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("items").select("title").eq("category", "failure").eq("source_date", yesterday).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    getHabitSummaries(db, today),
  ]);

  return {
    today,
    top_tasks: (topTasks.data ?? []) as MorningSnapshot["top_tasks"],
    deadlines_next_7d: (deadlines.data ?? []) as MorningSnapshot["deadlines_next_7d"],
    open_points: (openPoints.data ?? []) as { title: string }[],
    yesterday_learning: learning.data?.title ?? null,
    yesterday_success: success.data?.title ?? null,
    yesterday_failure: failure.data?.title ?? null,
    habits: habits.map((h) => ({ name: h.name, streak: h.streak })),
  };
}
