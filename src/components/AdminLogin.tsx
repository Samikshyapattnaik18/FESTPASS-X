import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { BOOTSTRAPPED_SUPER_ADMIN_EMAIL } from '../lib/firebase';
import type { AuthProfile } from '../types';

interface AdminLoginProps {
  authProfile: AuthProfile | null;
  authLoading: boolean;
  signingIn: boolean;
  authError: string | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onOpenAdmin: () => void;
  onOpenMyPass: () => void;
  onOpenRegister: () => void;
  onBack: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  authProfile,
  authLoading,
  signingIn,
  authError,
  onGoogleSignIn,
  onSignOut,
  onOpenAdmin,
  onOpenMyPass,
  onOpenRegister,
  onBack,
}) => {
  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-12 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-400 transition-colors hover:text-slate-100"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Public Portal
      </button>

      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-800 bg-[#0D1526] p-6 sm:p-8 lg:col-span-7">
          {authLoading ? (
            <div className="flex items-center gap-3 py-12 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
              Checking Google authentication session...
            </div>
          ) : !authProfile ? (
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-50">
                Sign In with Google
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                FESTPASS X uses Firebase Google Authentication with strict role-based separation
                between <span className="text-slate-200">Students</span> and{' '}
                <span className="text-slate-200">Event Staff</span> (Super Admin, Gate Operators,
                Audit Viewers).
              </p>

              {authError && (
                <div
                  role="alert"
                  className="mt-6 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/40 p-3.5 text-sm text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={signingIn}
                onClick={onGoogleSignIn}
                className="mt-7 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg bg-cyan-500 px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {signingIn ? 'Authenticating with Google...' : 'Continue with Google Account'}
              </button>

              <p className="mt-4 text-xs text-slate-500">
                Authorized Super Admin account:{' '}
                <span className="font-mono text-slate-300">{BOOTSTRAPPED_SUPER_ADMIN_EMAIL}</span>.
                Additional staff roles can be invited from inside the Admin Console.
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-3">
                <UserCheck className="h-6 w-6 text-emerald-400" />
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-50">
                    {authProfile.displayName}
                  </h1>
                  <p className="text-xs text-slate-400">
                    {authProfile.email} ·{' '}
                    <span className="font-mono uppercase text-cyan-400">
                      {authProfile.role.replace('_', ' ')}
                    </span>
                  </p>
                </div>
              </div>

              {authProfile.isStaff ? (
                <div className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-4 text-sm text-emerald-100">
                  Your verified Google account has staff authorization (
                  <span className="font-mono">{authProfile.role.replace('_', ' ')}</span>). Proceed
                  to the Admin Console to manage workshops, scan passes, sync offline records, and
                  view audit logs.
                </div>
              ) : (
                <div className="mt-6 rounded-lg border border-slate-700 bg-[#080F1E] p-4 text-sm text-slate-300">
                  You are signed in with the <span className="font-semibold text-white">Student</span>{' '}
                  role. Admin Console access is restricted to verified event staff invited by the
                  Super Admin.
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {authProfile.isStaff ? (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    Open Admin Console
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onOpenMyPass}
                      className="inline-flex h-11 cursor-pointer items-center rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
                    >
                      View My Digital Pass
                    </button>
                    <button
                      type="button"
                      onClick={onOpenRegister}
                      className="inline-flex h-11 cursor-pointer items-center rounded-lg border border-slate-700 bg-slate-900 px-5 text-sm font-medium text-slate-200 hover:border-slate-500"
                    >
                      Student Registration
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-red-500/30 px-4 text-sm font-medium text-red-300 hover:bg-red-950/40"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </section>

        <aside className="rounded-xl border border-slate-800 bg-[#0B1222] p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="font-display text-base font-semibold text-slate-100">
              Firestore Role Security
            </h2>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            Roles are enforced on Cloud Firestore servers via <span className="font-mono">firestore.rules</span>.
            No client-side toggle can elevate a student account to admin.
          </p>

          <dl className="mt-5 space-y-4 border-t border-slate-800/80 pt-5 text-xs">
            <div>
              <dt className="font-semibold text-cyan-300">Super Admin</dt>
              <dd className="mt-1 text-slate-400">
                Full control over workshops, demo seeding, capacities, QR scanning, offline sync,
                audit logs, and staff role invitations.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-emerald-300">Gate Operator</dt>
              <dd className="mt-1 text-slate-400">
                Authorized to scan passes online, cache opaque tokens into IndexedDB, queue offline
                scans, and synchronize check-ins atomically.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-200">Audit Viewer</dt>
              <dd className="mt-1 text-slate-400">
                Read-only access to live attendance stats, workshop occupancy, and audit logs.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-400">Student</dt>
              <dd className="mt-1 text-slate-500">
                Can register once, view only their own profile/pass, and download their QR ticket.
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </main>
  );
};
