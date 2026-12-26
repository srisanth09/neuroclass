/**
 * Interactive holographic cyan 26-channel 10-20 EEG scalp/brain HUD visual.
 * Displays the exact electrode montage required by ``ml_model/preprocessing.py``
 * without fabricating synthetic brainwave or fMRI diagnostic values.
 */

import { useState } from "react";

// Approximate normalized top-down 10-20 scalp coordinates (x, y in 0..240 SVG viewBox).
const ELECTRODE_COORDS = [
  { ch: "Fp1", x: 96, y: 42, region: "Frontal" },
  { ch: "Fp2", x: 144, y: 42, region: "Frontal" },
  { ch: "F7", x: 54, y: 68, region: "Frontal" },
  { ch: "F3", x: 86, y: 74, region: "Frontal" },
  { ch: "Fz", x: 120, y: 72, region: "Frontal" },
  { ch: "F4", x: 154, y: 74, region: "Frontal" },
  { ch: "F8", x: 186, y: 68, region: "Frontal" },
  { ch: "FC3", x: 80, y: 98, region: "Frontal" },
  { ch: "FCz", x: 120, y: 96, region: "Frontal" },
  { ch: "FC4", x: 160, y: 98, region: "Frontal" },
  { ch: "T7", x: 38, y: 122, region: "Temporal" },
  { ch: "C3", x: 76, y: 122, region: "Central" },
  { ch: "Cz", x: 120, y: 122, region: "Central" },
  { ch: "C4", x: 164, y: 122, region: "Central" },
  { ch: "T8", x: 202, y: 122, region: "Temporal" },
  { ch: "CP3", x: 80, y: 146, region: "Central" },
  { ch: "CPz", x: 120, y: 148, region: "Central" },
  { ch: "CP4", x: 160, y: 146, region: "Central" },
  { ch: "P7", x: 54, y: 174, region: "Parietal" },
  { ch: "P3", x: 86, y: 170, region: "Parietal" },
  { ch: "Pz", x: 120, y: 172, region: "Parietal" },
  { ch: "P4", x: 154, y: 170, region: "Parietal" },
  { ch: "P8", x: 186, y: 174, region: "Parietal" },
  { ch: "O1", x: 96, y: 198, region: "Occipital" },
  { ch: "Oz", x: 120, y: 204, region: "Occipital" },
  { ch: "O2", x: 144, y: 198, region: "Occipital" },
];

// Subtle structural mesh edges connecting nearby cortical sites.
const MESH_LINKS = [
  ["Fp1", "Fp2"], ["Fp1", "F3"], ["Fp2", "F4"], ["Fp1", "F7"], ["Fp2", "F8"],
  ["F7", "F3"], ["F3", "Fz"], ["Fz", "F4"], ["F4", "F8"],
  ["F3", "FC3"], ["Fz", "FCz"], ["F4", "FC4"],
  ["FC3", "FCz"], ["FCz", "FC4"], ["FC3", "C3"], ["FCz", "Cz"], ["FC4", "C4"],
  ["T7", "C3"], ["C3", "Cz"], ["Cz", "C4"], ["C4", "T8"],
  ["C3", "CP3"], ["Cz", "CPz"], ["C4", "CP4"],
  ["CP3", "CPz"], ["CPz", "CP4"], ["CP3", "P3"], ["CPz", "Pz"], ["CP4", "P4"],
  ["P7", "P3"], ["P3", "Pz"], ["Pz", "P4"], ["P4", "P8"],
  ["P3", "O1"], ["Pz", "Oz"], ["P4", "O2"], ["O1", "Oz"], ["Oz", "O2"],
  ["F7", "T7"], ["T7", "P7"], ["F8", "T8"], ["T8", "P8"],
];

const REGION_COLORS = {
  Frontal: "#22D3EE",
  Central: "#34D399",
  Temporal: "#FBBF24",
  Parietal: "#A78BFA",
  Occipital: "#FB7185",
};

