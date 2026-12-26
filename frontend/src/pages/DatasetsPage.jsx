/**
 * Dataset management page for uploading, inspecting, and deleting EEG recordings.
 * Mirrors backend constraints: .bdf (requires channels.tsv), .edf, .fif, max 100 MB.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Database,
  Eye,
  FileSpreadsheet,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { datasetsApi } from "../services/endpoints";
import { useToast } from "../context/ToastContext";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import DataTable from "../components/ui/DataTable";
import { EmptyState, ErrorAlert } from "../components/ui/FormAndFeedback";
import Modal, { ConfirmModal } from "../components/ui/Modal";
import { extractErrorMessage, formatBytes, formatDateTime } from "../utils/format";
import {
  getFileExtension,
  validateDatasetUpload,
} from "../utils/validation";

export default function DatasetsPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [datasets, setDatasets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [eegFile, setEegFile] = useState(null);
  const [channelsFile, setChannelsFile] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const eegInputRef = useRef(null);
  const tsvInputRef = useRef(null);

  // Detail & delete modal state
  const [selectedDataset, setSelectedDataset] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  const loadDatasets = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const data = await datasetsApi.list();
        if (active) setDatasets(data || []);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, "Failed to load datasets."));
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const filteredDatasets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return datasets;
    return datasets.filter(
      (ds) =>
        ds.filename?.toLowerCase().includes(q) ||
        ds.file_format?.toLowerCase().includes(q) ||
        String(ds.id).includes(q)
    );
  }, [datasets, search]);

  const isBdfSelected = eegFile ? getFileExtension(eegFile.name) === ".bdf" : false;

  function resetUploadForm() {
    setEegFile(null);
    setChannelsFile(null);
    setUploadError("");
    setUploadProgress(0);
    if (eegInputRef.current) eegInputRef.current.value = "";
    if (tsvInputRef.current) tsvInputRef.current.value = "";
  }

  async function handleUploadSubmit(event) {
    event.preventDefault();
    setUploadError("");

    const validationError = validateDatasetUpload(eegFile, channelsFile);
    if (validationError) {
      setUploadError(validationError);
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const created = await datasetsApi.upload(
        eegFile,
        isBdfSelected ? channelsFile : null,
        (pct) => setUploadProgress(pct)
      );
      setDatasets((prev) => [created, ...prev]);
      showToast(`Uploaded "${created.filename}" successfully.`, "success");
      resetUploadForm();
      setUploadOpen(false);
    } catch (err) {
      setUploadError(extractErrorMessage(err, "Dataset upload failed."));
    } finally {
      setUploading(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await datasetsApi.remove(deleteTarget.id);
      setDatasets((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      showToast(`Deleted "${deleteTarget.filename}".`, "success");
      setDeleteTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Failed to delete dataset."), "error");
    } finally {
      setDeleting(false);
    }
  }

  const columns = [
    {
      key: "id",
      label: "ID",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-slate-400">
          #{row.id}
        </span>
      ),
    },
    {
      key: "filename",
      label: "Filename",
      render: (row) => (
        <span className="font-medium text-white">{row.filename}</span>
      ),
    },
    {
      key: "file_format",
      label: "Format",
      render: (row) => (
        <Badge variant={row.file_format === "bdf" ? "teal" : "slate"}>
          {row.file_format.toUpperCase()}
        </Badge>
      ),
    },
    {
      key: "file_size",
      label: "Size",
      render: (row) => (
        <span className="tabular-nums text-slate-300">
          {formatBytes(row.file_size)}
        </span>
      ),
    },
    {
      key: "created_at",
      label: "Uploaded",
      render: (row) => (
        <span className="text-slate-300">{formatDateTime(row.created_at)}</span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          {row.file_format === "bdf" && (
            <Button
              variant="ghost"
              size="sm"
              icon={Activity}
              onClick={() => navigate(`/predict?datasetId=${row.id}`)}
              title="Run prediction on this dataset"
            >
              Predict
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            icon={Eye}
            onClick={() => setSelectedDataset(row)}
            aria-label={`View dataset ${row.filename}`}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            className="text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
            onClick={() => setDeleteTarget(row)}
            aria-label={`Delete dataset ${row.filename}`}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-400">
            Store EEG recordings securely. Raw files are kept in private backend
            storage and are never exposed via public URLs.
          </p>
        </div>
        <Button
          icon={Upload}
          onClick={() => {
            resetUploadForm();
            setUploadOpen(true);
          }}
        >
          Upload Dataset
        </Button>
      </div>

      <ErrorAlert message={error} onRetry={loadDatasets} />

      <Card>
        <CardHeader
          title="Uploaded Datasets"
          subtitle={`${datasets.length} recording${datasets.length === 1 ? "" : "s"} in your workspace`}
          action={
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Search filename, format, ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-[#253650] bg-[#101A2B] py-1.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          }
        />

        <DataTable
          columns={columns}
          rows={filteredDatasets}
          loading={loading}
          emptyState={
            <EmptyState
              icon={Database}
              title={search ? "No matching datasets" : "No datasets uploaded yet"}
              description={
                search
                  ? "Try clearing your search query."
                  : "Upload a BDF EEG recording and its matching channels.tsv file to run predictions."
              }
              action={
                !search && (
                  <Button icon={Upload} onClick={() => setUploadOpen(true)}>
                    Upload First Dataset
                  </Button>
                )
              }
            />
          }
        />
      </Card>

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => !uploading && setUploadOpen(false)}
        title="Upload EEG Dataset"
        subtitle="Supported formats: .bdf (with channels.tsv), .edf, .fif · Max 100 MB per file"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <ErrorAlert message={uploadError} />

          <div>
            <label
              htmlFor="eeg-file-input"
              className="mb-1.5 block text-sm font-medium text-slate-300"
            >
              EEG Recording File
            </label>
            <label
              htmlFor="eeg-file-input"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#2A3E5B] bg-[#0F192B] px-4 py-6 text-center transition-colors hover:border-blue-400 hover:bg-blue-500/10"
            >
              <Upload className="mb-2 h-6 w-6 text-blue-400" />
              <span className="text-sm font-medium text-white">
                {eegFile ? eegFile.name : "Choose .bdf, .edf, or .fif file"}
              </span>
              <span className="mt-1 text-xs text-slate-400">
                {eegFile ? formatBytes(eegFile.size) : "Maximum file size: 100 MB"}
              </span>
            </label>
            <input
              ref={eegInputRef}
              id="eeg-file-input"
              type="file"
              accept=".bdf,.edf,.fif"
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                setEegFile(picked);
                setUploadError("");
                if (picked && getFileExtension(picked.name) !== ".bdf") {
                  setChannelsFile(null);
                  if (tsvInputRef.current) tsvInputRef.current.value = "";
                }
              }}
            />
          </div>

          {isBdfSelected && (
            <div>
              <label
                htmlFor="channels-file-input"
                className="mb-1.5 block text-sm font-medium text-slate-300"
              >
                Channels Metadata File <span className="text-rose-400">*</span>
              </label>
              <label
                htmlFor="channels-file-input"
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-teal-500/40 bg-teal-500/10 px-4 py-3 transition-colors hover:bg-teal-500/15"
              >
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-teal-400" />
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-medium text-white">
                    {channelsFile ? channelsFile.name : "Select channels.tsv (required for BDF)"}
                  </p>
                  <p className="text-xs text-slate-400">
                    {channelsFile
                      ? formatBytes(channelsFile.size)
                      : "Must contain 'name' and 'type' columns"}
                  </p>
                </div>
              </label>
              <input
                ref={tsvInputRef}
                id="channels-file-input"
                type="file"
                accept=".tsv"
                className="sr-only"
                onChange={(e) => {
                  setChannelsFile(e.target.files?.[0] || null);
                  setUploadError("");
                }}
              />
            </div>
          )}

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-300">
                <span>Uploading to secure storage...</span>
                <span className="tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#162235]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-teal-500 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => setUploadOpen(false)}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button type="submit" loading={uploading} icon={Upload}>
              Upload Recording
            </Button>
          </div>
        </form>
      </Modal>

      {/* Dataset details modal */}
      <Modal
        open={Boolean(selectedDataset)}
        onClose={() => setSelectedDataset(null)}
        title="Dataset Details"
        subtitle={selectedDataset ? `Dataset #${selectedDataset.id}` : ""}
      >
        {selectedDataset && (
          <div className="space-y-4">
            <dl className="divide-y divide-[#1A263A] text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-400">Filename</dt>
                <dd className="max-w-[65%] truncate font-medium text-white">
                  {selectedDataset.filename}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-400">Format</dt>
                <dd>
                  <Badge variant={selectedDataset.file_format === "bdf" ? "teal" : "slate"}>
                    {selectedDataset.file_format.toUpperCase()}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-400">File Size</dt>
                <dd className="font-medium text-white tabular-nums">
                  {formatBytes(selectedDataset.file_size)}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-400">Owner User ID</dt>
                <dd className="font-mono text-white">#{selectedDataset.user_id}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-400">Uploaded At</dt>
                <dd className="text-slate-200">
                  {formatDateTime(selectedDataset.created_at)}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-400">Inference Ready</dt>
                <dd>
                  <Badge variant={selectedDataset.file_format === "bdf" ? "emerald" : "amber"}>
                    {selectedDataset.file_format === "bdf"
                      ? "Yes (BDF + TSV)"
                      : "BDF Only"}
                  </Badge>
                </dd>
              </div>
            </dl>
            <div className="flex justify-end gap-3 pt-2">
              {selectedDataset.file_format === "bdf" && (
                <Button
                  variant="teal"
                  icon={Activity}
                  onClick={() => {
                    const id = selectedDataset.id;
                    setSelectedDataset(null);
                    navigate(`/predict?datasetId=${id}`);
                  }}
                >
                  Run Prediction
                </Button>
              )}
              <Button variant="secondary" onClick={() => setSelectedDataset(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm delete modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete EEG Dataset"
        message={`Are you sure you want to permanently delete "${deleteTarget?.filename}" (#${deleteTarget?.id})? Stored EEG files and channel metadata will be removed from disk. This action cannot be undone.`}
        confirmLabel="Delete Dataset"
        loading={deleting}
      />
    </div>
  );
}
