/**
 * Compact dark-mode bar chart visualizing real prediction activity grouped by date.
 */

export default function ActivityChart({ predictions = [] }) {
  const bucketsMap = new Map();
  for (const item of predictions) {
    if (!item?.created_at) continue;
    const date = new Date(item.created_at);
    if (Number.isNaN(date.getTime())) continue;
    const key = date.toISOString().slice(0, 10);
    const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const entry = bucketsMap.get(key) || { key, label, class_0: 0, class_1: 0, total: 0 };
    if (item.predicted_class === "class_0") entry.class_0 += 1;
    else entry.class_1 += 1;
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
          const c0Pct = (bucket.class_0 / maxTotal) * 100;
          const c1Pct = (bucket.class_1 / maxTotal) * 100;
          return (
            <div
              key={bucket.key}
              className="flex flex-1 flex-col items-center gap-2"
              title={`${bucket.label}: ${bucket.total} total (${bucket.class_0} class_0, ${bucket.class_1} class_1)`}
            >
              <span className="text-[11px] font-semibold text-slate-300 tabular-nums">
                {bucket.total}
              </span>
              <div className="flex h-28 w-full max-w-[44px] flex-col justify-end overflow-hidden rounded-t-lg bg-[#141F33]">
                {bucket.class_1 > 0 && (
                  <div
                    className="w-full bg-teal-400 transition-all"
                    style={{ height: `${Math.max(c1Pct, 6)}%` }}
                  />
                )}
                {bucket.class_0 > 0 && (
                  <div
                    className="w-full bg-blue-500 transition-all"
                    style={{ height: `${Math.max(c0Pct, 6)}%` }}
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
          class_0
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-teal-400" />
          class_1
        </span>
      </div>
    </div>
  );
}
