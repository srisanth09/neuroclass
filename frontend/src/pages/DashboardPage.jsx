/**
 * Full-Analysis Neuro-HUD dashboard displaying 100% live metrics from FastAPI.
 *
 * Combines the holographic 26-channel 10-20 montage visual, radial probability/QC
 * gauges, gradient meters, daily prediction activity, and recent workspace logs.
 */

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  History,
  Upload,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { datasetsApi, modelsApi, predictionsApi } from "../services/endpoints";
import Badge, { RoleBadge } from "../components/ui/Badge";
import BrainHudVisual from "../components/ui/BrainHudVisual";
import Button from "../components/ui/Button";
import { Card, CardHeader, StatCard } from "../components/ui/Card";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorAlert,
} from "../components/ui/FormAndFeedback";
import HudMeter from "../components/ui/HudMeter";
import RadialGauge from "../components/ui/RadialGauge";
import ActivityChart from "../components/predictions/ActivityChart";
import {
  extractErrorMessage,
  formatBytes,
  formatDateTime,
  formatPercent,
} from "../utils/format";

export default function DashboardPage() {
  const { user, roleName, isResearcherOrAdmin } = useAuth();

  const [datasets, setDatasets] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const requests = [predictionsApi.list()];
        if (isResearcherOrAdmin) {
          requests.push(datasetsApi.list(), modelsApi.list());
        }

        const [predData, datasetData = [], modelData = []] = await Promise.all(requests);
        if (!active) return;
        setPredictions(predData || []);
        setDatasets(datasetData || []);
        setModels(modelData || []);
      } catch (err) {
        if (!active) return;
        setError(extractErrorMessage(err, "Failed to load dashboard statistics."));
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [isResearcherOrAdmin, reloadKey]);

  const activeModel = models.find((model) => model.is_active) || null;
  const class0Count = predictions.filter((p) => p.predicted_class === "class_0").length;
  const class1Count = predictions.filter((p) => p.predicted_class === "class_1").length;
  const avgConfidence =
    predictions.length > 0
      ? predictions.reduce((sum, p) => sum + (Number(p.probability) || 0), 0) /
        predictions.length
      : null;

  // Compute real epoch & QC aggregates across stored predictions.
  const totalEpochs = predictions.reduce(
    (sum, p) => sum + Number(p.input_metadata?.epochs_processed ?? p.input_metadata?.qc?.epochs_created ?? 0),
    0
  );
  const totalFlagged = predictions.reduce(
    (sum, p) => sum + Number(p.input_metadata?.qc?.qc_flagged_epochs ?? 0),
    0
  );
  const cleanEpochRate =
    totalEpochs > 0 ? ((totalEpochs - totalFlagged) / totalEpochs) * 100 : null;

  const class0Pct = predictions.length > 0 ? (class0Count / predictions.length) * 100 : 0;
  const class1Pct = predictions.length > 0 ? (class1Count / predictions.length) * 100 : 0;

  return (
    <div className="space-y-6">
      <ErrorAlert message={error} onRetry={loadDashboard} />

      {/* Top Full-Analysis HUD Hero Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Interactive 26-Channel Holographic Brain Montage */}
        <Card className="hud-corners flex flex-col justify-between border-[#193048] bg-[#060C16]/95 p-6 xl:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-400">
                « Full Analysis
              </p>
              <h2 className="mt-1 text-lg font-semibold text-white">
                Welcome back, {user?.name}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {isResearcherOrAdmin
                  ? "Standardized 10–20 EEG research workstation"
                  : "Prediction history viewer · Researcher+ required for uploads"}
              </p>
            </div>
            <RoleBadge role={roleName} />
          </div>

          <div className="my-4">
            <BrainHudVisual />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#15283C] pt-4">
            <div className="font-mono text-[10px] text-slate-400">
              <span className="text-cyan-300">{totalEpochs}</span> EPOCHS PROCESSED ·{" "}
              <span className="text-amber-300">{totalFlagged}</span> QC FLAGGED
            </div>
            {isResearcherOrAdmin && (
              <div className="flex gap-2">
                <Link to="/datasets">
                  <Button variant="secondary" icon={Upload} size="sm">
                    Upload
                  </Button>
                </Link>
                <Link to="/predict">
                  <Button variant="primary" icon={Activity} size="sm">
                    Run Prediction
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </Card>

        {/* Right: Radial Diagnostic Gauges, Gradient Meters & KPI Row */}
        <div className="flex flex-col gap-5 xl:col-span-7">
          {/* Top KPI strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Datasets"
              value={isResearcherOrAdmin ? datasets.length : "Restricted"}
              helper={
                isResearcherOrAdmin
                  ? `${datasets.filter((d) => d.file_format === "bdf").length} BDF ready`
                  : "Researcher+ required"
              }
              icon={Database}
              accent="blue"
              loading={loading}
            />
            <StatCard
              label="Total Predictions"
              value={predictions.length}
              helper={
                predictions.length > 0
                  ? `${class0Count} c0 · ${class1Count} c1`
                  : "No runs yet"
              }
              icon={History}
              accent="teal"
              loading={loading}
            />
            <StatCard
              label="Active ML Model"
              value={
                isResearcherOrAdmin
                  ? activeModel
                    ? activeModel.model_name
                    : "None"
                  : "Managed"
              }
              helper={
                isResearcherOrAdmin
                  ? activeModel
                    ? `Version ${activeModel.version}`
                    : "Activate a model"
                  : "Admin managed"
              }
              icon={Cpu}
              accent="indigo"
              loading={loading}
            />
            <StatCard
              label="Avg. Confidence"
              value={avgConfidence !== null ? formatPercent(avgConfidence, 1) : "—"}
              helper="Stored predictions"
              icon={Activity}
              accent="emerald"
              loading={loading}
            />
          </div>

          {/* Radial Gauges Panel */}
          <Card className="border-[#193048] bg-[#070E1A]/95 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
                Model &amp; Signal Quality Telemetry
              </h3>
              <span className="font-mono text-[10px] text-slate-400">
                REAL-TIME FROM STORED RUNS
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <RadialGauge
                value={avgConfidence !== null ? avgConfidence * 100 : 0}
                displayText={avgConfidence !== null ? `${(avgConfidence * 100).toFixed(0)}` : "—"}
                color="cyan"
                label="Mean Confidence"
                sublabel={
                  avgConfidence !== null
                    ? `${formatPercent(avgConfidence, 1)} across ${predictions.length} run${predictions.length === 1 ? "" : "s"}`
                    : "Run inference to populate"
                }
              />
              <RadialGauge
                value={cleanEpochRate !== null ? cleanEpochRate : 0}
                displayText={cleanEpochRate !== null ? `${Math.round(cleanEpochRate)}` : "—"}
                color="teal"
                label="QC Clean Epochs"
                sublabel={
                  totalEpochs > 0
                    ? `${totalEpochs - totalFlagged}/${totalEpochs} epochs ≤ 200 µV`
                    : "No QC metrics recorded yet"
                }
              />
            </div>

            {/* Class Distribution Gradient Meters */}
            <div className="mt-6 space-y-3 border-t border-[#14253A] pt-4">
              <HudMeter
                label="class_0 Share"
                valueLabel={`${class0Count} (${class0Pct.toFixed(0)}%)`}
                percent={class0Pct}
                gradient="from-blue-500 via-cyan-400 to-teal-400"
              />
              <HudMeter
                label="class_1 Share"
                valueLabel={`${class1Count} (${class1Pct.toFixed(0)}%)`}
                percent={class1Pct}
                gradient="from-teal-400 via-amber-400 to-rose-500"
              />
            </div>
          </Card>

          <DisclaimerBanner compact />
        </div>
      </div>

      {/* Prediction Activity Chart + Account Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="border-[#193048] bg-[#070E1A]/95 lg:col-span-2">
          <CardHeader
            title="Prediction Activity"
            subtitle="Daily count of inference runs grouped by output class"
          />
          <div className="p-6">
            {loading ? (
              <div className="h-44 animate-pulse rounded-xl bg-[#102033]" />
            ) : (
              <ActivityChart predictions={predictions} />
            )}
          </div>
        </Card>

        <Card className="border-[#193048] bg-[#070E1A]/95">
          <CardHeader
            title="Pipeline Spec"
            subtitle="Active CNN-Transformer preprocessing"
          />
          <div className="space-y-3 p-6 font-mono text-xs">
            <div className="flex items-center justify-between gap-2 border-b border-[#142235] pb-2.5">
              <span className="text-slate-400">Architecture</span>
              <span className="text-cyan-300">1D-CNN + Transformer</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-[#142235] pb-2.5">
              <span className="text-slate-400">Notch Filter</span>
              <span className="text-white">50 Hz</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-[#142235] pb-2.5">
              <span className="text-slate-400">Bandpass</span>
              <span className="text-white">1 – 45 Hz</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-[#142235] pb-2.5">
              <span className="text-slate-400">Epoch Shape</span>
              <span className="text-white">26 × 1000 (4s @ 250 Hz)</span>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-[#142235] pb-2.5">
              <span className="text-slate-400">QC Threshold</span>
              <span className="text-amber-300">±200 µV P2P</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-slate-400">Account</span>
              <Link
                to="/profile"
                className="inline-flex items-center gap-1 font-sans font-semibold text-cyan-400 hover:text-cyan-300"
              >
                {user?.name} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Uploads & Recent Predictions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {isResearcherOrAdmin && (
          <Card className="border-[#193048] bg-[#070E1A]/95">
            <CardHeader
              title="Recent Uploads"
              subtitle="Latest EEG recordings added to your workspace"
              action={
                <Link
                  to="/datasets"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                >
                  Manage all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            {loading ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-[#102033]" />
                ))}
              </div>
            ) : datasets.length === 0 ? (
              <EmptyState
                icon={Database}
                title="No datasets uploaded"
                description="Upload a BDF recording along with its channels.tsv file to begin inference."
              />
            ) : (
              <ul className="divide-y divide-[#142235]">
                {datasets.slice(0, 5).map((ds) => (
                  <li
                    key={ds.id}
                    className="flex items-center justify-between gap-4 px-6 py-3.5 transition-colors hover:bg-[#0E1B2D]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-sm font-medium text-white">
                        {ds.filename}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400">
                        #{ds.id} · {formatBytes(ds.file_size)} ·{" "}
                        {formatDateTime(ds.created_at)}
                      </p>
                    </div>
                    <Badge variant={ds.file_format === "bdf" ? "teal" : "slate"}>
                      {ds.file_format.toUpperCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        <Card className={`border-[#193048] bg-[#070E1A]/95 ${isResearcherOrAdmin ? "" : "lg:col-span-2"}`}>
          <CardHeader
            title="Recent Predictions"
            subtitle="Most recent CNN-Transformer inference outputs"
            action={
              <Link
                to="/predictions"
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
              >
                View history <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {loading ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-[#102033]" />
              ))}
            </div>
          ) : predictions.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No predictions yet"
              description={
                isResearcherOrAdmin
                  ? "Select an uploaded BDF dataset to run your first EEG classification."
                  : "Predictions executed on your account will appear here."
              }
            />
          ) : (
            <ul className="divide-y divide-[#142235]">
              {predictions.slice(0, 5).map((pred) => (
                <li
                  key={pred.id}
                  className="flex items-center justify-between gap-4 px-6 py-3.5 transition-colors hover:bg-[#0E1B2D]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-medium text-white">
                      Prediction #{pred.id} ·{" "}
                      <span className="text-xs text-cyan-300">
                        {pred.predicted_class}
                      </span>
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      Dataset #{pred.input_metadata?.dataset_id ?? "—"} ·{" "}
                      {formatDateTime(pred.created_at)}
                    </p>
                  </div>
                  <Badge variant="blue" className="font-mono tabular-nums">
                    {formatPercent(pred.probability, 1)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
