/**
 * Admin ML model registry page: view, register, activate, and delete inactive models.
 */

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Cpu, Plus, Trash2 } from "lucide-react";
import { modelsApi } from "../../services/endpoints";
import { useToast } from "../../context/ToastContext";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import DataTable from "../../components/ui/DataTable";
import { EmptyState, ErrorAlert, Input } from "../../components/ui/FormAndFeedback";
import Modal, { ConfirmModal } from "../../components/ui/Modal";
import { extractErrorMessage, formatDateTime } from "../../utils/format";
import { validateModelForm } from "../../utils/validation";

export default function AdminModelsPage() {
  const { showToast } = useToast();

  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activatingId, setActivatingId] = useState(null);

  // Register modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ model_name: "", version: "", model_path: "" });
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  const loadModels = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const data = await modelsApi.list();
        if (active) setModels(data || []);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, "Failed to load ML models."));
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  async function handleCreateSubmit(event) {
    event.preventDefault();
    setFormError("");

    const validationError = validateModelForm(form);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setCreating(true);
    try {
      const created = await modelsApi.create({
        model_name: form.model_name.trim(),
        version: form.version.trim(),
        model_path: form.model_path.trim(),
      });
      setModels((prev) => [created, ...prev]);
      showToast(`Registered model "${created.model_name}" v${created.version}.`, "success");
      setForm({ model_name: "", version: "", model_path: "" });
      setCreateOpen(false);
    } catch (err) {
      setFormError(extractErrorMessage(err, "Failed to register model."));
    } finally {
      setCreating(false);
    }
  }

  async function handleActivate(modelRow) {
    setActivatingId(modelRow.id);
    try {
      await modelsApi.activate(modelRow.id);
      setModels((prev) =>
        prev.map((item) => ({ ...item, is_active: item.id === modelRow.id }))
      );
      showToast(`Activated "${modelRow.model_name}" v${modelRow.version}.`, "success");
    } catch (err) {
      showToast(extractErrorMessage(err, "Failed to activate model."), "error");
    } finally {
      setActivatingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await modelsApi.remove(deleteTarget.id);
      setModels((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      showToast(`Deleted model "${deleteTarget.model_name}".`, "success");
      setDeleteTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Failed to delete model."), "error");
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
      key: "model_name",
      label: "Model Name",
      render: (row) => (
        <span className="font-medium text-white">{row.model_name}</span>
      ),
    },
    {
      key: "version",
      label: "Version",
      render: (row) => (
        <span className="font-mono text-xs text-slate-300">v{row.version}</span>
      ),
    },
    {
      key: "is_active",
      label: "Status",
      render: (row) => (
        <Badge variant={row.is_active ? "emerald" : "slate"}>
          {row.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "created_at",
      label: "Registered",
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
        <div className="inline-flex items-center gap-2">
          {!row.is_active && (
            <Button
              variant="teal"
              size="sm"
              icon={CheckCircle2}
              loading={activatingId === row.id}
              onClick={() => handleActivate(row)}
            >
              Activate
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            disabled={row.is_active}
            title={
              row.is_active
                ? "Activate another model before deleting this one"
                : "Delete inactive model"
            }
            className="text-rose-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:text-slate-600"
            onClick={() => setDeleteTarget(row)}
            aria-label={`Delete model ${row.model_name}`}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-400">
          Exactly one registered model can be active at a time. Internal checkpoint
          paths are never exposed in public API responses.
        </p>
        <Button
          icon={Plus}
          onClick={() => {
            setFormError("");
            setCreateOpen(true);
          }}
        >
          Register Model
        </Button>
      </div>

      <ErrorAlert message={error} onRetry={loadModels} />

      <Card>
        <CardHeader
          title="Registered ML Models"
          subtitle={`${models.length} model version${models.length === 1 ? "" : "s"} in registry`}
        />
        <DataTable
          columns={columns}
          rows={models}
          loading={loading}
          emptyState={
            <EmptyState
              icon={Cpu}
              title="No ML models registered"
              description="Register your CNN-Transformer checkpoint to enable predictions."
              action={
                <Button icon={Plus} onClick={() => setCreateOpen(true)}>
                  Register First Model
                </Button>
              }
            />
          }
        />
      </Card>

      {/* Register model modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Register ML Model"
        subtitle="New models are created inactive until explicitly activated."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <ErrorAlert message={formError} />

          <Input
            id="model-name"
            label="Model Name"
            placeholder="CNN-Transformer"
            value={form.model_name}
            onChange={(e) => setForm((f) => ({ ...f, model_name: e.target.value }))}
            required
          />
          <Input
            id="model-version"
            label="Version"
            placeholder="1.1"
            value={form.version}
            onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))}
            required
          />
          <Input
            id="model-path"
            label="Artifact Path"
            placeholder="ml_model/artifacts/cnn_transformer_bag_best.pth"
            helper="Relative path to the verified checkpoint. Parent traversal ('..') is blocked."
            value={form.model_path}
            onChange={(e) => setForm((f) => ({ ...f, model_path: e.target.value }))}
            required
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button type="submit" loading={creating} icon={Plus}>
              Register Model
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Inactive Model"
        message={`Remove "${deleteTarget?.model_name}" v${deleteTarget?.version} from the registry? Models referenced by historical predictions cannot be deleted.`}
        confirmLabel="Delete Model"
        loading={deleting}
      />
    </div>
  );
}
