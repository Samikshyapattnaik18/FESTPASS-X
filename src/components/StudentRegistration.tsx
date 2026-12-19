import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertCircle, ArrowLeft, Check, Loader2, LogIn } from 'lucide-react';
import { getReadableFirestoreError } from '../lib/firebase';
import { registerStudentInFirestore } from '../lib/firestoreService';
import type { AuthProfile, PublicPassView, Workshop } from '../types';

interface StudentRegistrationProps {
  firebaseUser: User | null;
  authProfile: AuthProfile | null;
  existingPass: PublicPassView | null;
  workshops: Workshop[];
  initialWorkshopId?: string;
  signingIn: boolean;
  onGoogleSignIn: () => void;
  onRegistered: (pass: PublicPassView) => void;
  onViewExistingPass: () => void;
  onBack: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const StudentRegistration: React.FC<StudentRegistrationProps> = ({
  firebaseUser,
  authProfile,
  existingPass,
  workshops,
  initialWorkshopId,
  signingIn,
  onGoogleSignIn,
  onRegistered,
  onViewExistingPass,
  onBack,
  onNotify,
}) => {
  const [name, setName] = useState(authProfile?.displayName || '');
  const [rollNumber, setRollNumber] = useState('');
  const [college, setCollege] = useState('');
  const [selectedWorkshopIds, setSelectedWorkshopIds] = useState<string[]>(
    initialWorkshopId ? [initialWorkshopId] : []
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authProfile?.displayName && !name) {
      setName(authProfile.displayName);
    }
  }, [authProfile?.displayName, name]);

  const toggleWorkshop = (id: string, isFull: boolean) => {
    if (isFull && !selectedWorkshopIds.includes(id)) return;
    setSelectedWorkshopIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setFieldErrors((prev) => ({ ...prev, workshops: '' }));
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (name.trim().length < 2 || name.trim().length > 80) {
      errors.name = 'Enter your full name (2–80 characters).';
    }
    if (!/^[A-Za-z0-9\-_/]{3,32}$/.test(rollNumber.trim())) {
      errors.rollNumber = 'Roll number must be 3–32 alphanumeric characters (e.g. CS2024091).';
    }
    if (college.trim().length < 2 || college.trim().length > 120) {
      errors.college = 'Enter your college or university name (2–120 characters).';
    }
    if (selectedWorkshopIds.length === 0) {
      errors.workshops = 'Select at least one workshop track to continue.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!firebaseUser) {
      setServerError('Please sign in with Google first to complete registration.');
      return;
    }
    if (!validate()) return;

    setSubmitting(true);
    try {
      const pass = await registerStudentInFirestore({
        user: firebaseUser,
        name: name.trim(),
        rollNumber: rollNumber.trim(),
        college: college.trim(),
        workshopIds: selectedWorkshopIds,
      });
      onNotify(
        'success',
        'Registration saved to Cloud Firestore',
        `Digital pass ${pass.passToken} issued for ${pass.workshops.length} workshop(s).`
      );
      onRegistered(pass);
    } catch (err) {
      const message = getReadableFirestoreError(err);
      setServerError(message);
      onNotify('error', 'Registration failed', message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-400 transition-colors hover:text-slate-100"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Overview
      </button>

      <div className="mt-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50">
          Student Event Registration
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Sign in with Google to bind your verified identity to one unique FESTPASS X QR pass in
          Cloud Firestore.
        </p>
      </div>

      {/* Step 1: Google Sign-In Gate */}
      {!firebaseUser || !authProfile ? (
        <section className="mt-8 rounded-xl border border-slate-800 bg-[#0D1526] p-8 text-center">
          <h2 className="font-display text-xl font-bold text-slate-50">
            Verify Your Student Identity
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            FESTPASS X uses Google Authentication so each verified email receives a single private
            student record and an opaque QR token.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={onGoogleSignIn}
            className="mt-6 inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-lg bg-cyan-500 px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
          >
            {signingIn ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
          </button>
        </section>
      ) : existingPass ? (
        <section className="mt-8 rounded-xl border border-emerald-500/40 bg-[#0D1526] p-8 text-center">
          <h2 className="font-display text-xl font-bold text-slate-50">
            You Are Already Registered
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-300">
            Google account <span className="font-mono text-cyan-300">{authProfile.email}</span>{' '}
            already holds pass <span className="font-mono text-emerald-400">{existingPass.passToken}</span>.
          </p>
          <button
            type="button"
            onClick={onViewExistingPass}
            className="mt-6 inline-flex h-11 cursor-pointer items-center rounded-lg bg-emerald-500 px-6 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Open My Digital Pass
          </button>
        </section>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-8 rounded-xl border border-slate-800 bg-[#0D1526] p-6 sm:p-8"
        >
          {serverError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-950/40 p-4 text-sm text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-4 text-xs text-slate-400">
            <span>
              Signed in as <span className="font-medium text-slate-100">{authProfile.email}</span>
            </span>
            <span className="font-mono text-emerald-400">Google Verified</span>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="stu-name" className="block text-sm font-medium text-slate-200">
                Full Name
              </label>
              <input
                id="stu-name"
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors((p) => ({ ...p, name: '' }));
                }}
                placeholder="e.g. Rohan Deshmukh"
                className="mt-2 h-11 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
              />
              {fieldErrors.name && (
                <p className="mt-1.5 text-xs text-red-400">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label htmlFor="stu-email" className="block text-sm font-medium text-slate-200">
                Verified Google Email
              </label>
              <input
                id="stu-email"
                type="email"
                readOnly
                value={authProfile.email}
                className="mt-2 h-11 w-full cursor-not-allowed rounded-lg border border-slate-800 bg-[#090F1E] px-3.5 text-sm text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="stu-roll" className="block text-sm font-medium text-slate-200">
                Roll Number / Student ID
              </label>
              <input
                id="stu-roll"
                type="text"
                maxLength={32}
                value={rollNumber}
                onChange={(e) => {
                  setRollNumber(e.target.value.toUpperCase());
                  setFieldErrors((p) => ({ ...p, rollNumber: '' }));
                }}
                placeholder="e.g. CS2024148"
                className="mt-2 h-11 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
              />
              {fieldErrors.rollNumber && (
                <p className="mt-1.5 text-xs text-red-400">{fieldErrors.rollNumber}</p>
              )}
            </div>

            <div>
              <label htmlFor="stu-college" className="block text-sm font-medium text-slate-200">
                College / Institution Name
              </label>
              <input
                id="stu-college"
                type="text"
                maxLength={120}
                value={college}
                onChange={(e) => {
                  setCollege(e.target.value);
                  setFieldErrors((p) => ({ ...p, college: '' }));
                }}
                placeholder="e.g. National Institute of Technology"
                className="mt-2 h-11 w-full rounded-lg border border-slate-700 bg-[#060B17] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
              />
              {fieldErrors.college && (
                <p className="mt-1.5 text-xs text-red-400">{fieldErrors.college}</p>
              )}
            </div>
          </div>

          {/* Workshop Selection */}
          <div className="mt-8 border-t border-slate-800/80 pt-6">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Select Workshops
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Seats are reserved atomically in Cloud Firestore transactions.
                </p>
              </div>
              <span className="font-mono text-xs text-cyan-400 tabular-nums">
                {selectedWorkshopIds.length} selected
              </span>
            </div>

            {fieldErrors.workshops && (
              <p className="mt-2 text-xs text-red-400">{fieldErrors.workshops}</p>
            )}

            {workshops.length === 0 ? (
              <div className="mt-4 rounded-lg border border-slate-800 bg-[#060B17] p-6 text-center text-xs text-slate-400">
                No workshops are published yet. Ask the Super Admin to seed or configure workshop
                tracks first.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {workshops.map((ws) => {
                  const selected = selectedWorkshopIds.includes(ws.id);
                  const remaining = Math.max(0, ws.capacity - ws.registeredCount);
                  const isFull = remaining === 0;

                  return (
                    <button
                      key={ws.id}
                      type="button"
                      disabled={isFull && !selected}
                      onClick={() => toggleWorkshop(ws.id, isFull)}
                      className={`flex cursor-pointer flex-col justify-between rounded-lg border p-4 text-left transition-colors ${
                        selected
                          ? 'border-cyan-400 bg-cyan-950/30'
                          : isFull
                          ? 'cursor-not-allowed border-slate-800 bg-[#080E1D] opacity-60'
                          : 'border-slate-800 bg-[#060B17] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-cyan-400">
                            {ws.code}
                            {ws.isDemo && (
                              <span className="ml-2 font-sans text-amber-300">Demo</span>
                            )}
                          </p>
                          <p className="mt-1 font-display text-sm font-semibold text-slate-100">
                            {ws.title}
                          </p>
                        </div>
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                            selected
                              ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                              : 'border-slate-600 bg-transparent'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                        <span>{ws.schedule}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            isFull ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {isFull ? 'Full' : `${remaining} left`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-8 flex flex-col-reverse items-stretch justify-between gap-4 border-t border-slate-800/80 pt-6 sm:flex-row sm:items-center">
            <p className="text-xs text-slate-500">
              Private student info stays restricted to your Google account and authorized staff.
            </p>
            <button
              type="submit"
              disabled={submitting || workshops.length === 0}
              className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-500 px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Saving to Firestore...' : 'Register & Generate QR Pass'}
            </button>
          </div>
        </form>
      )}
    </main>
  );
};
