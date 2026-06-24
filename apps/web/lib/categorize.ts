// Transcript -> structured items via Claude. Validate before persisting.
//
// STUB: shows the call shape and validation seam; wire up during Phase 1.

import Anthropic from "@anthropic-ai/sdk";
import { categorizeSystemPrompt } from "./prompts";
import type { CategorizeResult, Item, ItemCategory } from "./types";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.CLAUDE_CATEGORIZE_MODEL ?? "claude-haiku-4-5-20251001";

const CATEGORIES: ItemCategory[] = [
  "task", "complicated_task", "deadline", "pending", "completed_task",
  "learning", "success", "failure", "habit", "note",
];

export async function categorize(
  transcript: string,
  opts: { today: string; timezone: string; habitNames: string[] }
): Promise<Item[]> {
  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: categorizeSystemPrompt(opts),
    messages: [{ role: "user", content: transcript }],
  });

  const text = msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  return validate(text);
}

// Parse + defend against malformed output. On failure, degrade to a single note
// so a capture is never silently lost.
function validate(raw: string): Item[] {
  try {
    const json = JSON.parse(extractJson(raw)) as CategorizeResult;
    return json.items
      .filter((it) => it && typeof it.title === "string")
      .map((it) => ({
        ...it,
        category: CATEGORIES.includes(it.category) ? it.category : "note",
        tags: it.tags ?? [],
      }));
  } catch {
    return [{ category: "note", title: raw.slice(0, 280), confidence: 0, tags: [] }];
  }
}

function extractJson(s: string): string {
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  return start >= 0 && end > start ? s.slice(start, end + 1) : s;
}
