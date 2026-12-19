import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { BOOTSTRAPPED_SUPER_ADMIN_EMAIL, getReadableFirestoreError } from '../../lib/firebase';
import {
  createStaffInviteInFirestore,
  removeAdminMemberInFirestore,
  revokeStaffInviteInFirestore,
} from '../../lib/firestoreService';
import type { AdminRole, AdminUser, StaffInvite, StudentRecord, Workshop } from '../../types';

interface StaffAndStudentsModuleProps {
  currentUserUid: string;
  students: StudentRecord[];
  workshops: Workshop[];
  staff: AdminUser[];
  invites: StaffInvite[];
  isSuperAdmin: boolean;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const StaffAndStudentsModule: React.FC<StaffAndStudentsModuleProps> = ({
  currentUserUid,
  students,
  workshops,
  staff,
  invites,
  isSuperAdmin,
  onChanged,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRole>('gate_operator');
  const [creating, setCreating] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffSuccess, setStaffSuccess] = useState<string | null>(null);

  const workshopMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ws of workshops) {
      map.set(ws.id, ws.title);
    }
    return map;
  }, [workshops]);

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return students;
    const q = search.trim().toLowerCase();
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        s.college.toLowerCase().includes(q) ||
        s.passToken.toLowerCase().includes(q)
    );
  }, [students, search]);

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError(null);
    setStaffSuccess(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inviteEmail.trim())) {
      setStaffError('Enter a valid Google email address.');
      return;
    }

    setCreating(true);
    try {
      const invite = await createStaffInviteInFirestore({
        email: inviteEmail.trim(),
        name: inviteName.trim(),
        role: inviteRole,
        createdByUid: currentUserUid,
      });
      const msg = `Pre-authorized ${invite.email} as ${invite.role.replace('_', ' ')}. When they sign in with Google, their role activates automatically.`;
      setStaffSuccess(msg);
      onNotify('success', 'Staff role invite created', invite.email);
      setInviteName('');
      setInviteEmail('');
      onChanged();
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setStaffError(msg);
      onNotify('error', 'Failed to create invite', msg);
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeInvite = async (email: string) => {
    try {
      await revokeStaffInviteInFirestore(email);
      onNotify('info', 'Staff invite removed', email);
      onChanged();
    } catch (err) {
      onNotify('error', 'Failed to remove invite', getReadableFirestoreError(err));
    }
  };

  const handleRemoveAdmin = async (member: AdminUser) => {
    try {
      await removeAdminMemberInFirestore(member.id);
      onNotify('info', 'Staff role revoked', member.email);
      onChanged();
    } catch (err) {
      onNotify('error', 'Failed to revoke role', getReadableFirestoreError(err));
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
          Student Registry &amp; Staff Roles
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Private student records are protected by Firestore Security Rules and visible only to
          authorized staff. Super Admins can pre-authorize Google emails as Gate Operators or Audit
          Viewers.
        </p>
      </div>

      {/* Protected Student Registry */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0D1526]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-800/80 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Registered Students ({filteredStudents.length})
            </h2>
            <p className="text-xs text-slate-400">
              Live Firestore records from <span className="font-mono">/students</span>.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter name, roll, email, token..."
              className="h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0A1120] text-slate-400">
                <th className="px-5 py-3 font-medium">Student &amp; Roll No</th>
                <th className="px-4 py-3 font-medium">Private Email &amp; College</th>
                <th className="px-4 py-3 font-medium">Workshops</th>
                <th className="px-5 py-3 text-right font-medium">Opaque QR Token</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                    No students registered yet. Students appear here immediately after completing
                    Google-authenticated registration.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-100">{stu.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-cyan-400">{stu.rollNumber}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-slate-200">{stu.email}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{stu.college}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">
                      {stu.workshopIds.map((wid) => workshopMap.get(wid) || wid).join(' · ')}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      {stu.passToken}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Staff Invite & Role Directory (Super Admin Only) */}
      {isSuperAdmin && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-800 bg-[#0D1526] p-6 lg:col-span-6">
            <div className="flex items-center gap-2 text-cyan-400">
              <UserPlus className="h-4 w-4" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Pre-Authorize Google Staff Email
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Writes an invite rule to <span className="font-mono">/staffInvites</span>. When the
              invited person signs in with Google, Firestore rules verify their email and grant
              their exact role.
            </p>

            {staffError && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                {staffError}
              </div>
            )}

            {staffSuccess && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-xs text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{staffSuccess}</span>
              </div>
            )}

            <form onSubmit={handleInviteStaff} className="mt-5 space-y-4">
              <div>
                <label htmlFor="st-name" className="block text-xs font-medium text-slate-300">
                  Staff Display Name
                </label>
                <input
                  id="st-name"
                  type="text"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Gate A Volunteer Lead"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="st-email" className="block text-xs font-medium text-slate-300">
                    Google Email Address
                  </label>
                  <input
                    id="st-email"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="volunteer@gmail.com"
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label htmlFor="st-role" className="block text-xs font-medium text-slate-300">
                    Assigned Role
                  </label>
                  <select
                    id="st-role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as AdminRole)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 text-xs text-slate-100 focus:border-cyan-400"
                  >
                    <option value="gate_operator">Gate Operator (Scan + Sync)</option>
                    <option value="viewer">Audit Viewer (Read-Only)</option>
                    <option value="super_admin">Super Admin (Full Control)</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Authorize Google Email
              </button>
            </form>
          </div>

          <div className="space-y-6 rounded-xl border border-slate-800 bg-[#0D1526] p-6 lg:col-span-6">
            <div>
              <div className="flex items-center gap-2 text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Active Staff Accounts
                </h2>
              </div>

              <div className="mt-4 divide-y divide-slate-800/70">
                <div className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <p className="font-medium text-slate-100">Bootstrapped Super Admin</p>
                    <p className="text-slate-400">{BOOTSTRAPPED_SUPER_ADMIN_EMAIL}</p>
                  </div>
                  <span className="font-mono text-[11px] uppercase text-cyan-400">super admin</span>
                </div>

                {staff.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-100">{member.name}</p>
                      <p className="text-slate-400">{member.email}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[11px] uppercase text-cyan-400">
                        {member.role.replace('_', ' ')}
                      </span>
                      <button
                        type="button"
                        aria-label={`Revoke ${member.email}`}
                        onClick={() => handleRemoveAdmin(member)}
                        className="cursor-pointer rounded p-1 text-slate-500 hover:bg-red-950/50 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {invites.length > 0 && (
              <div className="border-t border-slate-800/80 pt-4">
                <h3 className="text-xs font-semibold text-slate-300">
                  Pending Email Invitations ({invites.length})
                </h3>
                <div className="mt-2 divide-y divide-slate-800/70">
                  {invites.map((inv) => (
                    <div
                      key={inv.email}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="text-slate-200">{inv.email}</p>
                        <p className="text-[11px] text-slate-500">{inv.name}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] uppercase text-amber-300">
                          {inv.role.replace('_', ' ')}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove invite for ${inv.email}`}
                          onClick={() => handleRevokeInvite(inv.email)}
                          className="cursor-pointer rounded p-1 text-slate-500 hover:bg-red-950/50 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
