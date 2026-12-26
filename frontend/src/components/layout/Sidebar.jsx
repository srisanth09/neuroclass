/**
 * Obsidian-dark SaaS navigation sidebar with role-aware links and mobile drawer support.
 */

import { NavLink } from "react-router-dom";
import {
  Activity,
  BrainCircuit,
  Cpu,
  Database,
  History,
  LayoutDashboard,
  LogOut,
  ScrollText,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export function BrandLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] shadow-lg shadow-blue-900/40">
        <BrainCircuit className="h-5 w-5 text-white" aria-hidden="true" />
      </div>
      {!compact && (
        <div className="min-w-0">
          <p className="truncate text-base font-bold tracking-tight text-white">
            NeuroClass
          </p>
          <p className="truncate text-[10px] font-medium uppercase tracking-widest text-blue-300/80">
            EEG AI Research
          </p>
        </div>
      )}
    </div>
  );
}

function SidebarSection({ label, items, onNavigate }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-6 first:mt-0">
      <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
        {label}
      </p>
      <nav className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? "bg-[#2563EB]/20 text-blue-300 ring-1 ring-inset ring-blue-500/35"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export default function Sidebar({ mobileOpen, onClose }) {
  const { user, roleName, isAdmin, isResearcherOrAdmin, logout } = useAuth();

  const mainItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    ...(isResearcherOrAdmin
      ? [
          { to: "/datasets", label: "Datasets", icon: Database },
          { to: "/predict", label: "Run Prediction", icon: Activity },
        ]
      : []),
    { to: "/predictions", label: "Prediction History", icon: History },
  ];

  const adminItems = isAdmin
    ? [
        { to: "/admin/users", label: "Users", icon: Users },
        { to: "/admin/models", label: "ML Models", icon: Cpu },
        { to: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText },
      ]
    : [];

  const accountItems = [{ to: "/profile", label: "Profile", icon: UserCircle2 }];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#080D17] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-[#162033] px-5">
        <BrandLogo />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <SidebarSection label="Workspace" items={mainItems} onNavigate={onClose} />
        <SidebarSection
          label="Administration"
          items={adminItems}
          onNavigate={onClose}
        />
        <SidebarSection label="Account" items={accountItems} onNavigate={onClose} />
      </div>

      <div className="border-t border-[#162033] p-4">
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-[#1E2C42] bg-[#0D1524] px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-xs font-semibold text-blue-300 ring-1 ring-blue-400/35">
            {(user?.name || "U").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">
              {user?.name || "Account"}
            </p>
            <p className="truncate text-[11px] text-slate-400">{roleName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#22324A] bg-[#0E1625] px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-[#162033] lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-[#162033] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
