import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AdminLogin } from './components/AdminLogin';
import { DigitalPassView } from './components/DigitalPassView';
import { HomePage } from './components/HomePage';
import { PublicHeader, type PublicRoute } from './components/PublicHeader';
import { StudentRegistration } from './components/StudentRegistration';
import { ToastContainer } from './components/ToastContainer';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AdminLayout, type AdminSection } from './components/admin/AdminLayout';
import { AttendanceModule } from './components/admin/AttendanceModule';
import { AuditLogsModule } from './components/admin/AuditLogsModule';
import { OfflineSyncModule } from './components/admin/OfflineSyncModule';
import { QrScannerModule } from './components/admin/QrScannerModule';
import { StaffAndStudentsModule } from './components/admin/StaffAndStudentsModule';
import { WorkshopManagement } from './components/admin/WorkshopManagement';
import {
  auth,
  getReadableFirestoreError,
  googleProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  downloadOfflineCacheFromFirestore,
  fetchAdminConsoleData,
  fetchMyStudentPass,
  fetchPublicSummary,
  fetchWorkshops,
  resolveAuthProfile,
  seedDemoWorkshopsInFirestore,
  syncOfflineScansToFirestore,
} from './lib/firestoreService';
import {
  applyOfflineSyncResults,
  clearResolvedOfflineScans,
  getCachedWorkshops,
  getOfflineCacheStats,
  listOfflineScans,
  saveOfflineCache,
  type OfflineCacheStats,
} from './lib/offlineDb';
import type {
  AdminUser,
  AttendanceRecord,
  AuditLogEntry,
  AuthProfile,
  DashboardSummary,
  OfflinePendingScan,
  PublicEventSummary,
  PublicPassView,
  StaffInvite,
  StudentRecord,
  ToastNotification,
  Workshop,
} from './types';

const EMPTY_OFFLINE_STATS: OfflineCacheStats = {
  cachedPassCount: 0,
  cachedWorkshopCount: 0,
  pendingCount: 0,
  syncedCount: 0,
  conflictCount: 0,
  lastCacheSyncAt: null,
};

