/**
 * Obsidian-slate card containers and KPI StatCard components.
 */

export function Card({ children, className = "" }) {
  return (
    <div
      className={`rounded-2xl border border-[#193048] bg-[#070E1A]/95 shadow-lg shadow-black/30 ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = "" }) {
  return (
    <div
      className={`flex flex-col gap-2 border-b border-[#14253A] px-6 py-4 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div>
        <h2 className="text-base font-semibold text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const ACCENT_STYLES = {
  blue: "bg-blue-500/15 text-blue-400 ring-blue-400/25",
  teal: "bg-teal-500/15 text-teal-400 ring-teal-400/25",
  indigo: "bg-indigo-500/15 text-indigo-400 ring-indigo-400/25",
  emerald: "bg-emerald-500/15 text-emerald-400 ring-emerald-400/25",
  amber: "bg-amber-500/15 text-amber-400 ring-amber-400/25",
};

export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  accent = "blue",
  loading = false,
}) {
  return (
    <Card className="p-5 transition-colors hover:border-[#2B3F5E]">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-8 w-20 animate-pulse rounded-md bg-[#162235]" />
          ) : (
            <p className="mt-1.5 truncate text-2xl font-semibold tracking-tight text-white tabular-nums">
              {value}
            </p>
          )}
          {helper && (
            <p className="mt-1 truncate text-xs text-slate-400">{helper}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${ACCENT_STYLES[accent] || ACCENT_STYLES.blue}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </Card>
  );
}
