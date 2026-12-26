/**
 * Dark-mode user profile page displaying account details, role badge, status, and sign out.
 */

import { LogOut, Mail, Shield, UserCheck, UserCircle2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Badge, { RoleBadge } from "../components/ui/Badge";
import Button from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import { formatDate } from "../utils/format";

export default function ProfilePage() {
  const { user, roleName, logout } = useAuth();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <div className="flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#0D9488] text-xl font-bold text-white shadow-lg shadow-blue-950/50">
              {(user?.name || "U").slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">{user?.name}</h2>
              <p className="mt-0.5 text-sm text-slate-400">{user?.email}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <RoleBadge role={roleName} />
                <Badge variant={user?.is_active ? "emerald" : "rose"}>
                  {user?.is_active ? "Active Account" : "Inactive"}
                </Badge>
              </div>
            </div>
          </div>

          <Button variant="danger" icon={LogOut} onClick={logout}>
            Sign Out
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Account Information"
          subtitle="Verified details retrieved from the NeuroClass backend"
        />
        <dl className="divide-y divide-[#1A263A] px-6 text-sm">
          <div className="flex items-center justify-between gap-4 py-4">
            <dt className="flex items-center gap-2 text-slate-400">
              <UserCircle2 className="h-4 w-4 text-slate-500" />
              Full Name
            </dt>
            <dd className="font-medium text-white">{user?.name}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-4">
            <dt className="flex items-center gap-2 text-slate-400">
              <Mail className="h-4 w-4 text-slate-500" />
              Email Address
            </dt>
            <dd className="font-medium text-white">{user?.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-4">
            <dt className="flex items-center gap-2 text-slate-400">
              <Shield className="h-4 w-4 text-slate-500" />
              Assigned Role
            </dt>
            <dd>
              <RoleBadge role={roleName} />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-4">
            <dt className="flex items-center gap-2 text-slate-400">
              <UserCheck className="h-4 w-4 text-slate-500" />
              Account Status
            </dt>
            <dd>
              <Badge variant={user?.is_active ? "emerald" : "rose"}>
                {user?.is_active ? "Active" : "Deactivated"}
              </Badge>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-4">
            <dt className="text-slate-400">User ID</dt>
            <dd className="font-mono text-white">#{user?.id}</dd>
          </div>
          {user?.created_at && (
            <div className="flex items-center justify-between gap-4 py-4">
              <dt className="text-slate-400">Member Since</dt>
              <dd className="text-slate-200">{formatDate(user.created_at)}</dd>
            </div>
          )}
        </dl>
      </Card>

      <Card className="bg-[#0A111D] p-5 text-xs leading-relaxed text-slate-400">
        <p className="font-semibold text-slate-200">
          Privacy &amp; Research Data Protection Notice
        </p>
        <p className="mt-1.5">
          All uploaded EEG recordings should be de-identified and collected with
          appropriate institutional consent prior to upload. Access tokens are held
          in memory only, and refresh tokens are stored as SHA-256 hashes with
          rotation enabled. Contact an administrator to request account deactivation
          or data deletion.
        </p>
      </Card>
    </div>
  );
}
