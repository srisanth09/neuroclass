/**
 * Circular SVG radial progress gauge styled after medical imaging HUD readouts.
 * Used for real confidence percentages, class probabilities, and QC pass rates.
 */

export default function RadialGauge({
  value = 0,
  label,
  sublabel,
  color = "cyan",
  size = 92,
  strokeWidth = 7,
  displayText,
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(Number(value)) ? Number(value) : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const palette = {
    cyan: { stroke: "#22D3EE", track: "#132A3A", glow: "rgba(34, 211, 238, 0.35)", text: "text-cyan-300" },
    blue: { stroke: "#3B82F6", track: "#13223A", glow: "rgba(59, 130, 246, 0.35)", text: "text-blue-300" },
    teal: { stroke: "#2DD4BF", track: "#102C2E", glow: "rgba(45, 212, 191, 0.35)", text: "text-teal-300" },
    amber: { stroke: "#F59E0B", track: "#2B2214", glow: "rgba(245, 158, 11, 0.35)", text: "text-amber-300" },
  };
  const colors = palette[color] || palette.cyan;

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={colors.track}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={colors.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              filter: `drop-shadow(0 0 6px ${colors.glow})`,
              transition: "stroke-dashoffset 600ms ease-out",
            }}
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className={`font-mono text-lg font-semibold tabular-nums ${colors.text}`}>
            {displayText ?? `${Math.round(clamped)}`}
          </span>
        </div>
      </div>

      {(label || sublabel) && (
        <div className="min-w-0">
          {label && (
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-300">
              {label}
            </p>
          )}
          {sublabel && (
            <p className="mt-0.5 text-xs leading-snug text-slate-400">{sublabel}</p>
          )}
        </div>
      )}
    </div>
  );
}
