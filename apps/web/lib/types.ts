// Domain types — mirror the enums/tables in supabase/schema.sql.
// Keep this file in sync with the schema; it's the shared contract between the
// categorizer, the API routes, and the dashboard.

export type ItemCategory =
  | "task"
  | "complicated_task"
  | "deadline"
  | "pending"
  | "completed_task"
  | "learning"
  | "success"
  | "failure"
  | "habit"
  | "note";

export type ItemStatus = "open" | "done" | "closed" | "archived";

export type CaptureSource = "telegram" | "web" | "api";
export type CaptureInput = "voice" | "text";
export type CaptureStatus = "pending" | "processing" | "processed" | "failed";

export type BriefingType = "closing" | "morning";

// One atomic unit produced by the categorizer and stored in `items`.
export interface Item {
  id?: string;
  capture_id?: string | null;
  category: ItemCategory;
  title: string;
  details?: string | null;
  status?: ItemStatus;
  priority?: number | null; // 1 (high) .. 5 (low)
  due_date?: string | null; // ISO date
  completed_at?: string | null;
  tags?: string[];
  confidence?: number | null; // 0..1
  source_date?: string; // ISO date this item "belongs to"
}

// What the categorizer returns (validated before insert).
export interface CategorizeResult {
  items: Item[];
}

// Snapshot shapes handed to Claude for the daily messages.
export interface ClosingSnapshot {
  date: string;
  completed: { title: string }[];
  still_open: { title: string; category: ItemCategory; due_date?: string | null }[];
  deadlines_tomorrow: { title: string }[];
  habits_done: string[];
  habits_missed: string[];
}

export interface MorningSnapshot {
  today: string;
  top_tasks: { title: string; priority?: number | null }[];
  deadlines_next_7d: { title: string; due_date: string }[];
  open_points: { title: string }[];
  yesterday_learning?: string | null;
  yesterday_success?: string | null;
  yesterday_failure?: string | null;
  habits: { name: string; streak: number }[];
}
