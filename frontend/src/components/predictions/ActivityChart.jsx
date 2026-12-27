/**
 * Compact dark-mode bar chart visualizing real prediction activity grouped by date.
 */

import { formatClassLabel } from "../../utils/format";

export default function ActivityChart({ predictions = [] }) {
  const bucketsMap = new Map();
  for (const item of predictions) {
    if (!item?.created_at) continue;
    const date = new Date(item.created_at);
    if (Number.isNaN(date.getTime())) continue;
    const key = date.toISOString().slice(0, 10);
    const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const entry = bucketsMap.get(key) || { key, label, healthy: 0, adhd: 0, total: 0 };
    if (formatClassLabel(item.predicted_class) === "Healthy") entry.healthy += 1;
    else entry.adhd += 1;
    entry.total += 1;
    bucketsMap.set(key, entry);
  }

  const buckets = Array.from(bucketsMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-7);

  if (buckets.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-sm text-slate-400">
        No prediction activity recorded yet.
      </div>
    );
  }

  const maxTotal = Math.max(...buckets.map((b) => b.total), 1);

  return (
    <div>
      <div className="flex h-44 items-end gap-3 px-2 pt-4">
        {buckets.map((bucket) => {
          const healthyPct = (bucket.healthy / maxTotal) * 100;
          const adhdPct = (bucket.adhd / maxTotal) * 100;
          return (
            <div
              key={bucket.key}
              className="flex flex-1 flex-col items-center gap-2"
              title={`${bucket.label}: ${bucket.total} total (${bucket.healthy} Healthy, ${bucket.adhd} ADHD)`}
            >
              <span className="text-[11px] font-semibold text-slate-300 tabular-nums">
                {bucket.total}
              </span>
              <div className="flex h-28 w-full max-w-[44px] flex-col justify-end overflow-hidden rounded-t-lg bg-[#141F33]">
                {bucket.adhd > 0 && (
                  <div
                    className="w-full bg-teal-400 transition-all"
                    style={{ height: `${Math.max(adhdPct, 6)}%` }}
                  />
                )}
                {bucket.healthy > 0 && (
                  <div
                    className="w-full bg-blue-500 transition-all"
                    style={{ height: `${Math.max(healthyPct, 6)}%` }}
                  />
                )}
              </div>
              <span className="whitespace-nowrap text-[11px] font-medium text-slate-400">
                {bucket.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-center gap-5 border-t border-[#1A263A] pt-3 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
          Healthy
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-teal-400" />
          ADHD
        </span>
      </div>
    </div>
  );
}
