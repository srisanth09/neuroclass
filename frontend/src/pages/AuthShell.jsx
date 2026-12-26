/**
 * Full-bleed split-screen authentication shell with atmospheric neural/helix
 * artwork on the left and a deep obsidian form canvas on the right.
 */

import { Activity, BrainCircuit, Cpu, ShieldCheck } from "lucide-react";
import authNeuralBg from "../assets/auth-neural-bg.jpg";

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen bg-[#06080D] text-slate-100">
      {/* Left atmospheric brand & artwork panel */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden lg:flex">
        <img
          src={authNeuralBg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Subtle dark gradient scrim keeps white typography crisp */}
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#0E1E2E]/70 via-[#152B40]/50 to-[#0C1A28]/75"
          aria-hidden="true"
        />

        {/* Brand mark */}
        <div className="relative z-10 p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] shadow-lg shadow-blue-950/60">
              <BrainCircuit className="h-5.5 w-5.5 text-white" aria-hidden="true" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              NeuroClass
            </span>
          </div>
        </div>

        {/* Hero messaging & feature highlights */}
        <div className="relative z-10 max-w-lg px-10">
          <h1 className="text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-[2.75rem]">
            Smarter EEG research,
            <br />
            <span className="text-[#6EA8FE]">designed for you.</span>
          </h1>
          <p className="mt-5 text-[15px] leading-relaxed text-slate-200/90">
            Upload multi-channel BDF recordings, run standardized MNE preprocessing,
            and evaluate CNN-Transformer inference with transparent quality control.
          </p>

          <ul className="mt-8 space-y-4 text-sm text-slate-100/95">
            <li className="flex items-center gap-3">
              <Cpu className="h-4.5 w-4.5 shrink-0 text-[#7DB4FF]" aria-hidden="true" />
              <span>AI-Powered CNN-Transformer Inference</span>
            </li>
            <li className="flex items-center gap-3">
              <ShieldCheck
                className="h-4.5 w-4.5 shrink-0 text-[#7DB4FF]"
                aria-hidden="true"
              />
              <span>Secure &amp; Encrypted Research Data</span>
            </li>
            <li className="flex items-center gap-3">
              <Activity
                className="h-4.5 w-4.5 shrink-0 text-[#7DB4FF]"
                aria-hidden="true"
              />
              <span>Automated EEG Quality Control Metrics</span>
            </li>
          </ul>
        </div>

        {/* Footer attribution */}
        <div className="relative z-10 p-10 text-xs text-slate-300/80">
          © 2026 NeuroClass Research. Academic use only — not for clinical diagnosis.
        </div>
      </div>

      {/* Right obsidian form panel */}
      <div className="flex w-full flex-col items-center justify-center bg-[#06080D] px-6 py-12 lg:w-1/2 lg:px-14">
        <div className="mb-8 flex items-center gap-3 lg:hidden">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] shadow-lg shadow-blue-950/60">
            <BrainCircuit className="h-5.5 w-5.5 text-white" aria-hidden="true" />
          </div>
          <span className="text-xl font-bold tracking-tight text-white">
            NeuroClass
          </span>
        </div>

        <div className="w-full max-w-md">
          <div className="mb-7">
            <h2 className="text-3xl font-bold tracking-tight text-white">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-2 text-sm text-slate-400">{subtitle}</p>
            )}
          </div>

          {children}

          {footer && (
            <div className="mt-7 text-center text-sm text-slate-400">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
