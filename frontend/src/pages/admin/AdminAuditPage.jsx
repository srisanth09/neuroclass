/**
 * Admin audit log viewer with action filtering and server-side pagination.
 */

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, ScrollText, Search } from "lucide-react";
import { auditApi } from "../../services/endpoints";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import DataTable from "../../components/ui/DataTable";
import { EmptyState, ErrorAlert } from "../../components/ui/FormAndFeedback";
import { extractErrorMessage, formatDateTime } from "../../utils/format";

const PAGE_SIZE = 25;

function getActionVariant(action = "") {
  if (action.includes("DELETE") || action.includes("DEACTIVATE") || action.includes("FAILED")) {
    return "rose";
  }
  if (action.includes("ACTIVATE") || action.includes("SUCCESS") || action.includes("CREATE")) {
    return "emerald";
  }
  if (action.includes("UPLOAD")) return "teal";
  if (action.includes("ROLE") || action.includes("UPDATE")) return "amber";
  return "blue";
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [appliedFilter, setAppliedFilter] = useState("");
  const [skip, setSkip] = useState(0);

  const [reloadKey, setReloadKey] = useState(0);

  const loadLogs = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const data = await auditApi.list({
          skip,
          limit: PAGE_SIZE,
          action: appliedFilter || undefined,
        });
        if (active) setLogs(data || []);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, "Failed to load audit logs."));
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [skip, appliedFilter, reloadKey]);

  function handleFilterSubmit(event) {
    event.preventDefault();
    setSkip(0);
    setAppliedFilter(actionFilter.trim());
  }

  const columns = [
    {
      key: "id",
      label: "Log ID",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-slate-400">
          #{row.id}
        </span>
      ),
    },
    {
      key: "action",
      label: "Action",
      render: (row) => (
        <Badge variant={getActionVariant(row.action)} className="font-mono text-[11px]">
          {row.action}
        </Badge>
      ),
    },
    {
      key: "user_id",
      label: "User ID",
      render: (row) => (
        <span className="font-mono text-xs text-slate-300">
          {row.user_id != null ? `#${row.user_id}` : "System / Unknown"}
        </span>
      ),
    },
    {
      key: "resource",
      label: "Resource",
      render: (row) => (
        <span className="font-mono text-xs text-slate-300">
          {row.resource || "—"}
        </span>
      ),
    },
    {
      key: "created_at",
      label: "Timestamp",
      render: (row) => (
        <span className="text-slate-300">{formatDateTime(row.created_at)}</span>
      ),
    },
  ];

  const hasNext = logs.length === PAGE_SIZE;

  return (
    <div className="space-y-6">
      <ErrorAlert message={error} onRetry={loadLogs} />

      <Card>
        <CardHeader
          title="Security & Activity Audit Logs"
          subtitle="Immutable chronological record of platform operations"
          action={
            <form
              onSubmit={handleFilterSubmit}
              className="flex flex-wrap items-center gap-2"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  placeholder="Filter action (e.g. UPLOAD)"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="w-52 rounded-lg border border-[#253650] bg-[#101A2B] py-1.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <Button type="submit" variant="secondary" size="sm">
                Filter
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                onClick={loadLogs}
                aria-label="Refresh audit logs"
              />
            </form>
          }
        />

        <DataTable
          columns={columns}
          rows={logs}
          loading={loading}
          emptyState={
            <EmptyState
              icon={ScrollText}
              title="No audit records found"
              description={
                appliedFilter
                  ? `No log entries match action "${appliedFilter}".`
                  : "Platform activity will be recorded here automatically."
              }
            />
          }
        />

        <div className="flex items-center justify-between border-t border-[#1A263A] px-6 py-3 text-xs text-slate-400">
          <span>
            Showing records{" "}
            <strong className="text-white">{logs.length ? skip + 1 : 0}</strong>–
            <strong className="text-white">{skip + logs.length}</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={ChevronLeft}
              disabled={skip === 0 || loading}
              onClick={() => setSkip((s) => Math.max(0, s - PAGE_SIZE))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={ChevronRight}
              disabled={!hasNext || loading}
              onClick={() => setSkip((s) => s + PAGE_SIZE)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
