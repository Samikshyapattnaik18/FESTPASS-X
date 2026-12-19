import React, { useState } from 'react';
import { AlertCircle, Check, Database, Loader2, Lock } from 'lucide-react';
import { getReadableFirestoreError } from '../../lib/firebase';
import { updateWorkshopCapacityInFirestore } from '../../lib/firestoreService';
import type { Workshop } from '../../types';

interface WorkshopManagementProps {
  workshops: Workshop[];
  canEditCapacity: boolean;
  seeding: boolean;
  onSeedDemoWorkshops: () => void;
  onUpdated: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const WorkshopManagement: React.FC<WorkshopManagementProps> = ({
  workshops,
  canEditCapacity,
  seeding,
  onSeedDemoWorkshops,
  onUpdated,
  onNotify,
}) => {
  const [draftCapacities, setDraftCapacities] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const handleSave = async (ws: Workshop) => {
    const raw = draftCapacities[ws.id] ?? String(ws.capacity);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < ws.registeredCount || parsed > 5000) {
      setErrorById((prev) => ({
        ...prev,
        [ws.id]: `Capacity must be between ${ws.registeredCount} (current registrations) and 5000.`,
      }));
      return;
    }

    setErrorById((prev) => ({ ...prev, [ws.id]: '' }));
    setSavingId(ws.id);
    try {
      await updateWorkshopCapacityInFirestore(ws.id, parsed);
      setSavedId(ws.id);
      onNotify('success', 'Capacity updated', `${ws.title} capacity saved as ${parsed} seats.`);
      setTimeout(() => setSavedId((curr) => (curr === ws.id ? null : curr)), 2000);
      onUpdated();
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setErrorById((prev) => ({ ...prev, [ws.id]: msg }));
      onNotify('error', 'Capacity update failed', msg);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
            Workshop Management
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure seat capacities and monitor live Firestore registration and check-in occupancy
            across all workshops.
          </p>
        </div>

        {!canEditCapacity && (
          <div className="inline-flex items-center gap-2 text-xs text-slate-400">
            <Lock className="h-3.5 w-3.5 text-slate-500" />
            Capacity editing requires Super Admin role
          </div>
        )}
      </div>

      {workshops.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0D1526] p-10 text-center">
          <Database className="mx-auto h-10 w-10 text-cyan-400/70" />
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-100">
            No Workshops in Firestore
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs text-slate-400">
            Click below to write the 4 demo workshop templates (AI and Machine Learning, Web
            Development, Cyber Security, Robotics and IoT) to Cloud Firestore.
          </p>
          {canEditCapacity && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedDemoWorkshops}
              className="mt-6 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
            >
              {seeding && <Loader2 className="h-4 w-4 animate-spin" />}
              Seed 4 Demo Workshop Templates
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {workshops.map((ws) => {
            const occupancyPct =
              ws.capacity > 0
                ? Math.min(100, Math.round((ws.registeredCount / ws.capacity) * 100))
                : 0;
            const draftValue = draftCapacities[ws.id] ?? String(ws.capacity);
            const hasChanged = Number.parseInt(draftValue, 10) !== ws.capacity;

            return (
              <article
                key={ws.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0D1526] p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-4 text-xs text-slate-400">
                    <span>
                      <span className="font-mono text-cyan-400">{ws.code}</span>
                      <span className="mx-2 text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      {ws.track}
                      {ws.isDemo && (
                        <span className="ml-2 text-amber-300">· Demo Template</span>
                      )}
                    </span>
                    <span className="font-mono text-slate-300">{ws.schedule}</span>
                  </div>

                  <h2 className="mt-2 font-display text-xl font-bold text-slate-50">{ws.title}</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {ws.venue} · Instructor: {ws.instructor}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-400">{ws.description}</p>

                  <div className="mt-5 grid grid-cols-3 gap-4 border-y border-slate-800/80 py-4 text-xs">
                    <div>
                      <p className="text-slate-500">Registered</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                        {ws.registeredCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Checked In</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                        {ws.checkedInCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Seats Open</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-cyan-400 tabular-nums">
                        {Math.max(0, ws.capacity - ws.registeredCount)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Room Occupancy</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {ws.registeredCount} / {ws.capacity} ({occupancyPct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all ${
                          occupancyPct >= 95
                            ? 'bg-red-500'
                            : occupancyPct >= 80
                            ? 'bg-amber-400'
                            : 'bg-cyan-400'
                        }`}
                        style={{ width: `${occupancyPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-slate-800/80 pt-5">
                  <label
                    htmlFor={`cap-${ws.id}`}
                    className="block text-xs font-medium text-slate-300"
                  >
                    Configured Seat Capacity
                  </label>

                  <div className="mt-2 flex items-center gap-3">
                    <input
                      id={`cap-${ws.id}`}
                      type="number"
                      min={ws.registeredCount}
                      max={5000}
                      disabled={!canEditCapacity || savingId === ws.id}
                      value={draftValue}
                      onChange={(e) => {
                        setDraftCapacities((prev) => ({ ...prev, [ws.id]: e.target.value }));
                        setErrorById((prev) => ({ ...prev, [ws.id]: '' }));
                      }}
                      className="h-10 w-32 rounded-lg border border-slate-700 bg-[#060B17] px-3 font-mono text-sm text-slate-100 tabular-nums focus:border-cyan-400 disabled:opacity-50"
                    />

                    {canEditCapacity && (
                      <button
                        type="button"
                        disabled={savingId === ws.id || !hasChanged}
                        onClick={() => handleSave(ws)}
                        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap"
                      >
                        {savingId === ws.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : savedId === ws.id ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : null}
                        {savedId === ws.id ? 'Capacity Saved' : 'Update Capacity'}
                      </button>
                    )}
                  </div>

                  {errorById[ws.id] && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-red-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {errorById[ws.id]}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