const COORD_MAP = Object.fromEntries(ELECTRODE_COORDS.map((e) => [e.ch, e]));

export default function BrainHudVisual() {
  const [hovered, setHovered] = useState(null);

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex w-full max-w-[270px] items-center justify-center">
        <svg
          viewBox="0 0 240 240"
          className="h-auto w-full select-none"
          role="img"
          aria-label="26-channel 10-20 EEG montage"
        >
          <defs>
            <radialGradient id="brainGlow" cx="50%" cy="50%" r="48%">
              <stop offset="0%" stopColor="#0891B2" stopOpacity="0.28" />
              <stop offset="60%" stopColor="#0E7490" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#04080F" stopOpacity="0" />
            </radialGradient>
            <filter id="cyanGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer atmospheric radial glow */}
          <circle cx="120" cy="122" r="108" fill="url(#brainGlow)" />

          {/* Concentric polar HUD rings */}
          <circle cx="120" cy="122" r="106" fill="none" stroke="#16344B" strokeWidth="1" strokeDasharray="3 5" />
          <circle cx="120" cy="122" r="68" fill="none" stroke="#132A3E" strokeWidth="0.75" />
          <line x1="120" y1="16" x2="120" y2="228" stroke="#102436" strokeWidth="0.75" />
          <line x1="14" y1="122" x2="226" y2="122" stroke="#102436" strokeWidth="0.75" />

          {/* Nose indicator & ear contours */}
          <path d="M108 26 L120 11 L132 26" fill="none" stroke="#22D3EE" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M26 106 C17 110, 17 134, 26 138" fill="none" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="1.5" />
          <path d="M214 106 C223 110, 223 134, 214 138" fill="none" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="1.5" />

          {/* Stylized glowing left & right cortical hemispheres */}
          <ellipse cx="120" cy="122" rx="94" ry="96" fill="rgba(6, 22, 38, 0.55)" stroke="#22D3EE" strokeOpacity="0.55" strokeWidth="1.4" />
          <path
            d="M118 32 C80 34, 42 70, 42 122 C42 174, 78 210, 118 212"
            fill="none"
            stroke="#38BDF8"
            strokeOpacity="0.25"
            strokeWidth="1"
          />
          <path
            d="M122 32 C160 34, 198 70, 198 122 C198 174, 162 210, 122 212"
            fill="none"
            stroke="#38BDF8"
            strokeOpacity="0.25"
            strokeWidth="1"
          />

          {/* Subtle cortical mesh lines */}
          {MESH_LINKS.map(([a, b]) => {
            const p1 = COORD_MAP[a];
            const p2 = COORD_MAP[b];
            const highlighted = hovered && (hovered.ch === a || hovered.ch === b);
            return (
              <line
                key={`${a}-${b}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={highlighted ? "#22D3EE" : "#1D4D6B"}
                strokeOpacity={highlighted ? 0.9 : 0.55}
                strokeWidth={highlighted ? 1.4 : 0.8}
              />
            );
          })}

          {/* 26 real 10-20 electrode nodes */}
          {ELECTRODE_COORDS.map((node) => {
            const active = hovered?.ch === node.ch;
            const fill = REGION_COLORS[node.region];
            return (
              <g
                key={node.ch}
                onMouseEnter={() => setHovered(node)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={active ? 9 : 6}
                  fill={fill}
                  fillOpacity={active ? 0.3 : 0.14}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={active ? 4.2 : 2.8}
                  fill={fill}
                  filter="url(#cyanGlow)"
                />
                <text
                  x={node.x}
                  y={node.y - 7}
                  textAnchor="middle"
                  fill={active ? "#FFFFFF" : "#94A3B8"}
                  fontSize="6.5"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {node.ch}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 min-h-[1.25rem] text-center font-mono text-[11px] text-cyan-300">
        {hovered
          ? `${hovered.ch} · ${hovered.region} Cortex · Active 10–20 Channel`
          : "Hover an electrode to inspect the 26-channel montage"}
      </div>
    </div>
  );
}
