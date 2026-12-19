import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  LogIn,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { getReadableFirestoreError } from '../lib/firebase';
import { lookupPassByTokenForStaff } from '../lib/firestoreService';
import {
  downloadDigitalPassPng,
  downloadQrCodeOnlyPng,
  generateOpaqueQrDataUrl,
} from '../lib/passRenderer';
import type { AuthProfile, PublicPassView, Workshop } from '../types';

interface DigitalPassViewProps {
  pass: PublicPassView | null;
  authProfile: AuthProfile | null;
  workshops: Workshop[];
  loadingPass: boolean;
  signingIn: boolean;
  onGoogleSignIn: () => void;
  onPassLoaded: (pass: PublicPassView) => void;
  onRegisterAnother: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const DigitalPassView: React.FC<DigitalPassViewProps> = ({
  pass,
  authProfile,
  workshops,
  loadingPass,
  signingIn,
  onGoogleSignIn,
  onPassLoaded,
  onRegisterAnother,
  onNotify,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [lookupToken, setLookupToken] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);

  const enrichedPass: PublicPassView | null = pass
    ? {
        ...pass,
        workshops: pass.workshops.map((item) => {
          const live = workshops.find((w) => w.id === item.id);
          return live
            ? {
                ...item,
                code: live.code,
                title: live.title,
                venue: live.venue,
                schedule: live.schedule,
              }
            : item;
        }),
      }
    : null;

  useEffect(() => {
    let active = true;
    if (!pass?.passToken) {
      setQrUrl('');
      return;
    }
    generateOpaqueQrDataUrl(pass.passToken)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [pass?.passToken]);

  const handleStaffLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = lookupToken.trim();
    if (!token) return;
    setLookupError(null);
    setLookupLoading(true);
    try {
      const found = await lookupPassByTokenForStaff(token, workshops);
      if (!found) {
        setLookupError('No FESTPASS X pass was found in Firestore for that token.');
      } else {
        onPassLoaded(found);
        onNotify('success', 'Pass retrieved', `Loaded pass for ${found.studentName}.`);
      }
    } catch (err) {
      setLookupError(getReadableFirestoreError(err));
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCopyToken = async () => {
    if (!pass) return;
    try {
      await navigator.clipboard.writeText(pass.passToken);
      setCopied(true);
      onNotify('info', 'Verification token copied');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('error', 'Unable to copy token');
    }
  };

  const handleDownload = async () => {
    if (!enrichedPass) return;
    setDownloading(true);
    try {
      await downloadDigitalPassPng(enrichedPass);
      onNotify('success', 'Digital pass downloaded', 'PNG image ready for gate check-in.');
    } catch {
      onNotify('error', 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadQrOnly = async () => {
    if (!enrichedPass) return;
    setDownloadingQr(true);
    try {
      await downloadQrCodeOnlyPng(enrichedPass);
      onNotify('success', 'QR code downloaded', 'Standalone PNG ready for camera or file scan.');
    } catch {
      onNotify('error', 'QR download failed');
    } finally {
      setDownloadingQr(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50">
            Digital Event Pass
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Your unique opaque QR pass stored securely in Cloud Firestore. Only the random token is
            encoded in the QR matrix.
          </p>
        </div>

        <button
          type="button"
          onClick={onRegisterAnother}
          className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          {pass ? 'Registration Details' : 'Register Now'}
        </button>
      </div>

      {/* Staff-only token lookup bar (enforces PII protection) */}
      {authProfile?.isStaff && (
        <form
          onSubmit={handleStaffLookup}
          className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0D1526] p-4 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={lookupToken}
              onChange={(e) => setLookupToken(e.target.value.toUpperCase())}
              placeholder="Staff pass lookup by token (e.g. FPX-XXXX-XXXX-XXXX-XXXX)"
              className="h-11 w-full rounded-lg border border-slate-700 bg-[#060B17] pl-10 pr-4 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading || !lookupToken.trim()}
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-800 px-5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {lookupLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Lookup Pass
          </button>
        </form>
      )}

      {lookupError && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2.5 rounded-lg border border-red-500/30 bg-red-950/40 px-4 py-3 text-sm text-red-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          <span>{lookupError}</span>
        </div>
      )}

      {loadingPass ? (
        <div className="mt-8 flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0D1526] p-10 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
          Loading your digital pass from Cloud Firestore...
        </div>
      ) : pass ? (
        <section className="mt-8 overflow-hidden rounded-xl border border-slate-700/80 bg-[#0D1526]">
          <div className="h-1.5 w-full bg-gradient-to-r from-cyan-400 to-emerald-400" />

          <div className="grid grid-cols-1 divide-y divide-slate-800/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <div className="p-6 sm:p-8 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-lg font-extrabold tracking-tight text-slate-50">
                  FESTPASS <span className="text-cyan-400">X</span>
                </span>
                <span className="font-mono text-xs text-emerald-400">FIRESTORE VERIFIED PASS</span>
              </div>

              <p className="mt-1 text-xs text-slate-400">
                {pass.eventName} · {pass.eventDates}
              </p>

              <div className="mt-6 border-t border-slate-800/80 pt-6">
                <p className="text-xs font-medium text-slate-400">Pass Holder</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  {pass.studentName}
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  <span className="font-mono text-cyan-300">{pass.rollNumber}</span>
                  <span className="mx-2 text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  {pass.college}
                </p>
                <p className="mt-1 text-xs text-slate-500">{pass.campusLocation}</p>
              </div>

              <div className="mt-6 border-t border-slate-800/80 pt-6">
                <p className="text-xs font-medium text-slate-400">Authorized Workshops</p>
                <div className="mt-3 divide-y divide-slate-800/70">
                  {(enrichedPass ?? pass).workshops.map((ws) => (
                    <div
                      key={ws.id}
                      className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-100">
                          <span className="mr-2 font-mono text-xs text-cyan-400">{ws.code}</span>
                          {ws.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {ws.venue} · {ws.schedule}
                        </p>
                      </div>
                      <div className="text-xs font-medium whitespace-nowrap shrink-0">
                        {ws.checkedIn ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Checked In
                          </span>
                        ) : (
                          <span className="text-slate-400">Ready for Entry</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex items-start gap-2.5 border-t border-slate-800/80 pt-5 text-xs text-slate-400">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Privacy notice: This QR symbol stores only your opaque verification token (
                  <span className="font-mono text-slate-300">{pass.passToken}</span>). No email
                  address or private student profile data is encoded in the QR code.
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between bg-[#091020] p-6 sm:p-8 lg:col-span-5">
              <div className="flex w-full flex-col items-center text-center">
                <p className="text-xs font-medium text-slate-400">Gate Entry QR Code</p>

                <div className="mt-4 rounded-xl bg-white p-4">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`FESTPASS X QR code for token ${pass.passToken}`}
                      className="h-56 w-56 object-contain"
                    />
                  ) : (
                    <div className="flex h-56 w-56 items-center justify-center text-xs text-slate-500">
                      Generating QR...
                    </div>
                  )}
                </div>

                <p className="mt-4 font-mono text-base font-semibold tracking-wider text-cyan-300">
                  {pass.passToken}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Issued {new Date(pass.registeredAt).toLocaleString()}
                </p>
              </div>

              <div className="mt-6 flex w-full flex-col gap-3">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownload}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  {downloading ? 'Preparing PNG...' : 'Download Digital Pass (PNG)'}
                </button>

                <button
                  type="button"
                  disabled={downloadingQr}
                  onClick={handleDownloadQrOnly}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-950/30 px-4 text-xs font-semibold text-cyan-300 transition-colors hover:border-cyan-400/70 hover:bg-cyan-950/50 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingQr ? 'Preparing QR...' : 'Download QR Code Only (PNG)'}
                </button>

                <button
                  type="button"
                  onClick={handleCopyToken}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" />
                      Token Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy Verification Token
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : !authProfile ? (
        <section className="mt-8 rounded-xl border border-slate-800 bg-[#0D1526] p-10 text-center">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Sign In to View Your Digital Pass
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Student passes are restricted to their verified owner and authorized event staff for
            privacy protection.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={onGoogleSignIn}
            className="mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
          >
            {signingIn ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Sign In with Google
          </button>
        </section>
      ) : (
        <section className="mt-8 rounded-xl border border-slate-800 bg-[#0D1526] p-10 text-center">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            No Pass Issued for {authProfile.email}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Register your college details and select your workshops to generate a unique FESTPASS X
            QR pass.
          </p>
          <button
            type="button"
            onClick={onRegisterAnother}
            className="mt-6 inline-flex h-11 cursor-pointer items-center rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Complete Student Registration
          </button>
        </section>
      )}
    </main>
  );
};
