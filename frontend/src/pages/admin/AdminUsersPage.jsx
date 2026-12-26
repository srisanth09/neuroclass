/**
 * Admin user management page: view, search, edit details, assign roles, and toggle status.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Edit3, Search, Users } from "lucide-react";
import { usersApi } from "../../services/endpoints";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import DataTable from "../../components/ui/DataTable";
import { EmptyState, ErrorAlert, Input } from "../../components/ui/FormAndFeedback";
import Modal, { ConfirmModal } from "../../components/ui/Modal";
import { extractErrorMessage, resolveRoleName } from "../../utils/format";
import { isValidEmail } from "../../utils/validation";

const ROLE_OPTIONS = ["Admin", "Researcher", "User"];

export default function AdminUsersPage() {
  const { user: currentUser, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [busyUserId, setBusyUserId] = useState(null);

  // Edit user modal state
  const [editTarget, setEditTarget] = useState(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Status toggle confirmation
  const [statusTarget, setStatusTarget] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);

  const loadUsers = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchData() {
      try {
        const data = await usersApi.list(0, 100);
        if (active) setUsers(data || []);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, "Failed to load user accounts."));
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        resolveRoleName(u).toLowerCase().includes(q) ||
        String(u.id).includes(q)
    );
  }, [users, search]);

  async function handleRoleChange(userRow, newRole) {
    setBusyUserId(userRow.id);
    try {
      const updated = await usersApi.updateRole(userRow.id, newRole);
      setUsers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      showToast(`Updated ${updated.name}'s role to ${newRole}.`, "success");
      if (updated.id === currentUser?.id) {
        await refreshProfile();
      }
    } catch (err) {
      showToast(extractErrorMessage(err, "Failed to update role."), "error");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleConfirmStatusToggle() {
    if (!statusTarget) return;
    const nextActive = !statusTarget.is_active;
    setBusyUserId(statusTarget.id);
    try {
      const updated = await usersApi.updateStatus(statusTarget.id, nextActive);
      setUsers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      showToast(
        `${updated.name} has been ${nextActive ? "activated" : "deactivated"}.`,
        "success"
      );
      setStatusTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, "Failed to update account status."), "error");
    } finally {
      setBusyUserId(null);
    }
  }

  function openEdit(userRow) {
    setEditTarget(userRow);
    setEditName(userRow.name);
    setEditEmail(userRow.email);
    setEditError("");
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    setEditError("");

    if (editName.trim().length < 2) {
      setEditError("Name must be at least 2 characters.");
      return;
    }
    if (!isValidEmail(editEmail)) {
      setEditError("Please enter a valid email address.");
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await usersApi.update(editTarget.id, {
        name: editName.trim(),
        email: editEmail.trim(),
      });
      setUsers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      showToast(`Saved changes for ${updated.name}.`, "success");
      if (updated.id === currentUser?.id) {
        await refreshProfile();
      }
      setEditTarget(null);
    } catch (err) {
      setEditError(extractErrorMessage(err, "Failed to update user details."));
    } finally {
      setSavingEdit(false);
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
      key: "name",
      label: "User",
      render: (row) => (
        <div>
          <p className="font-medium text-white">
            {row.name}{" "}
            {row.id === currentUser?.id && (
              <span className="ml-1 text-[11px] font-medium text-blue-400">
                (You)
              </span>
            )}
          </p>
          <p className="text-xs text-slate-400">{row.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      label: "Role",
      render: (row) => {
        const currentRole = resolveRoleName(row);
        const isSelf = row.id === currentUser?.id;
        return (
          <select
            aria-label={`Role for ${row.name}`}
            value={currentRole}
            disabled={busyUserId === row.id || isSelf}
            onChange={(e) => handleRoleChange(row, e.target.value)}
            className="rounded-lg border border-[#253650] bg-[#101A2B] px-2.5 py-1 text-xs font-medium text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-40"
          >
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      key: "is_active",
      label: "Status",
      render: (row) => (
        <Badge variant={row.is_active ? "emerald" : "rose"}>
          {row.is_active ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (row) => {
        const isSelf = row.id === currentUser?.id;
        return (
          <div className="inline-flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon={Edit3}
              onClick={() => openEdit(row)}
              aria-label={`Edit ${row.name}`}
            >
              Edit
            </Button>
            <Button
              variant={row.is_active ? "secondary" : "teal"}
              size="sm"
              disabled={busyUserId === row.id || (isSelf && row.is_active)}
              onClick={() => setStatusTarget(row)}
            >
              {row.is_active ? "Deactivate" : "Activate"}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <ErrorAlert message={error} onRetry={loadUsers} />

      <Card>
        <CardHeader
          title="Registered Users"
          subtitle={`${users.length} account${users.length === 1 ? "" : "s"} managed under RBAC`}
          action={
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Search name, email, role..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-[#253650] bg-[#101A2B] py-1.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          }
        />

        <DataTable
          columns={columns}
          rows={filteredUsers}
          loading={loading}
          emptyState={
            <EmptyState
              icon={Users}
              title="No users found"
              description="Try adjusting your search criteria."
            />
          }
        />
      </Card>

      {/* Edit user modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => !savingEdit && setEditTarget(null)}
        title="Edit User Details"
        subtitle={editTarget ? `User #${editTarget.id}` : ""}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <ErrorAlert message={editError} />
          <Input
            id="edit-user-name"
            label="Full Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />
          <Input
            id="edit-user-email"
            label="Email Address"
            type="email"
            value={editEmail}
            onChange={(e) => setEditEmail(e.target.value)}
            required
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => setEditTarget(null)}
              disabled={savingEdit}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm activate/deactivate modal */}
      <ConfirmModal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatusToggle}
        title={
          statusTarget?.is_active ? "Deactivate User Account" : "Activate User Account"
        }
        message={
          statusTarget?.is_active
            ? `Deactivating "${statusTarget?.name}" will block sign-in and immediately revoke their active refresh tokens.`
            : `Reactivating "${statusTarget?.name}" will restore their sign-in access.`
        }
        confirmLabel={statusTarget?.is_active ? "Deactivate" : "Activate"}
        confirmVariant={statusTarget?.is_active ? "danger" : "teal"}
        loading={busyUserId === statusTarget?.id}
      />
    </div>
  );
}
