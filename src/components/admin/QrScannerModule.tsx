import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  ImageUp,
  Keyboard,
  Loader2,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getReadableFirestoreError } from '../../lib/firebase';
import { verifyAndRecordScanInFirestore } from '../../lib/firestoreService';
import { verifyAndQueueOfflineScan } from '../../lib/offlineDb';
import type { AuthProfile, ScanVerificationResult, Workshop } from '../../types';

interface QrScannerModuleProps {
  operator: AuthProfile;
  workshops: Workshop[];
  initialWorkshopId?: string;
  isOfflineActive: boolean;
  simulateOffline: boolean;
  onToggleSimulateOffline: (next: boolean) => void;
  cachedPassCount: number;
  onRefreshOfflineCache: () => Promise<void>;
  onScanCompleted: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const DEFAULT_GATES = ['GATE-A1', 'GATE-A2', 'GATE-B1', 'GATE-B2', 'GATE-C1', 'GATE-D1'];

export const QrScannerModule: React.FC<QrScannerModuleProps> = ({
  operator,
  workshops,
  initialWorkshopId,
  isOfflineActive,
  simulateOffline,
  onToggleSimulateOffline,
  cachedPassCount,
  onRefreshOfflineCache,
  onScanCompleted,
  onNotify,
}) => {
  const [selectedWorkshopId, setSelectedWorkshopId] = useState<string>(
    initialWorkshopId || workshops[0]?.id || ''
  );
  const [gateId, setGateId] = useState<string>('GATE-A1');
  const [manualToken, setManualToken] = useState<string>('');
  const [verifying, setVerifying] = useState<boolean>(false);

  const [cameraRunning, setCameraRunning] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ScanVerificationResult | null>(null);
  const [sessionHistory, setSessionHistory] = useState<ScanVerificationResult[]>([]);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastDecodedRef = useRef<{ token: string; time: number }>({ token: '', time: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialWorkshopId) {
      setSelectedWorkshopId(initialWorkshopId);
    } else if (!selectedWorkshopId && workshops.length > 0) {
      setSelectedWorkshopId(workshops[0].id);
    }
  }, [initialWorkshopId, workshops, selectedWorkshopId]);

  const activeWorkshop = workshops.find((w) => w.id === selectedWorkshopId);

