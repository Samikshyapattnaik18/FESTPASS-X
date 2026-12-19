import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CloudDownload,
  CloudUpload,
  Database,
  Loader2,
  ShieldAlert,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { OfflineCacheStats } from '../../lib/offlineDb';
import type { OfflinePendingScan } from '../../types';

interface OfflineSyncModuleProps {
  stats: OfflineCacheStats;
  scans: OfflinePendingScan[];
  browserOnline: boolean;
  simulateOffline: boolean;
  canSync: boolean;
  onToggleSimulateOffline: (next: boolean) => void;
  onRefreshCache: () => Promise<void>;
  onSyncNow: () => Promise<{ syncedCount: number; conflictCount: number } | null>;
  onClearResolved: () => Promise<void>;
}

export const OfflineSyncModule: React.FC<OfflineSyncModuleProps> = ({
  stats,
  scans,
  browserOnline,
  simulateOffline,
  canSync,
  onToggleSimulateOffline,
  onRefreshCache,
  onSyncNow,
  onClearResolved,
}) => {
  const [caching, setCaching] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isEffectivelyOffline = !browserOnline || simulateOffline;

  const handleRefreshCache = async () => {
    setBanner(null);
    setCaching(true);
    try {
      await onRefreshCache();
      setBanner({
        type: 'success',
        text: 'Authorized pass tokens and workshop schedules cached locally in IndexedDB.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to refresh offline cache.',
      });
    } finally {
      setCaching(false);
    }
  };

  const handleSync = async () => {
    setBanner(null);
    setSyncing(true);
    try {
      const res = await onSyncNow();
      if (res) {
        setBanner({
          type: 'success',
          text: `Synchronization complete: ${res.syncedCount} verified on server, ${res.conflictCount} conflict(s) resolved.`,
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Synchronization failed.',
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
            Offline Operations &amp; IndexedDB Sync
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Cache authorized event pass tokens locally in IndexedDB, queue gate scans during
            outages, prevent local duplicates, and reconcile conflicts on the server.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleSimulateOffline(!simulateOffline)}
          className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            simulateOffline
              ? 'border-amber-500/50 bg-amber-950/40 text-amber-300 hover:bg-amber-950/60'
              : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
          }`}
        >
          {simulateOffline ? (
            <>
              <WifiOff className="h-4 w-4 text-amber-400" />
              Simulated Offline Mode: ON
            </>
          ) : (
            <>
              <Wifi className="h-4 w-4 text-emerald-400" />
              Simulate Offline Mode
            </>
          )}
        </button>
      </div>

      {banner && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
              : 'border-red-500/40 bg-red-950/30 text-red-200'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* IndexedDB Telemetry Grid */}
      <section className="grid grid-cols-1 divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0D1526] sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Cached Authorized Passes</span>
            <Database className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-cyan-400 tabular-nums">
            {stats.cachedPassCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {stats.lastCacheSyncAt
              ? `Updated ${new Date(stats.lastCacheSyncAt).toLocaleTimeString()}`
              : 'Not cached yet'}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Verification</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-amber-400 tabular-nums">
            {stats.pendingCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Awaiting online server check</p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Reconciled &amp; Synced</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
            {stats.syncedCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Confirmed in server ledger</p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Server Conflicts Resolved</span>
            <ShieldAlert className="h-4 w-4 text-red-400" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-red-400 tabular-nums">
            {stats.conflictCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Duplicate/invalid offline entries</p>
        </div>
      </section>

      {/* Action Toolbar */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1526] p-5 lg:flex-row lg:items-center">
        <div className="text-xs leading-relaxed text-slate-400">
          <p className="font-medium text-slate-200">
            Connectivity Status:{' '}
            <span className={isEffectivelyOffline ? 'text-amber-400' : 'text-emerald-400'}>
              {!browserOnline
                ? 'Browser Offline (Automatic IndexedDB Queue Active)'
                : simulateOffline
                ? 'Simulated Offline Mode (Scanner queues to IndexedDB)'
                : 'Online (Auto-Sync Ready)'}
            </span>
          </p>
          <p className="mt-1">
            Private student email addresses are omitted from the IndexedDB pass cache. Only opaque
            tokens, student display names, roll numbers, and workshop entitlements are stored
            locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={!canSync || caching || isEffectivelyOffline}
            onClick={handleRefreshCache}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-400/50 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {caching ? (
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
            ) : (
              <CloudDownload className="h-4 w-4 text-cyan-400" />
            )}
            Refresh Offline Cache
          </button>

          <button
            type="button"
            disabled={!canSync || syncing || isEffectivelyOffline || stats.pendingCount === 0}
            onClick={handleSync}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap"
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CloudUpload className="h-4 w-4" />
            )}
            Sync Pending ({stats.pendingCount})
          </button>

          {stats.syncedCount + stats.conflictCount > 0 && (
            <button
              type="button"
              onClick={onClearResolved}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 px-3 text-xs font-medium text-slate-400 hover:border-slate-700 hover:text-slate-200 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Resolved
            </button>
          )}
        </div>
      </section>

      {/* Local IndexedDB Queue Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0D1526]">
        <div className="border-b border-slate-800/80 px-5 py-4">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            IndexedDB Offline Scan Queue ({scans.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0A1120] text-slate-400">
                <th className="px-5 py-3 font-medium">Offline Scan ID</th>
                <th className="px-4 py-3 font-medium">Pass Holder &amp; Token</th>
                <th className="px-4 py-3 font-medium">Workshop &amp; Gate</th>
                <th className="px-4 py-3 font-medium">Synchronization State</th>
                <th className="px-5 py-3 text-right font-medium">Captured At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {scans.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    No offline scans queued in IndexedDB. Toggle Simulate Offline Mode above and
                    scan a pass in the QR Scanner to test offline queuing and server conflict
                    reconciliation.
                  </td>
                </tr>
              ) : (
                scans.map((scan) => (
                  <tr key={scan.scanId} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3.5 font-mono text-[11px] text-cyan-300">
                      {scan.scanId}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-100">
                        {scan.studentName || 'Unknown'}
                        {scan.rollNumber ? (
                          <span className="ml-2 font-mono text-[11px] text-slate-400">
                            {scan.rollNumber}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {scan.passToken}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">
                      <p>{scan.workshopTitle}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">{scan.gateId}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      {scan.syncState === 'pending' ? (
                        <div>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
                            <Clock className="h-3.5 w-3.5" />
                            Pending Online Verification
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Stored locally · Not yet finalized on server
                          </p>
                        </div>
                      ) : scan.syncState === 'synced' ? (
                        <div>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verified &amp; Synced
                          </span>
                          {scan.syncMessage && (
                            <p className="mt-0.5 text-[11px] text-slate-400">{scan.syncMessage}</p>
                          )}
                        </div>
                      ) : (
                        <div>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-red-400">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Conflict Rejected by Server
                          </span>
                          {scan.syncMessage && (
                            <p className="mt-0.5 text-[11px] text-red-300/80">{scan.syncMessage}</p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                      {new Date(scan.scannedAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
