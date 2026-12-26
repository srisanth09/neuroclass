/**
 * Semantic dark-mode badge component for roles, formats, status, and prediction classes.
 */

const VARIANT_CLASSES = {
  blue: "bg-blue-500/15 text-blue-300 ring-blue-400/30",
  teal: "bg-teal-500/15 text-teal-300 ring-teal-400/30",
  emerald: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  amber: "bg-amber-500/15 text-amber-300 ring-amber-400/30",
  rose: "bg-rose-500/15 text-rose-300 ring-rose-400/30",
  slate: "bg-slate-500/15 text-slate-300 ring-slate-400/25",
  navy: "bg-indigo-500/20 text-indigo-200 ring-indigo-400/35",
};

export default function Badge({ children, variant = "slate", className = "" }) {
  const style = VARIANT_CLASSES[variant] || VARIANT_CLASSES.slate;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style} ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Convenience role badge using consistent healthcare AI dark-theme accents.
 */
export function RoleBadge({ role }) {
  const variant =
    role === "Admin" ? "navy" : role === "Researcher" ? "teal" : "blue";
  return <Badge variant={variant}>{role || "User"}</Badge>;
}
