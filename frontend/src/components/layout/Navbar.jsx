/**
 * Top scientific telemetry navbar showing route title, real EEG pipeline spec
 * pills, live backend connectivity badge, and authenticated role chip.
 */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Menu } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { healthApi } from "../../services/endpoints";
import { RoleBadge } from "../ui/Badge";

export default function Navbar({ title, subtitle, onMenuClick }) {
  const { user, roleName } = useAuth();
  const [apiOnline, setApiOnline] = useState(null);

  useEffect(() => {
    let active = true;
    healthApi
      .check()
      .then((data) => {
        if (active) setApiOnline(data?.status === "healthy");
      })
      .catch(() => {
        if (active) setApiOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#14253A] bg-[#050A13]/92 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden truncate text-[11px] text-slate-400 sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {/* Compact PiEEG-style preprocessing telemetry pills (matches ml_model/preprocessing.py) */}
        <div className="hidden items-center gap-1.5 font-mono text-[10px] text-slate-300 xl:flex">
          <span className="rounded border border-[#1B314A] bg-[#0A1524] px-2 py-0.5 text-cyan-300">
            26 CH
          </span>
          <span className="rounded border border-[#1B314A] bg-[#0A1524] px-2 py-0.5">
            250 Hz
          </span>
          <span className="rounded border border-[#1B314A] bg-[#0A1524] px-2 py-0.5">
            1–45 Hz
          </span>
          <span className="rounded border border-[#1B314A] bg-[#0A1524] px-2 py-0.5">
            4s Window
          </span>
          <span className="rounded border border-[#1B314A] bg-[#0A1524] px-2 py-0.5 text-amber-300">
            ±200 µV QC
          </span>
        </div>

        {apiOnline !== null && (
          <div
            className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-medium ring-1 ring-inset sm:inline-flex ${
              apiOnline
                ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/35"
                : "bg-rose-500/10 text-rose-300 ring-rose-500/35"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiOnline ? "bg-emerald-400 shadow-[0_0_6px_#34d399]" : "bg-rose-400"
              }`}
            />
            {apiOnline ? "LIVE" : "OFFLINE"}
          </div>
        )}

        <Link
          to="/profile"
          className="flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/5"
        >
          <span className="hidden text-right text-xs sm:block">
            <span className="block font-medium text-slate-200">{user?.name}</span>
          </span>
          <RoleBadge role={roleName} />
        </Link>
      </div>
    </header>
  );
}
