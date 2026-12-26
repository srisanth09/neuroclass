/**
 * Interactive 26-channel 10-20 EEG montage matrix inspired by real-time EEG
 * workstation channel bars. Displays exact channel identifiers verified by the
 * backend preprocessing pipeline (no fabricated waveform signals).
 */

const CHANNEL_COLORS = {
  Frontal: "border-cyan-500/40 bg-cyan-500/10 text-cyan-200",
  Central: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  Temporal: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  Parietal: "border-violet-500/40 bg-violet-500/10 text-violet-200",
  Occipital: "border-rose-500/40 bg-rose-500/10 text-rose-200",
};

const REGION_BY_PREFIX = (ch = "") => {
  if (ch.startsWith("Fp") || ch.startsWith("F")) return "Frontal";
  if (ch.startsWith("T")) return "Temporal";
  if (ch.startsWith("C")) return "Central";
  if (ch.startsWith("P")) return "Parietal";
  if (ch.startsWith("O")) return "Occipital";
  return "Central";
};

const STANDARD_26_CHANNELS = [
  "Fp1", "Fp2", "F7", "F3", "Fz", "F4", "F8", "FC3", "FCz", "FC4",
  "T7", "C3", "Cz", "C4", "T8", "CP3", "CPz", "CP4", "P7", "P3",
  "Pz", "P4", "P8", "O1", "Oz", "O2",
];

export default function MontageGrid({ channels = STANDARD_26_CHANNELS, compact = false }) {
  const list = Array.isArray(channels) && channels.length > 0 ? channels : STANDARD_26_CHANNELS;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        <span>10–20 Montage · {list.length} EEG Channels</span>
        <div className="flex flex-wrap items-center gap-3">
          {Object.entries(CHANNEL_COLORS).map(([region]) => {
            const dot =
              region === "Frontal"
                ? "bg-cyan-400"
                : region === "Central"
                  ? "bg-emerald-400"
                  : region === "Temporal"
                    ? "bg-amber-400"
                    : region === "Parietal"
                      ? "bg-violet-400"
                      : "bg-rose-400";
            return (
              <span key={region} className="inline-flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                {region}
              </span>
            );
          })}
        </div>
      </div>

      <div
        className={`grid gap-1.5 ${
          compact
            ? "grid-cols-6 sm:grid-cols-9 md:grid-cols-13"
            : "grid-cols-5 sm:grid-cols-7 lg:grid-cols-9"
        }`}
      >
        {list.map((ch, idx) => {
          const region = REGION_BY_PREFIX(ch);
          return (
            <div
              key={ch}
              title={`${ch} (${region}) · Channel #${idx + 1}`}
              className={`flex items-center justify-between rounded-md border px-2 py-1 font-mono text-[11px] font-medium ${CHANNEL_COLORS[region]}`}
            >
              <span>{ch}</span>
              <span className="text-[9px] opacity-60">{idx + 1}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
