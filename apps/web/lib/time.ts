// Timezone helpers built on Intl (work in both Node and the Edge runtime).
// Vercel Cron fires in UTC; these let each handler reason in the user's local
// time so "today" and the send-windows are correct.

interface LocalParts {
  localDate: string; // YYYY-MM-DD in the given tz
  minutes: number; // minutes since local midnight
}

export function localParts(tz: string, date: Date = new Date()): LocalParts {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  const minutes = parseInt(parts.hour, 10) * 60 + parseInt(parts.minute, 10);
  return { localDate, minutes };
}

export function localDateStr(tz: string, date: Date = new Date()): string {
  return localParts(tz, date).localDate;
}

/** True if "now" in tz is within `slackMin` minutes after `target` ("HH:mm"). */
export function withinWindow(tz: string, target: string, slackMin = 30): boolean {
  const { minutes } = localParts(tz);
  const [h, m] = target.split(":").map(Number);
  const t = h * 60 + m;
  return minutes >= t && minutes < t + slackMin;
}

/** Shift a YYYY-MM-DD date string by N days (calendar math, tz-agnostic). */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
