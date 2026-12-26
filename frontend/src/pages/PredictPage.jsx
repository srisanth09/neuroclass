/**
 * Guided EEG prediction workflow: select dataset, verify metadata, run inference,
 * and review class probabilities plus EEG quality-control report.
 */

import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  Upload,
} from "lucide-react";
import { datasetsApi, modelsApi, predictionsApi } from "../services/endpoints";
import { useToast } from "../context/ToastContext";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorAlert,
  LoadingSpinner,
} from "../components/ui/FormAndFeedback";
import PredictionResultCard from "../components/predictions/PredictionResultCard";
import { extractErrorMessage, formatBytes, formatDateTime } from "../utils/format";

export default function PredictPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const preselectedId = Number(searchParams.get("datasetId")) || null;

  const [datasets, setDatasets] = useState([]);
  const [activeModel, setActiveModel] = useState(null);
  const [selectedId, setSelectedId] = useState(preselectedId);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [result, setResult] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);

  const loadData = useCallback(() => {
    setLoading(true);
    setLoadError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const [datasetData, modelData] = await Promise.all([
          datasetsApi.list(),
          modelsApi.list(),
        ]);
        if (!active) return;
        const list = datasetData || [];
        setDatasets(list);
        setActiveModel((modelData || []).find((m) => m.is_active) || null);

        setSelectedId((prev) => {
          if (prev && list.some((d) => d.id === prev)) return prev;
          if (preselectedId && list.some((d) => d.id === preselectedId)) return preselectedId;
          const firstBdf = list.find((d) => d.file_format === "bdf");
          return firstBdf ? firstBdf.id : list[0]?.id ?? null;
        });
      } catch (err) {
        if (active) {
          setLoadError(extractErrorMessage(err, "Failed to load datasets or model info."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [preselectedId, reloadKey]);

  const selectedDataset = datasets.find((d) => d.id === selectedId) || null;
  const canSubmit =
    selectedDataset &&
    selectedDataset.file_format.toLowerCase() === "bdf" &&
    Boolean(activeModel) &&
    !running;

  async function handleRunPrediction() {
    if (!selectedDataset) return;
    setRunning(true);
    setRunError("");
    setResult(null);
    try {
      const prediction = await predictionsApi.create(selectedDataset.id);
      setResult(prediction);
      showToast(`Prediction #${prediction.id} completed.`, "success");
    } catch (err) {
      setRunError(extractErrorMessage(err, "Inference failed. Please verify the EEG file."));
    } finally {
      setRunning(false);
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading datasets and active model..." />;
  }

  return (
    <div className="space-y-6">
      <DisclaimerBanner />

      <ErrorAlert message={loadError} onRetry={loadData} />

      {/* Workflow step indicator */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { step: 1, label: "Select Dataset", done: Boolean(selectedDataset) },
          {
            step: 2,
            label: "Verify Active Model",
            done: Boolean(activeModel),
          },
          { step: 3, label: "Run Inference", done: Boolean(result) },
          { step: 4, label: "Review QC & Output", done: Boolean(result) },
        ].map((item) => (
          <div
            key={item.step}
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              item.done
                ? "border-teal-500/40 bg-teal-500/10 text-teal-200"
                : "border-[#1E2C42] bg-[#0C1320] text-slate-400"
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                item.done
                  ? "bg-teal-500 text-slate-950"
                  : "bg-[#162235] text-slate-400"
              }`}
            >
              {item.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : item.step}
            </span>
            <span className="truncate">{item.label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Step 1: Dataset selection list */}
        <Card className="lg:col-span-3">
          <CardHeader
            title="1. Select Uploaded Dataset"
            subtitle="Only BDF recordings with channels.tsv metadata are eligible for inference"
          />
          {datasets.length === 0 ? (
            <EmptyState
              icon={Database}
              title="No datasets available"
              description="Upload a BDF EEG recording and its channels.tsv file first."
              action={
                <Link to="/datasets">
                  <Button icon={Upload}>Go to Datasets</Button>
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-[#162033]">
              {datasets.map((ds) => {
                const isSelected = ds.id === selectedId;
                const isBdf = ds.file_format.toLowerCase() === "bdf";
                return (
                  <li key={ds.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(ds.id);
                        setRunError("");
                      }}
                      className={`flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors ${
                        isSelected
                          ? "bg-blue-500/10 ring-1 ring-inset ring-blue-500/35"
                          : "hover:bg-[#111B2D]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                            isSelected
                              ? "border-blue-400 bg-blue-500 ring-2 ring-blue-500/30"
                              : "border-slate-600 bg-transparent"
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {ds.filename}
                          </p>
                          <p className="text-xs text-slate-400">
                            #{ds.id} · {formatBytes(ds.file_size)} ·{" "}
                            {formatDateTime(ds.created_at)}
                          </p>
                        </div>
                      </div>
                      <Badge variant={isBdf ? "teal" : "amber"}>
                        {isBdf ? "BDF · Ready" : `${ds.file_format.toUpperCase()} · Unsupported`}
                      </Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Step 2 & 3: Selected metadata & inference trigger */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="2. Run CNN-Transformer Inference"
            subtitle="Review parameters before submitting"
          />
          <div className="space-y-4 p-6">
            <div className="rounded-xl border border-[#1E2C42] bg-[#0A111D] p-4 text-sm">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Cpu className="h-3.5 w-3.5 text-blue-400" />
                Active Model
              </p>
              {activeModel ? (
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {activeModel.model_name}
                  </span>
                  <Badge variant="emerald">v{activeModel.version}</Badge>
                </div>
              ) : (
                <p className="mt-1.5 text-xs font-medium text-rose-400">
                  No active ML model is currently registered. An Admin must activate
                  one before running predictions.
                </p>
              )}
            </div>

            {selectedDataset ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Selected Dataset</dt>
                  <dd className="max-w-[60%] truncate font-medium text-white">
                    {selectedDataset.filename}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Dataset ID</dt>
                  <dd className="font-mono text-white">#{selectedDataset.id}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">File Size</dt>
                  <dd className="tabular-nums text-slate-200">
                    {formatBytes(selectedDataset.file_size)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Format</dt>
                  <dd className="uppercase text-slate-200">
                    {selectedDataset.file_format}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-slate-400">
                Select a dataset on the left to inspect its metadata.
              </p>
            )}

            {selectedDataset && selectedDataset.file_format.toLowerCase() !== "bdf" && (
              <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200 ring-1 ring-inset ring-amber-500/30">
                Prediction currently supports BDF recordings paired with a{" "}
                <code>channels.tsv</code> file.
              </p>
            )}

            <ErrorAlert message={runError} />

            <Button
              variant="teal"
              size="lg"
              icon={Activity}
              className="w-full"
              loading={running}
              disabled={!canSubmit}
              onClick={handleRunPrediction}
            >
              {running ? "Running Inference..." : "Submit Prediction Request"}
            </Button>

            <p className="text-[11px] leading-relaxed text-slate-400">
              Pipeline applies 50 Hz notch filtering, 1–45 Hz bandpass filtering,
              250 Hz resampling, and 4-second epoching across 26 standard channels.
            </p>
          </div>
        </Card>
      </div>

      {running && (
        <Card className="p-8 text-center">
          <Loader2 className="mx-auto h-9 w-9 animate-spin text-teal-400" />
          <h3 className="mt-4 text-base font-semibold text-white">
            Processing EEG Recording...
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Filtering, epoching, normalizing, and executing CNN-Transformer inference.
            Please keep this page open.
          </p>
        </Card>
      )}

      {result && !running && (
        <div className="space-y-3">
          <h3 className="text-base font-semibold text-white">
            Inference Output & Quality Control
          </h3>
          <PredictionResultCard prediction={result} />
        </div>
      )}
    </div>
  );
}
