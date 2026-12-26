/**
 * Futuristic Full-Analysis prediction card with radial probability gauges,
 * gradient meters, interactive 26-channel 10-20 montage matrix, and QC summary.
 */

import { useState } from "react";
import { Activity, ChevronDown, ChevronUp, Cpu, Layers, ShieldCheck } from "lucide-react";
import { Card } from "../ui/Card";
import { DisclaimerBanner } from "../ui/FormAndFeedback";
import HudMeter from "../ui/HudMeter";
import MontageGrid from "../ui/MontageGrid";
import RadialGauge from "../ui/RadialGauge";
import { formatDateTime, formatPercent } from "../../utils/format";

export default function PredictionResultCard({ prediction, compact = false }) {
  const [showChannels, setShowChannels] = useState(true);

  if (!prediction) return null;

  const meta = prediction.input_metadata || {};
  const probabilities = meta.participant_probabilities || {};
  const qc = meta.qc || {};
  const class0 = probabilities.class_0 ?? null;
  const class1 = probabilities.class_1 ?? null;
  const flaggedCount = qc.qc_flagged_epochs ?? 0;
  const flaggedPct = Number(qc.qc_flagged_percentage ?? 0);

  return (
    <Card className="overflow-hidden border-[#1B314A] bg-[#070E1A]">
      {/* Top analysis banner */}
      <div className="border-b border-[#182B42] bg-gradient-to-r from-[#081526] via-[#0B1E33] to-[#082430] px-6 py-5 text-white">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-300">
              « Full Analysis · Prediction #{prediction.id}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <h3 className="font-mono text-2xl font-bold tracking-tight text-white">
                {prediction.predicted_class}
              </h3>
              <span className="rounded-full bg-cyan-500/15 px-3 py-1 font-mono text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/35">
                {formatPercent(prediction.probability, 2)} confidence
              </span>
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-slate-300">
              {meta.filename || `Dataset #${meta.dataset_id ?? "—"}`} ·{" "}
              {meta.model_name || `Model #${prediction.model_id}`}{" "}
              {meta.model_version ? `v${meta.model_version}` : ""} ·{" "}
              {formatDateTime(prediction.created_at)}
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10">
            <Activity className="h-6 w-6 text-cyan-300" />
          </div>
        </div>
      </div>

      <div className="space-y-6 p-6">
        <DisclaimerBanner compact />

        {/* Twin circular radial probability gauges */}
        {class0 !== null && class1 !== null && (
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#172A40] bg-[#060C16] p-5 md:grid-cols-2">
            <RadialGauge
              value={class0 * 100}
              displayText={`${(class0 * 100).toFixed(0)}`}
              color={prediction.predicted_class === "class_0" ? "cyan" : "blue"}
              label="class_0 probability"
              sublabel={
                prediction.predicted_class === "class_0"
                  ? `Top output · ${formatPercent(class0, 2)}`
                  : `Secondary · ${formatPercent(class0, 2)}`
              }
            />
            <RadialGauge
              value={class1 * 100}
              displayText={`${(class1 * 100).toFixed(0)}`}
              color={prediction.predicted_class === "class_1" ? "teal" : "blue"}
              label="class_1 probability"
              sublabel={
                prediction.predicted_class === "class_1"
                  ? `Top output · ${formatPercent(class1, 2)}`
                  : `Secondary · ${formatPercent(class1, 2)}`
              }
            />
          </div>
        )}

        {/* Scientific telemetry readout chips */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#172A40] bg-[#060C16] p-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              <Layers className="h-3.5 w-3.5 text-cyan-400" />
              Epochs
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
              {meta.epochs_processed ?? qc.epochs_created ?? "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#172A40] bg-[#060C16] p-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-400" />
              QC Flagged
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
              {qc.qc_flagged_epochs != null
                ? `${flaggedCount} (${qc.qc_flagged_percentage ?? 0}%)`
                : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#172A40] bg-[#060C16] p-3.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-blue-400" />
              Duration
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
              {qc.recording_duration_seconds != null
                ? `${qc.recording_duration_seconds}s`
                : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#172A40] bg-[#060C16] p-3.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Dataset ID
            </p>
            <p className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
              #{meta.dataset_id ?? "—"}
            </p>
          </div>
        </div>

        {/* Gradient HUD meters */}
        {!compact && (
          <div className="space-y-3.5 rounded-xl border border-[#172A40] bg-[#060C16] p-4">
            <HudMeter
              label="Model Confidence"
              valueLabel={formatPercent(prediction.probability, 2)}
              percent={(Number(prediction.probability) || 0) * 100}
              gradient="from-cyan-400 via-teal-400 to-blue-500"
            />
            {qc.qc_flagged_percentage != null && (
              <HudMeter
                label={`QC Flagged Epochs (> ${qc.qc_threshold_peak_to_peak_uv ?? 200} µV)`}
                valueLabel={`${flaggedPct}%`}
                percent={flaggedPct}
                gradient="from-emerald-400 via-amber-400 to-rose-500"
              />
            )}
          </div>
        )}

        {/* EEG Quality Control Table + Interactive Montage Grid */}
        {!compact && Object.keys(qc).length > 0 && (
          <div className="space-y-4 rounded-xl border border-[#172A40] bg-[#060C16] p-4">
            <h4 className="font-mono text-xs font-semibold uppercase tracking-widest text-cyan-300">
              EEG Quality Control Telemetry
            </h4>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 font-mono text-xs sm:grid-cols-2">
              <div className="flex justify-between gap-2 border-b border-[#142235] pb-2">
                <dt className="text-slate-400">Original Sampling Rate</dt>
                <dd className="font-medium text-slate-100 tabular-nums">
                  {qc.original_sampling_rate_hz ?? "—"} Hz
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#142235] pb-2">
                <dt className="text-slate-400">Processed Sampling Rate</dt>
                <dd className="font-medium text-slate-100 tabular-nums">
                  {qc.processed_sampling_rate_hz ?? "—"} Hz
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#142235] pb-2">
                <dt className="text-slate-400">Peak-to-Peak Threshold</dt>
                <dd className="font-medium text-amber-300 tabular-nums">
                  ±{qc.qc_threshold_peak_to_peak_uv ?? "—"} µV
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-[#142235] pb-2">
                <dt className="text-slate-400">Epochs Created</dt>
                <dd className="font-medium text-slate-100 tabular-nums">
                  {qc.epochs_created ?? "—"}
                </dd>
              </div>
            </dl>

            {qc.qc_policy && (
              <p className="text-xs leading-relaxed text-slate-400">
                <span className="font-semibold text-slate-200">QC Policy:</span>{" "}
                {qc.qc_policy}
              </p>
            )}

            {Array.isArray(qc.channels_used) && qc.channels_used.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowChannels((prev) => !prev)}
                  className="mb-3 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-400 hover:text-cyan-300"
                >
                  {showChannels ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  {showChannels ? "Hide" : "Show"} {qc.channels_used.length}-Channel Montage
                </button>
                {showChannels && <MontageGrid channels={qc.channels_used} />}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
