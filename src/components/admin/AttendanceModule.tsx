import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, Search } from 'lucide-react';
import type { AttendanceRecord, OfflinePendingScan, Workshop } from '../../types';

interface AttendanceModuleProps {
  attendance: AttendanceRecord[];
  pendingOfflineScans: OfflinePendingScan[];
  workshops: Workshop[];
  loading: boolean;
}

export const AttendanceModule: React.FC<AttendanceModuleProps> = ({
  attendance,
  pendingOfflineScans,
  workshops,
  loading,
}) => {
  const [workshopFilter, setWorkshopFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const combinedRows = useMemo(() => {
    const pendingRows = pendingOfflineScans
      .filter((s) => s.syncState === 'pending')
      .map((s) => ({
        id: s.scanId,
        scanId: s.scanId,
        passToken: s.passToken,
        studentName: s.studentName || 'Cached Pass Holder',
        rollNumber: s.rollNumber || '—',
        college: 'Pending server reconciliation',
        workshopId: s.workshopId,
        workshopTitle: s.workshopTitle,
        gateId: s.gateId,
        mode: 'offline' as const,
        status: 'pending_sync' as const,
        scannedAt: s.scannedAt,
      }));

    const verifiedRows = attendance.map((a) => ({
      id: a.id,
      scanId: a.scanId,
      passToken: a.passToken,
      studentName: a.studentName,
      rollNumber: a.rollNumber,
      college: a.college,
      workshopId: a.workshopId,
      workshopTitle: a.workshopTitle,
      gateId: a.gateId,
      mode: a.mode,
      status: 'verified' as const,
      scannedAt: a.scannedAt,
    }));

    return [...pendingRows, ...verifiedRows].filter((row) => {
      if (workshopFilter !== 'all' && row.workshopId !== workshopFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          row.studentName.toLowerCase().includes(q) ||
          row.rollNumber.toLowerCase().includes(q) ||
          row.passToken.toLowerCase().includes(q) ||
          row.gateId.toLowerCase().includes(q) ||
          row.workshopTitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [attendance, pendingOfflineScans, workshopFilter, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      'Scan ID',
      'Student Name',
      'Roll Number',
      'College',
      'Workshop',
      'Gate ID',
      'Mode',
      'Status',
      'Check-In Timestamp',
      'Pass Token',
    ];
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = combinedRows.map((r) =>
      [
        r.scanId,
        r.studentName,
        r.rollNumber,
        r.college || '—',
        r.workshopTitle,
        r.gateId,
        r.mode,
        r.status === 'pending_sync' ? 'Pending Online Verification' : 'Verified',
        r.scannedAt,
        r.passToken,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `FESTPASS-X-Attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
            Attendance Records
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Verified gate check-ins across workshops, plus any local offline scans awaiting server
            reconciliation.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={combinedRows.length === 0}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-cyan-400" />
          Export CSV ({combinedRows.length})
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#0D1526] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#060B17] p-1">
          <button
            type="button"
            onClick={() => setWorkshopFilter('all')}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              workshopFilter === 'all'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            All Workshops
          </button>
          {workshops.map((ws) => (
            <button
              key={ws.id}
              type="button"
              onClick={() => setWorkshopFilter(ws.id)}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                workshopFilter === ws.id
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {ws.title}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student, roll no, gate..."
            className="h-10 w-full rounded-lg border border-slate-700 bg-[#060B17] pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
          />
        </div>
      </div>

      {/* High-Density Attendance Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0D1526]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0A1120] text-slate-400">
                <th className="px-5 py-3.5 font-medium">Student</th>
                <th className="px-4 py-3.5 font-medium">Workshop</th>
                <th className="px-4 py-3.5 font-medium">Gate &amp; Mode</th>
                <th className="px-4 py-3.5 font-medium">Status</th>
                <th className="px-5 py-3.5 text-right font-medium">Check-In Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={5} className="px-5 py-4">
                      <div className="h-4 animate-pulse rounded bg-slate-800/70" />
                    </td>
                  </tr>
                ))
              ) : combinedRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    No attendance records match the selected workshop or search query.
                  </td>
                </tr>
              ) : (
                combinedRows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-100">{row.studentName}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {row.rollNumber} · {row.passToken}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-200">{row.workshopTitle}</td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-slate-200">{row.gateId}</span>
                      <span className="mx-1.5 text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="capitalize text-slate-400">{row.mode}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      {row.status === 'pending_sync' ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-amber-400">
                          <Clock className="h-3.5 w-3.5" />
                          Pending Online Verification
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                      {new Date(row.scannedAt).toLocaleString()}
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
