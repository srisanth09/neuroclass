/**
 * Reusable dark-theme button component with vibrant blue/teal accents and loading state.
 */

import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-[#2563EB] text-white shadow-sm shadow-blue-950/50 hover:bg-[#3B82F6] focus-visible:ring-blue-400 disabled:bg-blue-900/50 disabled:text-blue-200/50",
  teal:
    "bg-[#0D9488] text-white shadow-sm shadow-teal-950/50 hover:bg-[#14B8A6] focus-visible:ring-teal-400 disabled:bg-teal-900/50 disabled:text-teal-200/50",
  secondary:
    "bg-[#131E30] text-slate-200 ring-1 ring-inset ring-[#2A3B54] hover:bg-[#1B2A42] hover:text-white focus-visible:ring-blue-400 disabled:text-slate-500",
  danger:
    "bg-rose-600 text-white shadow-sm hover:bg-rose-500 focus-visible:ring-rose-400 disabled:bg-rose-900/50 disabled:text-rose-200/50",
  ghost:
    "bg-transparent text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:ring-blue-400 disabled:text-slate-600",
};

const SIZES = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-5 py-3 text-sm",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  icon: Icon,
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090F] disabled:cursor-not-allowed ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
}