export function App() {
  // Navigation state
  const [viewMode, setViewMode] = useState<'public' | 'admin'>('public');
  const [publicRoute, setPublicRoute] = useState<PublicRoute>('home');
  const [adminSection, setAdminSection] = useState<AdminSection>('dashboard');
  const [preselectedWorkshopId, setPreselectedWorkshopId] = useState<string | undefined>(undefined);
  const [scannerWorkshopId, setScannerWorkshopId] = useState<string | undefined>(undefined);

  // Notifications
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const notify = useCallback(
    (type: ToastNotification['type'], title: string, description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, description }].slice(-4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  // Firebase Auth state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authProfile, setAuthProfile] = useState<AuthProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Public portal data (from live Cloud Firestore)
  const [publicSummary, setPublicSummary] = useState<PublicEventSummary | null>(null);
  const [publicWorkshops, setPublicWorkshops] = useState<Workshop[]>([]);
  const [publicLoading, setPublicLoading] = useState<boolean>(true);
  const [seedingWorkshops, setSeedingWorkshops] = useState<boolean>(false);
  const [activePass, setActivePass] = useState<PublicPassView | null>(null);
  const [loadingPass, setLoadingPass] = useState<boolean>(false);

  // Admin datasets (from live Cloud Firestore)
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [adminWorkshops, setAdminWorkshops] = useState<Workshop[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [staff, setStaff] = useState<AdminUser[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [adminLoading, setAdminLoading] = useState<boolean>(false);

  // Offline IndexedDB & Network state
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOffline] = useState<boolean>(false);
  const [offlineStats, setOfflineStats] = useState<OfflineCacheStats>(EMPTY_OFFLINE_STATS);
  const [offlineScans, setOfflineScans] = useState<OfflinePendingScan[]>([]);

  const isOfflineActive = !browserOnline || simulateOffline;
  const syncInFlightRef = useRef<boolean>(false);

  const refreshPublicData = useCallback(async () => {
    setPublicLoading(true);
    try {
      const ws = await fetchWorkshops();
      setPublicWorkshops(ws);
      setPublicSummary(await fetchPublicSummary(ws));
    } catch {
      try {
        const cachedWs = await getCachedWorkshops();
        if (cachedWs.length > 0) {
          setPublicWorkshops(cachedWs);
          setPublicSummary(await fetchPublicSummary(cachedWs));
        }
      } catch {
        // IndexedDB unavailable
      }
    } finally {
      setPublicLoading(false);
    }
  }, []);

  const refreshOfflineState = useCallback(async () => {
    try {
      const [stats, scans] = await Promise.all([getOfflineCacheStats(), listOfflineScans()]);
      setOfflineStats(stats);
      setOfflineScans(scans);
    } catch {
      // Ignore if IndexedDB blocked
    }
  }, []);

  const refreshMyPass = useCallback(
    async (user: User, wsList?: Workshop[]) => {
      setLoadingPass(true);
      try {
        const pass = await fetchMyStudentPass(user, wsList ?? publicWorkshops);
        setActivePass(pass);
      } catch {
        // No pass or transient error
      } finally {
        setLoadingPass(false);
      }
    },
    [publicWorkshops]
  );

  const refreshAdminData = useCallback(async () => {
    if (!authProfile?.isStaff) return;
    setAdminLoading(true);
    try {
      const data = await fetchAdminConsoleData(authProfile.role === 'super_admin');
      setDashboard(data.dashboard);
      setAdminWorkshops(data.dashboard.workshops);
      setStudents(data.students);
      setAttendance(data.attendance);
      setAuditLogs(data.auditLogs);
      setStaff(data.staff);
      setInvites(data.invites);
    } catch (err) {
      notify('error', 'Failed to load Firestore console data', getReadableFirestoreError(err));
    } finally {
      setAdminLoading(false);
    }
  }, [authProfile, notify]);

  const refreshOfflinePassCache = useCallback(async () => {
    if (!authProfile) return;
    if (authProfile.role !== 'super_admin' && authProfile.role !== 'gate_operator') return;
    const payload = await downloadOfflineCacheFromFirestore();
    await saveOfflineCache(payload.passes, payload.workshops, payload.generatedAt);
    await refreshOfflineState();
  }, [authProfile, refreshOfflineState]);

  const syncPendingOfflineScans = useCallback(async () => {
    if (!authProfile || isOfflineActive || syncInFlightRef.current) return null;
    if (authProfile.role !== 'super_admin' && authProfile.role !== 'gate_operator') return null;

    syncInFlightRef.current = true;
    try {
      const localScans = await listOfflineScans();
      const pending = localScans.filter((s) => s.syncState === 'pending');
      if (pending.length === 0) return { syncedCount: 0, conflictCount: 0 };

      const response = await syncOfflineScansToFirestore(
        pending.map((s) => ({
          scanId: s.scanId,
          passToken: s.passToken,
          workshopId: s.workshopId,
          gateId: s.gateId,
          scannedAt: s.scannedAt,
        })),
        authProfile
      );

      await applyOfflineSyncResults(response.results);
      await refreshOfflineState();
      await refreshAdminData();
      await refreshPublicData();
      return { syncedCount: response.syncedCount, conflictCount: response.conflictCount };
    } finally {
      syncInFlightRef.current = false;
    }
  }, [authProfile, isOfflineActive, refreshOfflineState, refreshAdminData, refreshPublicData]);

  // Startup connection validation & initial public load
  useEffect(() => {
    void testFirestoreConnection().then((res) => {
      if (!res.connected && res.error) {
        notify('error', 'Firestore offline', res.error);
      }
    });
    void refreshPublicData();
    void refreshOfflineState();
  }, [refreshPublicData, refreshOfflineState, notify]);

  // Firebase Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setAuthProfile(null);
        setActivePass(null);
        setDashboard(null);
        setStudents([]);
        setAttendance([]);
        setAuditLogs([]);
        setStaff([]);
        setInvites([]);
        setViewMode('public');
        setAuthLoading(false);
        return;
      }

      try {
        const profile = await resolveAuthProfile(user);
        setAuthProfile(profile);
        setAuthError(null);
        const ws = await fetchWorkshops().catch(() => []);
        if (ws.length > 0) {
          setPublicWorkshops(ws);
          setPublicSummary(await fetchPublicSummary(ws));
        }
        await refreshMyPass(user, ws);
      } catch (err) {
        setAuthError(getReadableFirestoreError(err));
      } finally {
        setAuthLoading(false);
      }
    });
    return unsubscribe;
  }, [refreshMyPass]);

  // Load admin data & pre-cache authorized passes into IndexedDB when staff signs in
  useEffect(() => {
    if (!authProfile?.isStaff) return;
    void refreshAdminData();
    if (
      !isOfflineActive &&
      (authProfile.role === 'super_admin' || authProfile.role === 'gate_operator')
    ) {
      void refreshOfflinePassCache().catch(() => {
        // Non-fatal if cache refresh deferred
      });
    }
  }, [authProfile, isOfflineActive, refreshAdminData, refreshOfflinePassCache]);

  // Online/Offline listener & auto-sync when connectivity returns
  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      notify('info', 'Internet connection restored', 'Ready to reconcile offline IndexedDB scans.');
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      notify('info', 'Network disconnected', 'Gate scanner switched to IndexedDB offline queue.');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify]);

  useEffect(() => {
    if (!isOfflineActive && authProfile?.isStaff && offlineStats.pendingCount > 0) {
      void syncPendingOfflineScans()
        .then((res) => {
          if (res && (res.syncedCount > 0 || res.conflictCount > 0)) {
            notify(
              'success',
              'Offline scans reconciled',
              `${res.syncedCount} verified, ${res.conflictCount} conflict(s) resolved.`
            );
          }
        })
        .catch(() => {});
    }
  }, [isOfflineActive, authProfile, offlineStats.pendingCount, syncPendingOfflineScans, notify]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await resolveAuthProfile(cred.user);
      setAuthProfile(profile);
      notify(
        'success',
        'Signed in with Google',
        `${profile.email} (${profile.role.replace('_', ' ')})`
      );
      if (profile.isStaff && publicRoute === 'login') {
        setViewMode('admin');
        setAdminSection('dashboard');
      }
    } catch (err) {
      const msg = getReadableFirestoreError(err);
      setAuthError(msg);
      notify('error', 'Google sign-in failed', msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setViewMode('public');
      setPublicRoute('home');
      notify('info', 'Signed out');
    } catch (err) {
      notify('error', 'Sign-out failed', getReadableFirestoreError(err));
    }
  };

  const handleSeedDemoWorkshops = async () => {
    if (authProfile?.role !== 'super_admin') {
      notify('error', 'Super Admin required', 'Only Super Admin can seed workshop templates.');
      return;
    }
    setSeedingWorkshops(true);
    try {
      const ws = await seedDemoWorkshopsInFirestore();
      setPublicWorkshops(ws);
      setPublicSummary(await fetchPublicSummary(ws));
      if (authProfile.isStaff) {
        await refreshAdminData();
      }
      notify(
        'success',
        '4 demo workshops saved to Firestore',
        'AI/ML, Web Dev, Cyber Security, and Robotics tracks are now live.'
      );
    } catch (err) {
      notify('error', 'Failed to seed workshops', getReadableFirestoreError(err));
    } finally {
      setSeedingWorkshops(false);
    }
  };

  const handleStudentRegistered = (pass: PublicPassView) => {
    setActivePass(pass);
    setPublicRoute('pass');
    void refreshPublicData();
    if (authProfile?.isStaff) {
      void refreshAdminData();
    }
  };

  const handleClearResolvedOffline = async () => {
    await clearResolvedOfflineScans();
    await refreshOfflineState();
    notify('info', 'Cleared resolved offline entries');
  };

  const adminUserDisplay: AdminUser | null = authProfile?.isStaff
    ? {
        id: authProfile.uid,
        email: authProfile.email,
        name: authProfile.displayName,
        role: authProfile.role as AdminUser['role'],
        createdAt: '',
      }
    : null;

  const mainView =
    viewMode === 'admin' && authProfile?.isStaff && adminUserDisplay ? (
      <AdminLayout
        user={adminUserDisplay}
        activeSection={adminSection}
        pendingOfflineCount={offlineStats.pendingCount}
        isOfflineActive={isOfflineActive}
        onSelectSection={(sec) => setAdminSection(sec)}
        onBackToPublic={() => {
          setViewMode('public');
          setPublicRoute('home');
          void refreshPublicData();
        }}
        onSignOut={() => void handleSignOut()}
      >
        {adminSection === 'dashboard' && (
          <AdminDashboard
            summary={dashboard}
            pendingOfflineCount={offlineStats.pendingCount}
            loading={adminLoading}
            seeding={seedingWorkshops}
            canScan={authProfile.role === 'super_admin' || authProfile.role === 'gate_operator'}
            isSuperAdmin={authProfile.role === 'super_admin'}
            onRefresh={() => {
              void refreshAdminData();
              void refreshOfflineState();
            }}
            onSeedDemoWorkshops={() => void handleSeedDemoWorkshops()}
            onOpenScanner={(wsId) => {
              setScannerWorkshopId(wsId);
              setAdminSection('scanner');
            }}
            onOpenOfflineSync={() => setAdminSection('offline')}
            onOpenAuditLogs={() => setAdminSection('audit')}
            onOpenAttendance={() => setAdminSection('attendance')}
          />
        )}

        {adminSection === 'scanner' &&
          (authProfile.role === 'super_admin' || authProfile.role === 'gate_operator') && (
            <QrScannerModule
              operator={authProfile}
              workshops={adminWorkshops.length > 0 ? adminWorkshops : publicWorkshops}
              initialWorkshopId={scannerWorkshopId}
              isOfflineActive={isOfflineActive}
              simulateOffline={simulateOffline}
              onToggleSimulateOffline={setSimulateOffline}
              cachedPassCount={offlineStats.cachedPassCount}
              onRefreshOfflineCache={refreshOfflinePassCache}
              onScanCompleted={() => {
                void refreshOfflineState();
                if (!isOfflineActive) {
                  void refreshAdminData();
                  void refreshPublicData();
                }
              }}
              onNotify={notify}
            />
          )}

        {adminSection === 'workshops' && (
          <WorkshopManagement
            workshops={adminWorkshops.length > 0 ? adminWorkshops : publicWorkshops}
            canEditCapacity={authProfile.role === 'super_admin'}
            seeding={seedingWorkshops}
            onSeedDemoWorkshops={() => void handleSeedDemoWorkshops()}
            onUpdated={() => {
              void refreshAdminData();
              void refreshPublicData();
            }}
            onNotify={notify}
          />
        )}

        {adminSection === 'attendance' && (
          <AttendanceModule
            attendance={attendance}
            pendingOfflineScans={offlineScans}
            workshops={adminWorkshops.length > 0 ? adminWorkshops : publicWorkshops}
            loading={adminLoading}
          />
        )}

        {adminSection === 'offline' &&
          (authProfile.role === 'super_admin' || authProfile.role === 'gate_operator') && (
            <OfflineSyncModule
              stats={offlineStats}
              scans={offlineScans}
              browserOnline={browserOnline}
              simulateOffline={simulateOffline}
              canSync={authProfile.role === 'super_admin' || authProfile.role === 'gate_operator'}
              onToggleSimulateOffline={setSimulateOffline}
              onRefreshCache={refreshOfflinePassCache}
              onSyncNow={syncPendingOfflineScans}
              onClearResolved={handleClearResolvedOffline}
            />
          )}

        {adminSection === 'audit' && (
          <AuditLogsModule
            logs={auditLogs}
            workshops={adminWorkshops.length > 0 ? adminWorkshops : publicWorkshops}
            loading={adminLoading}
            onRefresh={() => void refreshAdminData()}
          />
        )}

        {adminSection === 'registry' && (
          <StaffAndStudentsModule
            currentUserUid={authProfile.uid}
            students={students}
            workshops={adminWorkshops.length > 0 ? adminWorkshops : publicWorkshops}
            staff={staff}
            invites={invites}
            isSuperAdmin={authProfile.role === 'super_admin'}
            onChanged={() => void refreshAdminData()}
            onNotify={notify}
          />
        )}
      </AdminLayout>
    ) : (
      <div className="min-h-screen bg-[#060B17] text-slate-100">
        <PublicHeader
          currentRoute={publicRoute}
          authProfile={authProfile}
          onNavigate={(route) => setPublicRoute(route)}
          onOpenAdmin={() => setViewMode('admin')}
        />

        {publicRoute === 'home' && (
          <HomePage
            summary={publicSummary}
            workshops={publicWorkshops}
            authProfile={authProfile}
            loading={publicLoading}
            seeding={seedingWorkshops}
            onStartRegister={(workshopId) => {
              setPreselectedWorkshopId(workshopId);
              setPublicRoute('register');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onAdminLogin={() => {
              if (authProfile?.isStaff) {
                setViewMode('admin');
              } else {
                setPublicRoute('login');
              }
            }}
            onOpenPassLookup={() => setPublicRoute('pass')}
            onSeedDemoWorkshops={() => void handleSeedDemoWorkshops()}
          />
        )}

        {publicRoute === 'register' && (
          <StudentRegistration
            firebaseUser={firebaseUser}
            authProfile={authProfile}
            existingPass={activePass}
            workshops={publicWorkshops}
            initialWorkshopId={preselectedWorkshopId}
            signingIn={signingIn}
            onGoogleSignIn={() => void handleGoogleSignIn()}
            onRegistered={handleStudentRegistered}
            onViewExistingPass={() => setPublicRoute('pass')}
            onBack={() => setPublicRoute('home')}
            onNotify={notify}
          />
        )}

        {publicRoute === 'pass' && (
          <DigitalPassView
            pass={activePass}
            authProfile={authProfile}
            workshops={publicWorkshops}
            loadingPass={loadingPass}
            signingIn={signingIn}
            onGoogleSignIn={() => void handleGoogleSignIn()}
            onPassLoaded={(pass) => setActivePass(pass)}
            onRegisterAnother={() => {
              setPreselectedWorkshopId(undefined);
              setPublicRoute('register');
            }}
            onNotify={notify}
          />
        )}

        {publicRoute === 'login' && (
          <AdminLogin
            authProfile={authProfile}
            authLoading={authLoading}
            signingIn={signingIn}
            authError={authError}
            onGoogleSignIn={() => void handleGoogleSignIn()}
            onSignOut={() => void handleSignOut()}
            onOpenAdmin={() => setViewMode('admin')}
            onOpenMyPass={() => setPublicRoute('pass')}
            onOpenRegister={() => setPublicRoute('register')}
            onBack={() => setPublicRoute('home')}
          />
        )}
      </div>
    );

  return (
    <>
      {mainView}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}

export default App;
