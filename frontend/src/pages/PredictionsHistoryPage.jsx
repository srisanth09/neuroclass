/**
 * Prediction history table with search, class filtering, pagination, and detail modal.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, History, Search } from "lucide-react";
import { predictionsApi } from "../services/endpoints";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import DataTable from "../components/ui/DataTable";
import {
  DisclaimerBanner,
  EmptyState,
  ErrorAlert,
} from "../components/ui/FormAndFeedback";
import Modal from "../components/ui/Modal";
import PredictionResultCard from "../components/predictions/PredictionResultCard";
import {
  extractErrorMessage,
  formatClassLabel,
  formatDateTime,
  formatPercent,
} from "../utils/format";

const PAGE_SIZE = 10;

export default function PredictionsHistoryPage() {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedPrediction, setSelectedPrediction] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);

  const loadPredictions = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const data = await predictionsApi.list();
        if (active) setPredictions(data || []);
      } catch (err) {
        if (active) {
          setError(extractErrorMessage(err, "Failed to load prediction history."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const filteredPredictions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return predictions.filter((pred) => {
      const label = formatClassLabel(pred.predicted_class);
      if (classFilter !== "all" && label !== classFilter) {
        return false;
      }
      if (!q) return true;
      const meta = pred.input_metadata || {};
      return (
        String(pred.id).includes(q) ||
        String(meta.dataset_id ?? "").includes(q) ||
        label.toLowerCase().includes(q) ||
        (meta.filename || "").toLowerCase().includes(q) ||
        (meta.model_name || "").toLowerCase().includes(q) ||
        (meta.model_version || "").toLowerCase().includes(q)
      );
    });
  }, [predictions, search, classFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPredictions.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = filteredPredictions.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const columns = [
    {
      key: "id",
      label: "Prediction ID",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-slate-400">
          #{row.id}
        </span>
      ),
    },
    {
      key: "dataset_id",
      label: "Dataset ID",
      render: (row) => (
        <span className="font-mono text-xs text-slate-300">
          #{row.input_metadata?.dataset_id ?? "—"}
        </span>
      ),
    },
    {
      key: "model_name",
      label: "Model",
      render: (row) => (
        <span className="font-medium text-white">
          {row.input_metadata?.model_name || `Model #${row.model_id}`}
        </span>
      ),
    },
    {
      key: "model_version",
      label: "Version",
      render: (row) => (
        <span className="text-xs text-slate-400">
          {row.input_metadata?.model_version
            ? `v${row.input_metadata.model_version}`
            : "—"}
        </span>
      ),
    },
    {
      key: "predicted_class",
      label: "Predicted Class",
      render: (row) => {
        const label = formatClassLabel(row.predicted_class);
        return (
          <Badge variant={label === "Healthy" ? "blue" : "teal"}>
            {label}
          </Badge>
        );
      },
    },
    {
      key: "probability",
      label: "Probability",
      render: (row) => (
        <span className="font-semibold text-white tabular-nums">
          {formatPercent(row.probability, 2)}
        </span>
      ),
    },
    {
      key: "created_at",
      label: "Created",
      render: (row) => (
        <span className="text-slate-300">{formatDateTime(row.created_at)}</span>
      ),
    },
    {
      key: "actions",
      label: "Details",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          icon={Eye}
          onClick={() => setSelectedPrediction(row)}
          aria-label={`View prediction ${row.id}`}
        >
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <DisclaimerBanner compact />

      <ErrorAlert message={error} onRetry={loadPredictions} />

      <Card>
        <CardHeader
          title="Prediction History"
          subtitle={`${filteredPredictions.length} record${filteredPredictions.length === 1 ? "" : "s"} matching current filters`}
          action={
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  placeholder="Search ID, dataset, model..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-[#253650] bg-[#101A2B] py-1.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:w-56"
                />
              </div>
              <select
                aria-label="Filter by predicted class"
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#253650] bg-[#101A2B] px-3 py-1.5 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="all">All Classes</option>
                <option value="Healthy">Healthy</option>
                <option value="ADHD">ADHD</option>
              </select>
            </div>
          }
        />

        <DataTable
          columns={columns}
          rows={paginatedRows}
          loading={loading}
          emptyState={
            <EmptyState
              icon={History}
              title="No predictions found"
              description={
                search || classFilter !== "all"
                  ? "Adjust your search term or class filter."
                  : "Inference outputs generated for your account will appear here."
              }
            />
          }
        />

        {filteredPredictions.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-[#1A263A] px-6 py-3 text-xs text-slate-400">
            <span>
              Page <strong className="text-white">{currentPage}</strong> of{" "}
              <strong className="text-white">{totalPages}</strong>
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={ChevronLeft}
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={ChevronRight}
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selectedPrediction)}
        onClose={() => setSelectedPrediction(null)}
        title="Prediction Details"
        maxWidth="max-w-2xl"
      >
        {selectedPrediction && (
          <PredictionResultCard prediction={selectedPrediction} />
        )}
      </Modal>
    </div>
  );
}
