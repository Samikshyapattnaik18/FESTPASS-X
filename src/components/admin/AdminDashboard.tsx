import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Users,
  WifiOff,
} from 'lucide-react';
import type { DashboardSummary } from '../../types';

interface AdminDashboardProps {
  summary: DashboardSummary | null;
  pendingOfflineCount: number;
  loading: boolean;
  seeding: boolean;
  canScan: boolean;
  isSuperAdmin: boolean;
  onRefresh: () => void;
  onSeedDemoWorkshops: () => void;
  onOpenScanner: (workshopId?: string) => void;
  onOpenOfflineSync: () => void;
  onOpenAuditLogs: () => void;
  onOpenAttendance: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  summary,
  pendingOfflineCount,
  loading,
  seeding,
  canScan,
  isSuperAdmin,
  onRefresh,
  onSeedDemoWorkshops,
  onOpenScanner,
  onOpenOfflineSync,
  onOpenAuditLogs,
  onOpenAttendance,
}) => {
  const attendanceRate =
    summary && summary.totalRegistered > 0
      ? Math.min(100, Math.round((summary.totalCheckIns / summary.totalRegistered) * 100))
      : 0;

  const workshops = summary?.workshops ?? [];

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
            Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live Cloud Firestore registration metrics, workshop occupancy, security alerts, and
            IndexedDB offline queue status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {canScan && (
            <button
              type="button"
              onClick={() => onOpenScanner()}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4" />
              Open QR Scanner
            </button>
          )}
        </div>
      </div>

      {/* Pending Offline Scans Alert Strip */}
      {pendingOfflineCount > 0 && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-amber-200 tabular-nums">
                {pendingOfflineCount} offline check-in{pendingOfflineCount === 1 ? '' : 's'} pending
                online verification
              </p>
              <p className="mt-0.5 text-xs text-amber-200/80">
                Queued scans stay locally in IndexedDB until synchronized and verified inside atomic
                Firestore transactions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenOfflineSync}
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            Review &amp; Sync Queue
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section
        aria-label="Key attendance statistics"
        className="grid grid-cols-1 divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0D1526] sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Registered Students</span>
            <Users className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
            {summary ? summary.totalRegistered : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-400 tabular-nums">
            Total capacity: {summary ? summary.totalCapacity : '—'} seats
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total QR Passes Issued</span>
            <QrCode className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-cyan-400 tabular-nums">
            {summary ? summary.totalPasses : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">Opaque Firestore tokens</p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Verified Check-Ins</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
            {summary ? summary.totalCheckIns : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-400 tabular-nums">
            {attendanceRate}% check-in ratio · {summary?.offlineSyncedCount ?? 0} synced offline
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Security Alerts &amp; Queue</span>
            <ShieldAlert className="h-4 w-4 text-red-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
            {summary ? summary.invalidScansCount + summary.duplicateScansCount : '—'}
          </p>
          <p className="mt-1.5 text-xs text-slate-400 tabular-nums">
            <span className="text-red-400">{summary?.invalidScansCount ?? 0} invalid</span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-amber-400">{summary?.duplicateScansCount ?? 0} duplicate</span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-cyan-300">{pendingOfflineCount} pending</span>
          </p>
        </div>
      </section>

      {/* Four Workshop Cards */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Workshop Occupancy &amp; Live Attendance
          </h2>
          <span className="text-xs text-slate-400">{workshops.length} Active Track(s)</span>
        </div>

        {workshops.length === 0 ? (
          <div className="mt-4 rounded-xl border border-slate-800 bg-[#0D1526] p-8 text-center">
            <Database className="mx-auto h-8 w-8 text-cyan-400/70" />
            <p className="mt-3 font-display text-base font-semibold text-slate-100">
              Firestore Workshops Collection Is Empty
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              Seed the 4 clearly labeled demo workshop templates (AI &amp; ML, Web Development,
              Cyber Security, Robotics &amp; IoT) to enable student registration and QR scanning.
            </p>
            {isSuperAdmin && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedDemoWorkshops}
                className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
              >
                {seeding && <Loader2 className="h-4 w-4 animate-spin" />}
                Seed 4 Demo Workshop Templates
              </button>
            )}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {workshops.map((ws) => {
              const regPct =
                ws.capacity > 0
                  ? Math.min(100, Math.round((ws.registeredCount / ws.capacity) * 100))
                  : 0;
              const checkinPct =
                ws.registeredCount > 0
                  ? Math.min(100, Math.round((ws.checkedInCount / ws.registeredCount) * 100))
                  : 0;

              return (
                <div
                  key={ws.id}
                  className="rounded-xl border border-slate-800 bg-[#0D1526] p-5 transition-colors hover:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-400">
                        <span className="font-mono text-cyan-400">{ws.code}</span>
                        <span className="mx-2 text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        {ws.venue}
                        {ws.isDemo && (
                          <span className="ml-2 text-amber-300">· Demo Template</span>
                        )}
                      </p>
                      <h3 className="mt-1.5 font-display text-base font-bold text-slate-50">
                        {ws.title}
                      </h3>
                    </div>
                    {canScan && (
                      <button
                        type="button"
                        onClick={() => onOpenScanner(ws.id)}
                        className="cursor-pointer rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-cyan-300 transition-colors hover:border-cyan-500/50 hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        Scan Gate
                      </button>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-800/80 py-3 text-xs">
                    <div>
                      <p className="text-slate-500">Registered</p>
                      <p className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
                        {ws.registeredCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Checked In</p>
                      <p className="mt-1 font-mono text-base font-semibold text-emerald-400 tabular-nums">
                        {ws.checkedInCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Capacity</p>
                      <p className="mt-1 font-mono text-base font-semibold text-slate-300 tabular-nums">
                        {ws.capacity}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Seat Occupancy</span>
                        <span className="font-mono text-slate-300 tabular-nums">{regPct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full ${regPct >= 90 ? 'bg-amber-400' : 'bg-cyan-400'}`}
                          style={{ width: `${regPct}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Check-In Arrival Rate</span>
                        <span className="font-mono text-emerald-400 tabular-nums">
                          {checkinPct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full bg-emerald-400" style={{ width: `${checkinPct}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Split: Security Alerts & Recent Verified Check-Ins */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800 bg-[#0D1526] lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Invalid &amp; Duplicate Scan Alerts
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenAuditLogs}
              className="cursor-pointer text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              View Audit Logs
            </button>
          </div>

          <div className="divide-y divide-slate-800/70">
            {summary && summary.recentAlerts.length > 0 ? (
              summary.recentAlerts.map((alert) => (
                <div key={alert.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        alert.outcome === 'duplicate' || alert.outcome === 'conflict_rejected'
                          ? 'text-amber-400'
                          : 'text-red-400'
                      }`}
                    >
                      {alert.outcome === 'duplicate'
                        ? 'Duplicate Entry Blocked'
                        : alert.outcome === 'conflict_rejected'
                        ? 'Offline Sync Conflict'
                        : alert.outcome === 'wrong_workshop'
                        ? 'Wrong Workshop Pass'
                        : 'Invalid QR Token'}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {new Date(alert.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{alert.message}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {alert.passToken} · {alert.gateId} · {alert.mode}
                  </p>
                </div>
              ))
            ) : (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No invalid or duplicate scan alerts recorded yet.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1526] lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Recent Verified Check-Ins
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenAttendance}
              className="cursor-pointer text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              All Attendance
            </button>
          </div>

          <div className="divide-y divide-slate-800/70">
            {summary && summary.recentCheckIns.length > 0 ? (
              summary.recentCheckIns.map((rec) => (
                <div key={rec.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {rec.studentName}
                      <span className="ml-2 font-mono text-xs text-slate-400">
                        {rec.rollNumber}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {rec.workshopTitle} · {rec.gateId} ·{' '}
                      <span className={rec.mode === 'offline' ? 'text-amber-300' : 'text-emerald-400'}>
                        {rec.mode === 'offline' ? 'Synced Offline' : 'Online'}
                      </span>
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                    {new Date(rec.scannedAt).toLocaleTimeString()}
                  </span>
                </div>
              ))
            ) : (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No verified check-ins yet. Scan a student pass to begin.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
