/**
 * Main authenticated HUD workspace shell with subtle coordinate grid canvas
 * and compact scientific footer status bar.
 */

import { useState } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";

const ROUTE_META = {
  "/dashboard": {
    title: "Full Analysis Dashboard",
    subtitle: "Live telemetry across EEG datasets, CNN-Transformer runs, and QC metrics",
  },
  "/datasets": {
    title: "Dataset Management",
    subtitle: "Upload and manage BDF, EDF, and FIF EEG recordings",
  },
  "/predict": {
    title: "EEG Prediction Console",
    subtitle: "Preprocess 26-channel recordings and execute CNN-Transformer inference",
  },
  "/predictions": {
    title: "Prediction History",
    subtitle: "Search, filter, and inspect past model inference outputs",
  },
  "/admin/users": {
    title: "User Management",
    subtitle: "Manage researcher accounts, roles, and access status",
  },
  "/admin/models": {
    title: "ML Model Registry",
    subtitle: "Register, activate, and govern CNN-Transformer checkpoints",
  },
  "/admin/audit-logs": {
    title: "Audit Logs",
    subtitle: "Immutable security and activity trail across platform operations",
  },
  "/profile": {
    title: "Account Profile",
    subtitle: "View your account identity, role permissions, and session settings",
  },
};

export default function AppLayout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const meta = ROUTE_META[location.pathname] || {
    title: "NeuroClass",
    subtitle: "EEG-Based ADHD Classification Research Platform",
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#04080F]">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Navbar
          title={meta.title}
          subtitle={meta.subtitle}
          onMenuClick={() => setMobileOpen(true)}
        />
        <main className="bg-neuro-grid flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
        <footer className="flex items-center justify-between gap-4 border-t border-[#14253A] bg-[#050A13] px-4 py-1.5 font-mono text-[10px] text-slate-500 sm:px-6 lg:px-8">
          <span className="truncate">
            NeuroClass · CNN-Transformer · Notch 50 Hz · Bandpass 1–45 Hz · Flag-only QC
          </span>
          <span className="shrink-0 text-amber-400/90">Not a medical device</span>
        </footer>
      </div>
    </div>
  );
}
