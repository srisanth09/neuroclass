/**
 * Subtle scientific gradient meter bar inspired by diagnostic HUD displays.
 */

export default function HudMeter({
  label,
  valueLabel,
  percent = 0,
  gradient = "from-cyan-400 via-teal-400 to-blue-500",
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(Number(percent)) ? Number(percent) : 0));

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="font-mono uppercase tracking-wider text-slate-300">
          {label}
        </span>
        <span className="font-mono font-semibold text-cyan-200 tabular-nums">
          {valueLabel}
        </span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#102030] ring-1 ring-inset ring-[#1C3248]">
        <div
          className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${gradient}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
