import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { AuditLogEntry, ScanOutcome, Workshop } from '../../types';

interface AuditLogsModuleProps {
  logs: AuditLogEntry[];
  workshops: Workshop[];
  loading: boolean;
  onRefresh: () => void;
}

const OUTCOME_META: Record<
  ScanOutcome,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  valid: { label: 'Valid Check-In', colorClass: 'text-emerald-400', Icon: CheckCircle2 },
  duplicate: { label: 'Duplicate Attempt', colorClass: 'text-amber-400', Icon: AlertTriangle },
  invalid: { label: 'Invalid Token', colorClass: 'text-red-400', Icon: XCircle },
  wrong_workshop: { label: 'Wrong Workshop', colorClass: 'text-red-400', Icon: ShieldAlert },
  capacity_exceeded: { label: 'Capacity Reached', colorClass: 'text-amber-400', Icon: AlertTriangle },
  conflict_rejected: { label: 'Sync Conflict', colorClass: 'text-red-400', Icon: ShieldAlert },
};

export const AuditLogsModule: React.FC<AuditLogsModuleProps> = ({
  logs,
  workshops,
  loading,
  onRefresh,
}) => {
  const [outcomeFilter, setOutcomeFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [workshopFilter, setWorkshopFilter] = useState<string>('all');
  const [query, setQuery] = useState<string>('');

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (outcomeFilter === 'alerts' && log.outcome === 'valid') return false;
      if (outcomeFilter !== 'all' && outcomeFilter !== 'alerts' && log.outcome !== outcomeFilter) {
        return false;
      }
      if (modeFilter !== 'all' && log.mode !== modeFilter) return false;
      if (workshopFilter !== 'all' && log.workshopId !== workshopFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          log.passToken.toLowerCase().includes(q) ||
          (log.studentName || '').toLowerCase().includes(q) ||
          log.gateId.toLowerCase().includes(q) ||
          log.operatorEmail.toLowerCase().includes(q) ||
          log.message.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, outcomeFilter, modeFilter, workshopFilter, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
            Security Audit Logs
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Immutable record of valid entries, invalid tokens, duplicate attempts, gate identifiers,
            and online vs. offline reconciliation modes.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Logs
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-[#0D1526] p-4 md:grid-cols-12">
        <div className="md:col-span-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search token, student, gate, operator..."
              className="h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
            />
          </div>
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by outcome"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
            className="h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 text-xs text-slate-100 focus:border-cyan-400"
          >
            <option value="all">All Outcomes</option>
            <option value="valid">Valid Scans Only</option>
            <option value="alerts">All Alerts (Invalid &amp; Duplicate)</option>
            <option value="duplicate">Duplicate Attempts</option>
            <option value="invalid">Invalid Tokens</option>
            <option value="wrong_workshop">Wrong Workshop</option>
            <option value="conflict_rejected">Offline Sync Conflicts</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by scan mode"
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 text-xs text-slate-100 focus:border-cyan-400"
          >
            <option value="all">All Modes</option>
            <option value="online">Online Mode</option>
            <option value="offline">Offline Mode</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by workshop"
            value={workshopFilter}
            onChange={(e) => setWorkshopFilter(e.target.value)}
            className="h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 text-xs text-slate-100 focus:border-cyan-400"
          >
            <option value="all">All Workshops</option>
            {workshops.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0D1526]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0A1120] text-slate-400">
                <th className="px-5 py-3.5 font-medium">Outcome</th>
                <th className="px-4 py-3.5 font-medium">Pass Token &amp; Attendee</th>
                <th className="px-4 py-3.5 font-medium">Gate · Mode · Workshop</th>
                <th className="px-4 py-3.5 font-medium">Server Verdict</th>
                <th className="px-5 py-3.5 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    No audit log entries match the active filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const meta = OUTCOME_META[log.outcome] || OUTCOME_META.invalid;
                  const OutcomeIcon = meta.Icon;

                  return (
                    <tr key={log.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.colorClass}`}>
                          <OutcomeIcon className="h-3.5 w-3.5 shrink-0" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono text-[11px] text-cyan-300">{log.passToken}</p>
                        <p className="mt-0.5 text-slate-300">
                          {log.studentName ? `${log.studentName} (${log.rollNumber || '—'})` : 'Unregistered token'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-slate-200">
                          <span className="font-mono">{log.gateId}</span>
                          <span className="mx-1.5 text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={
                              log.mode === 'offline' ? 'text-amber-300' : 'text-slate-400'
                            }
                          >
                            {log.mode === 'offline' ? 'Offline Sync' : 'Online'}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {log.workshopTitle || 'Unknown workshop'} · {log.operatorEmail}
                        </p>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-slate-300">{log.message}</td>
                      <td className="px-5 py-3.5 text-right font-mono text-slate-400 tabular-nums whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
