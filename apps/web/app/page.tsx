// Dashboard (server component). Reads aggregated data via the service-role
// client and renders the metrics strip, open points, habits, and reflection.

import { getDashboardData } from "@/lib/queries";
import { localDateStr } from "@/lib/time";
import { MetricCard } from "@/components/MetricCard";
import { OpenPoints } from "@/components/OpenPoints";
import { Habits } from "@/components/Habits";
import { Reflection } from "@/components/Reflection";
import { QuickAdd } from "@/components/QuickAdd";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const tz = process.env.USER_TIMEZONE ?? "UTC";
  const today = localDateStr(tz);
  const data = await getDashboardData(tz, today);
  const { metrics } = data;

  return (
    <main className="space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Today</h1>
          <p className="text-sm text-slate-500">{today}</p>
        </div>
        <form action="/api/auth/logout" method="post">
          <button className="text-sm text-slate-400 hover:text-slate-600">Sign out</button>
        </form>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <MetricCard label="Open points" value={metrics.openCount} />
        <MetricCard label="Closed today" value={metrics.closedToday} />
        <MetricCard label="Deadlines ≤7d" value={metrics.deadlines7d} accent={metrics.deadlines7d > 0} />
        <MetricCard label="Wins (wk)" value={metrics.winsThisWeek} />
        <MetricCard label="Failures (wk)" value={metrics.failuresThisWeek} />
      </section>

      <QuickAdd />
      <OpenPoints items={data.openPoints} />
      <Habits habits={data.habits} />
      <Reflection items={data.reflection} />
    </main>
  );
}