  const processToken = useCallback(
    async (rawToken: string) => {
      const token = rawToken.trim().toUpperCase();
      if (!token) return;
      if (!selectedWorkshopId) {
        onNotify('error', 'No workshop selected', 'Seed or select a workshop before scanning.');
        return;
      }

      setVerifying(true);
      try {
        let result: ScanVerificationResult;

        if (isOfflineActive) {
          result = await verifyAndQueueOfflineScan({
            passToken: token,
            workshopId: selectedWorkshopId,
            workshopTitle: activeWorkshop?.title || selectedWorkshopId,
            gateId,
          });
        } else {
          try {
            result = await verifyAndRecordScanInFirestore({
              passToken: token,
              workshopId: selectedWorkshopId,
              gateId,
              operator,
              mode: 'online',
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable')) {
              result = await verifyAndQueueOfflineScan({
                passToken: token,
                workshopId: selectedWorkshopId,
                workshopTitle: activeWorkshop?.title || selectedWorkshopId,
                gateId,
              });
            } else {
              throw err;
            }
          }
        }

        setLastResult(result);
        setSessionHistory((prev) => [result, ...prev].slice(0, 12));

        if (result.accepted) {
          onNotify(
            result.mode === 'offline' ? 'info' : 'success',
            result.mode === 'offline' ? 'Queued offline (pending sync)' : 'Entry verified',
            result.message
          );
        } else {
          onNotify('error', 'Entry rejected', result.message);
        }

        onScanCompleted();
      } catch (err) {
        const message = getReadableFirestoreError(err);
        setLastResult({
          accepted: false,
          outcome: 'invalid',
          message,
          gateId,
          timestamp: new Date().toISOString(),
          mode: isOfflineActive ? 'offline' : 'online',
          scanId: `ERR-${Date.now()}`,
          workshopTitle: activeWorkshop?.title,
        });
        onNotify('error', 'Verification error', message);
      } finally {
        setVerifying(false);
      }
    },
    [
      isOfflineActive,
      selectedWorkshopId,
      activeWorkshop?.title,
      gateId,
      operator,
      onScanCompleted,
      onNotify,
    ]
  );

  const processTokenRef = useRef(processToken);
  useEffect(() => {
    processTokenRef.current = processToken;
  }, [processToken]);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown race
      }
      scannerRef.current = null;
    }
    setCameraRunning(false);
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      await stopCamera();
      const scanner = new Html5Qrcode('festpass-qr-reader');
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.333,
        },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastDecodedRef.current.token &&
            now - lastDecodedRef.current.time < 2500
          ) {
            return;
          }
          lastDecodedRef.current = { token: decodedText, time: now };
          void processTokenRef.current(decodedText);
        },
        () => {}
      );

      setCameraRunning(true);
    } catch (err) {
      scannerRef.current = null;
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera permission was denied or no camera device is available.';
      setCameraError(
        `${msg} You can still scan a downloaded QR pass PNG image or enter a pass token directly below.`
      );
      setCameraRunning(false);
    }
  };

  const cropPassCardQrFile = async (sourceFile: File): Promise<File | null> => {
    const objectUrl = URL.createObjectURL(sourceFile);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load uploaded image.'));
        img.src = objectUrl;
      });
      if (img.width <= img.height * 1.15) return null;
      const cropX = Math.floor(img.width * 0.58);
      const cropW = img.width - cropX;
      const cropH = img.height;
      const canvas = document.createElement('canvas');
      canvas.width = cropW;
      canvas.height = cropH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cropW, cropH);
      ctx.drawImage(img, cropX, 0, cropW, cropH, 0, 0, cropW, cropH);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (!blob) return null;
      return new File([blob], 'cropped-pass-qr.png', { type: 'image/png' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);

    let tempScanner: Html5Qrcode | null = null;
    try {
      tempScanner = new Html5Qrcode('festpass-qr-file-decoder');
      let decoded: string;
      try {
        decoded = await tempScanner.scanFile(file, false);
      } catch {
        // Fallback: crop the right QR half of a wide digital pass card PNG
        const cropped = await cropPassCardQrFile(file);
        if (!cropped) {
          throw new Error('No QR code detected');
        }
        decoded = await tempScanner.scanFile(cropped, false);
      }
      await processToken(decoded);
    } catch {
      setCameraError(
        'No readable QR code was detected in that image. Upload a downloaded FESTPASS X pass PNG, standalone QR PNG, or clear QR photo.'
      );
    } finally {
      if (tempScanner) {
        try {
          tempScanner.clear();
        } catch {
          // Ignore decoder cleanup race
        }
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualToken.trim() || verifying) return;
    await processToken(manualToken);
    setManualToken('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
            Gate QR Pass Scanner
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Scan student QR codes using the device camera, upload a pass image, or verify tokens
            directly against Cloud Firestore atomic transactions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleSimulateOffline(!simulateOffline)}
          className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            isOfflineActive
              ? 'border-amber-500/50 bg-amber-950/40 text-amber-300 hover:bg-amber-950/60'
              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
          }`}
        >
          {isOfflineActive ? (
            <>
              <WifiOff className="h-4 w-4 text-amber-400" />
              Offline Gate Mode Active
            </>
          ) : (
            <>
              <Wifi className="h-4 w-4 text-emerald-400" />
              Online Firestore Verification
            </>
          )}
        </button>
      </div>

      {isOfflineActive && cachedPassCount === 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-200 sm:flex-row sm:items-center">
          <span>
            IndexedDB offline pass cache is empty. Go online briefly to cache authorized pass tokens
            from Firestore before scanning offline.
          </span>
          <button
            type="button"
            onClick={() => {
              onToggleSimulateOffline(false);
              void onRefreshOfflineCache();
            }}
            className="cursor-pointer rounded-md bg-amber-400 px-3 py-1.5 font-semibold text-slate-950 whitespace-nowrap shrink-0"
          >
            Go Online &amp; Cache Passes
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#0D1526] p-5 md:grid-cols-12">
        <div className="md:col-span-6">
          <label htmlFor="scan-workshop" className="block text-xs font-medium text-slate-400">
            Active Workshop Gate
          </label>
          <select
            id="scan-workshop"
            value={selectedWorkshopId}
            onChange={(e) => setSelectedWorkshopId(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 text-sm text-slate-100 focus:border-cyan-400"
          >
            {workshops.length === 0 ? (
              <option value="">No workshops published yet</option>
            ) : (
              workshops.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.code} — {ws.title} ({ws.checkedInCount}/{ws.registeredCount} checked in)
                </option>
              ))
            )}
          </select>
        </div>

        <div className="md:col-span-3">
          <label htmlFor="scan-gate" className="block text-xs font-medium text-slate-400">
            Gate Terminal ID
          </label>
          <select
            id="scan-gate"
            value={gateId}
            onChange={(e) => setGateId(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3 font-mono text-sm text-slate-100 focus:border-cyan-400"
          >
            {DEFAULT_GATES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col justify-end md:col-span-3">
          <div className="flex h-11 items-center justify-between rounded-lg border border-slate-800 bg-[#080F1E] px-3.5 text-xs">
            <span className="text-slate-400">IndexedDB Cache</span>
            <span className="font-mono font-semibold text-cyan-300 tabular-nums">
              {cachedPassCount} passes
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-5 rounded-xl border border-slate-800 bg-[#0D1526] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Camera QR Reader
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {!cameraRunning ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
                >
                  <Camera className="h-4 w-4" />
                  Start Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/40 px-4 text-xs font-semibold text-red-200 transition-colors hover:bg-red-950/70 whitespace-nowrap"
                >
                  <CameraOff className="h-4 w-4" />
                  Stop Camera
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleScanImageFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 whitespace-nowrap"
              >
                <ImageUp className="h-4 w-4 text-cyan-400" />
                Scan Pass Image
              </button>
            </div>
          </div>

          {cameraError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-950/30 p-3.5 text-xs text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-[#050A14]">
            <div id="festpass-qr-reader" className="min-h-[260px] w-full" />
            <div id="festpass-qr-file-decoder" className="sr-only" />
            {!cameraRunning && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <Camera className="h-10 w-10 text-slate-600" />
                <p className="mt-3 text-sm font-medium text-slate-300">Camera Standby</p>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Click Start Camera to scan live QR passes, or upload a downloaded PNG pass image.
                </p>
              </div>
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="border-t border-slate-800/80 pt-5">
            <label
              htmlFor="manual-qr-token"
              className="flex items-center gap-2 text-xs font-medium text-slate-300"
            >
              <Keyboard className="h-3.5 w-3.5 text-cyan-400" />
              Direct Token Verification (USB Handheld Scanner / Manual Fallback)
            </label>
            <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
              <input
                id="manual-qr-token"
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value.toUpperCase())}
                placeholder="Paste or scan token (e.g. FPX-XXXX-XXXX-XXXX-XXXX)"
                className="h-11 flex-1 rounded-lg border border-slate-700 bg-[#060B17] px-3.5 font-mono text-sm text-slate-100 placeholder:font-sans placeholder:text-slate-500 focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={verifying || !manualToken.trim() || !selectedWorkshopId}
                className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {verifying && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify Pass
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500">
              <span>Test invalid token audit logging:</span>
              <button
                type="button"
                onClick={() => setManualToken('FPX-0000-0000-0000-0000')}
                className="cursor-pointer font-mono text-red-400 hover:underline"
              >
                FPX-0000-0000-0000-0000
              </button>
            </div>
          </form>
        </section>

        <section className="flex flex-col gap-5 lg:col-span-5">
          <div
            aria-live="polite"
            className={`rounded-xl border p-6 ${
              !lastResult
                ? 'border-slate-800 bg-[#0D1526]'
                : lastResult.accepted && lastResult.mode === 'online'
                ? 'border-emerald-500/60 bg-emerald-950/35'
                : lastResult.accepted && lastResult.mode === 'offline'
                ? 'border-amber-500/60 bg-amber-950/35'
                : 'border-red-500/60 bg-red-950/35'
            }`}
          >
            {!lastResult ? (
              <div className="py-8 text-center">
                <p className="font-display text-base font-semibold text-slate-200">
                  Ready for Gate Verification
                </p>
                <p className="mt-1.5 text-xs text-slate-400">
                  Verification results appear here immediately with green online approval, amber
                  pending offline status, or red rejection notices.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2.5">
                  {lastResult.accepted && lastResult.mode === 'online' ? (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
                  ) : lastResult.accepted && lastResult.mode === 'offline' ? (
                    <Clock className="h-6 w-6 shrink-0 text-amber-400" />
                  ) : (
                    <ShieldAlert className="h-6 w-6 shrink-0 text-red-400" />
                  )}
                  <div>
                    <p
                      className={`font-display text-lg font-bold ${
                        lastResult.accepted && lastResult.mode === 'online'
                          ? 'text-emerald-300'
                          : lastResult.accepted && lastResult.mode === 'offline'
                          ? 'text-amber-300'
                          : 'text-red-300'
                      }`}
                    >
                      {lastResult.accepted && lastResult.mode === 'online'
                        ? 'ENTRY VERIFIED'
                        : lastResult.accepted && lastResult.mode === 'offline'
                        ? 'PENDING OFFLINE SYNC'
                        : lastResult.outcome === 'duplicate'
                        ? 'DUPLICATE REJECTED'
                        : lastResult.outcome === 'wrong_workshop'
                        ? 'WRONG WORKSHOP'
                        : 'PASS REJECTED'}
                    </p>
                    <p className="text-xs text-slate-300">
                      {lastResult.gateId} ·{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(lastResult.timestamp).toLocaleTimeString()}
                      </span>
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-100">{lastResult.message}</p>

                {lastResult.studentName && (
                  <div className="mt-4 border-t border-white/10 pt-4 text-xs">
                    <p className="font-display text-base font-semibold text-white">
                      {lastResult.studentName}
                    </p>
                    <p className="mt-0.5 text-slate-300">
                      <span className="font-mono">{lastResult.rollNumber}</span>
                      {lastResult.workshopTitle ? ` · ${lastResult.workshopTitle}` : ''}
                    </p>
                  </div>
                )}

                <p className="mt-3 font-mono text-[11px] text-slate-400">
                  Scan ID: {lastResult.scanId} · Mode: {lastResult.mode.toUpperCase()}
                </p>
              </div>
            )}
          </div>

          <div className="flex-1 rounded-xl border border-slate-800 bg-[#0D1526]">
            <div className="border-b border-slate-800/80 px-5 py-3.5">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Terminal Scan Feed ({sessionHistory.length})
              </h3>
            </div>
            <div className="max-h-72 divide-y divide-slate-800/70 overflow-y-auto">
              {sessionHistory.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-slate-500">
                  Scans from this terminal session will appear here.
                </p>
              ) : (
                sessionHistory.map((item) => (
                  <div key={item.scanId} className="px-5 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold ${
                          item.accepted && item.mode === 'online'
                            ? 'text-emerald-400'
                            : item.accepted && item.mode === 'offline'
                            ? 'text-amber-400'
                            : 'text-red-400'
                        }`}
                      >
                        {item.accepted
                          ? item.mode === 'offline'
                            ? 'Pending Offline'
                            : 'Verified'
                          : item.outcome.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {new Date(item.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-200">
                      {item.studentName ? `${item.studentName} · ` : ''}
                      {item.workshopTitle || item.gateId}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">{item.scanId}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
