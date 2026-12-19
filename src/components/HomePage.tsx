import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Database,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { AuthProfile, PublicEventSummary, Workshop } from '../types';

interface HomePageProps {
  summary: PublicEventSummary | null;
  workshops: Workshop[];
  authProfile: AuthProfile | null;
  loading: boolean;
  seeding: boolean;
  onStartRegister: (preselectedWorkshopId?: string) => void;
  onAdminLogin: () => void;
  onOpenPassLookup: () => void;
  onSeedDemoWorkshops: () => void;
}

const HERO_IMAGE_URL = '/src/assets/images/campus_tech_summit_hero_1797699440159.jpg';

export const HomePage: React.FC<HomePageProps> = ({
  summary,
  workshops,
  authProfile,
  loading,
  seeding,
  onStartRegister,
  onAdminLogin,
  onOpenPassLookup,
  onSeedDemoWorkshops,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const totalRegistered = summary?.totalRegistered ?? 0;
  const totalCapacity = summary?.totalCapacity ?? 0;
  const seatsRemaining = Math.max(0, totalCapacity - totalRegistered);
  const hasDemoWorkshops = workshops.some((w) => w.isDemo);

  return (
    <main className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
      {/* Hero 2-Column Split */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between py-2 lg:col-span-6">
          <div>
            <p className="text-sm font-medium text-cyan-400">
              {summary?.eventDates ?? 'December 21–22, 2026'}
              <span className="mx-2 text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-400">
                {summary?.campusLocation ?? 'Central Engineering Complex, North Campus'}
              </span>
            </p>

            <h1 className="mt-4 max-w-xl font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-50 sm:text-5xl">
              Smart Campus Event Pass &amp; QR Check-In System
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
              FESTPASS X connects Google-authenticated student registration directly to Cloud
              Firestore, issues privacy-safe opaque QR passes, blocks duplicate gate entries with
              atomic server transactions, and queues scans offline via IndexedDB.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onStartRegister()}
                className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
              >
                Register for Event Pass
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onAdminLogin}
                className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-6 text-sm font-semibold text-slate-100 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {authProfile?.isStaff ? 'Open Admin Console' : 'Admin Login'}
              </button>

              <button
                type="button"
                onClick={onOpenPassLookup}
                className="inline-flex h-12 cursor-pointer items-center text-sm font-medium text-slate-400 underline-offset-4 transition-colors hover:text-cyan-300 hover:underline whitespace-nowrap shrink-0"
              >
                My Digital Pass
              </button>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-800/80 pt-6 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              2-Day Technical Symposium
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-emerald-400" />
              Cloud Firestore Backed
            </span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
              Zero PII Inside QR Codes
            </span>
          </div>
        </div>

        {/* Hero Visual */}
        <div className="relative min-h-[280px] overflow-hidden rounded-xl border border-slate-800 bg-[#0D1526] lg:col-span-6 lg:min-h-[420px]">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE_URL}
              alt="FESTPASS X University Engineering Atrium hosting the evening technical summit"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B172E] via-[#0F1F3D] to-[#081322] p-8 text-center">
              <QrCode className="h-14 w-14 text-cyan-400/70" />
              <p className="mt-4 font-display text-lg font-semibold text-slate-200">
                FESTPASS X Campus Summit
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Central Engineering Complex · North Campus
              </p>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060B17]/90 via-[#060B17]/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6">
            <p className="text-xs font-medium text-cyan-300">Annual Tech &amp; Innovation Summit</p>
            <p className="mt-1 font-display text-lg font-semibold text-white">
              Verified Google Login · Atomic Seat Enforcement
            </p>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Live KPI Strip */}
      <section
        aria-label="Live Firestore metrics"
        className="mt-10 grid grid-cols-2 divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0D1526] sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="p-6">
          <p className="text-xs font-medium text-slate-400">Workshop Enrollments</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
            {loading ? '—' : totalRegistered}
          </p>
          <p className="mt-1 text-xs text-slate-500">Live Firestore count</p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-400">Published Workshops</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-cyan-400 tabular-nums">
            {loading ? '—' : workshops.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {hasDemoWorkshops ? 'Demo templates loaded' : 'Configured tracks'}
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-400">Total Seat Capacity</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
            {loading ? '—' : totalCapacity}
          </p>
          <p className="mt-1 text-xs text-emerald-400 tabular-nums">
            {loading
              ? 'Loading availability'
              : totalCapacity > 0
              ? `${seatsRemaining} seats available`
              : 'Awaiting setup'}
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-400">Check-In Gates</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-400 tabular-nums">
            {summary?.gatesActive ?? 4}
          </p>
          <p className="mt-1 text-xs text-slate-500">Online + IndexedDB offline</p>
        </div>
      </section>

      {/* Four Featured Workshops */}
      <section id="workshops-directory" className="mt-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              Campus Workshop Tracks
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">
              Live workshop availability read directly from Cloud Firestore.
              {hasDemoWorkshops && (
                <span className="ml-1.5 text-amber-300">
                  Tracks marked Demo Template can be customized anytime in Admin Console.
                </span>
              )}
            </p>
          </div>
          {workshops.length > 0 && (
            <button
              type="button"
              onClick={() => onStartRegister()}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-cyan-400 transition-colors hover:text-cyan-300 whitespace-nowrap shrink-0"
            >
              Register now
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-xl border border-slate-800 bg-[#0D1526] p-6"
              />
            ))}
          </div>
        ) : workshops.length === 0 ? (
          <div className="mt-8 rounded-xl border border-slate-800 bg-[#0D1526] p-10 text-center">
            <Database className="mx-auto h-10 w-10 text-cyan-400/70" />
            <h3 className="mt-4 font-display text-lg font-semibold text-slate-100">
              No Workshops Published in Firestore Yet
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
              The Cloud Firestore database is live and empty (zero hardcoded mock records). Sign in
              as the Super Admin to initialize the 4 standard demo workshop templates.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {authProfile?.role === 'super_admin' ? (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={onSeedDemoWorkshops}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
                >
                  {seeding && <Loader2 className="h-4 w-4 animate-spin" />}
                  Seed 4 Demo Workshop Templates
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onAdminLogin}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  Sign In as Admin to Configure
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {workshops.map((ws) => {
              const pct =
                ws.capacity > 0
                  ? Math.min(100, Math.round((ws.registeredCount / ws.capacity) * 100))
                  : 0;
              const remaining = Math.max(0, ws.capacity - ws.registeredCount);
              const isFull = remaining === 0;

              return (
                <article
                  key={ws.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0D1526] p-6 transition-colors hover:border-slate-700"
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
                          <>
                            <span className="mx-2 text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-amber-300">Demo Template</span>
                          </>
                        )}
                      </span>
                      <span className="font-mono tabular-nums text-slate-300">{ws.schedule}</span>
                    </div>

                    <h3 className="mt-3 font-display text-xl font-bold text-slate-50">
                      {ws.title}
                    </h3>

                    <p className="mt-2 text-sm leading-relaxed text-slate-400">{ws.description}</p>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span>{ws.venue}</span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>Lead: {ws.instructor}</span>
                    </div>
                  </div>

                  <div className="mt-6 border-t border-slate-800/80 pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        Occupancy:{' '}
                        <span className="font-mono font-medium text-slate-200 tabular-nums">
                          {ws.registeredCount}/{ws.capacity}
                        </span>
                      </span>
                      <span
                        className={`font-medium tabular-nums ${
                          isFull
                            ? 'text-red-400'
                            : pct >= 85
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {isFull ? 'Waitlist full' : `${remaining} seats open`}
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all ${
                          isFull ? 'bg-red-500' : pct >= 85 ? 'bg-amber-400' : 'bg-cyan-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-xs text-slate-500 tabular-nums">
                        {ws.checkedInCount} checked in on-site
                      </span>
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => onStartRegister(ws.id)}
                        className="cursor-pointer text-sm font-semibold text-cyan-400 transition-colors hover:text-cyan-300 disabled:cursor-not-allowed disabled:text-slate-600 whitespace-nowrap"
                      >
                        {isFull ? 'Capacity Reached' : 'Select Workshop →'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Platform Architecture Highlights */}
      <section className="mt-20 border-t border-slate-800/80 pt-16">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50">
          Built for High-Throughput Campus Entry
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <QrCode className="h-6 w-6 text-cyan-400" />
            <h3 className="mt-4 font-display text-base font-semibold text-slate-100">
              Privacy-Preserving QR Passes
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Every student receives a cryptographically random pass token. QR codes never expose
              student emails or private records—verification reads strictly from Cloud Firestore.
            </p>
          </div>

          <div>
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <h3 className="mt-4 font-display text-base font-semibold text-slate-100">
              Atomic Duplicate Protection
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Deterministic attendance keys enforced by Firestore security rules block simultaneous
              duplicate check-ins across gates and write immutable audit logs.
            </p>
          </div>

          <div>
            <WifiOff className="h-6 w-6 text-amber-400" />
            <h3 className="mt-4 font-display text-base font-semibold text-slate-100">
              Offline-First IndexedDB Queue
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Gate operators cache authorized tokens locally in IndexedDB, prevent local duplicate
              scans while offline, and reconcile pending records online automatically.
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-20 flex flex-col items-start justify-between gap-4 border-t border-slate-800/80 pt-8 text-xs text-slate-500 sm:flex-row sm:items-center">
        <p>FESTPASS X · Cloud Firestore &amp; Google Auth Powered</p>
        <div className="flex flex-wrap items-center gap-6">
          <button
            type="button"
            onClick={() => onStartRegister()}
            className="cursor-pointer text-slate-400 hover:text-slate-200"
          >
            Student Registration
          </button>
          <button
            type="button"
            onClick={onOpenPassLookup}
            className="cursor-pointer text-slate-400 hover:text-slate-200"
          >
            My Pass
          </button>
          <button
            type="button"
            onClick={onAdminLogin}
            className="cursor-pointer text-slate-400 hover:text-slate-200"
          >
            Admin Console
          </button>
        </div>
      </footer>
    </main>
  );
};
