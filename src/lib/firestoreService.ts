import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from './firebase';
import type {
  AdminRole,
  AdminUser,
  AttendanceRecord,
  AuditLogEntry,
  AuthProfile,
  DashboardSummary,
  OfflineCachedPass,
  OfflineSyncItemResult,
  OfflineSyncResponse,
  PublicEventSummary,
  PublicPassView,
  ScanMode,
  ScanVerificationResult,
  StaffInvite,
  StudentRecord,
  Workshop,
} from '../types';

export const EVENT_META = {
  eventName: 'FESTPASS X — Annual Tech & Innovation Summit 2026',
  eventTagline: 'Smart Campus Event Pass & QR Check-In System',
  eventDates: 'December 21–22, 2026',
  campusLocation: 'Central Engineering Complex, North Campus',
};

// Clearly labeled demo/template workshop definitions used only when Super Admin explicitly seeds an empty database
export const DEMO_WORKSHOP_TEMPLATES: Array<
  Omit<Workshop, 'registeredCount' | 'checkedInCount' | 'updatedAt'>
> = [
  {
    id: 'ws-ai-ml',
    code: 'AIML-101',
    title: 'AI and Machine Learning',
    track: 'Applied Intelligence',
    venue: 'Block A · Auditorium 101',
    schedule: '10:00 AM – 12:30 PM',
    instructor: 'Dr. Kavita Narayanan',
    description:
      'Hands-on session covering transformer architectures, model evaluation pipelines, and edge inference deployment on campus compute clusters.',
    capacity: 120,
    isDemo: true,
  },
  {
    id: 'ws-web-dev',
    code: 'WEB-204',
    title: 'Web Development',
    track: 'Full-Stack Engineering',
    venue: 'Block B · Innovation Lab 204',
    schedule: '11:00 AM – 01:30 PM',
    instructor: 'Prof. Arjun Deshmukh',
    description:
      'Building resilient offline-first web applications with modern React, IndexedDB synchronization, and low-latency APIs.',
    capacity: 100,
    isDemo: true,
  },
  {
    id: 'ws-cyber-sec',
    code: 'CSEC-302',
    title: 'Cyber Security',
    track: 'Defense & AppSec',
    venue: 'Block C · Security Ops Studio',
    schedule: '02:00 PM – 04:30 PM',
    instructor: 'Dr. Rohan Kulkarni',
    description:
      'Practical threat modeling, zero-trust authentication patterns, cryptographic token design, and incident log forensics.',
    capacity: 80,
    isDemo: true,
  },
  {
    id: 'ws-robotics-iot',
    code: 'ROBO-405',
    title: 'Robotics and IoT',
    track: 'Embedded Systems',
    venue: 'Maker Hall · Robotics Bay 03',
    schedule: '03:00 PM – 05:30 PM',
    instructor: 'Prof. Meera Subramanian',
    description:
      'Autonomous sensor fusion, microcontroller telemetry, and closed-loop actuator control for smart campus robotics.',
    capacity: 60,
    isDemo: true,
  },
];

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function generateOpaquePassToken(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `FPX-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

function generateId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${hex}`;
}

function mapWorkshop(data: Record<string, unknown>, id: string): Workshop {
  return {
    id,
    code: String(data.code || ''),
    title: String(data.title || ''),
    track: String(data.track || ''),
    venue: String(data.venue || ''),
    schedule: String(data.schedule || ''),
    instructor: String(data.instructor || ''),
    description: String(data.description || ''),
    capacity: Number(data.capacity || 0),
    registeredCount: Number(data.registeredCount || 0),
    checkedInCount: Number(data.checkedInCount || 0),
    isDemo: Boolean(data.isDemo),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

// ============================================================================
// AUTH & RBAC ROLE RESOLUTION
// ============================================================================

export async function resolveAuthProfile(user: User): Promise<AuthProfile> {
  const emailLower = (user.email || '').trim().toLowerCase();
  const isBootstrappedSuperAdmin =
    Boolean(user.emailVerified) && emailLower === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();

  let role: AuthProfile['role'] = isBootstrappedSuperAdmin ? 'super_admin' : 'student';

  if (!isBootstrappedSuperAdmin && user.emailVerified && emailLower) {
    // 1. Check active /admins/{uid} role doc
    const adminRef = doc(db, 'admins', user.uid);
    try {
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        const docRole = adminSnap.data().role as AdminRole | undefined;
        if (docRole === 'super_admin' || docRole === 'gate_operator' || docRole === 'viewer') {
          role = docRole;
        }
      } else {
        // 2. Check pre-authorized /staffInvites/{emailLower} and claim role atomically if invited
        const inviteRef = doc(db, 'staffInvites', emailLower);
        const inviteSnap = await getDoc(inviteRef);
        if (inviteSnap.exists()) {
          const inviteData = inviteSnap.data();
          const invitedRole = inviteData.role as AdminRole;
          await setDoc(adminRef, {
            uid: user.uid,
            email: emailLower,
            name: String(inviteData.name || user.displayName || emailLower).slice(0, 80),
            role: invitedRole,
            assignedByUid: String(inviteData.createdByUid),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          role = invitedRole;
        }
      }
    } catch {
      try {
        const retrySnap = await getDoc(adminRef);
        if (retrySnap.exists()) {
          const docRole = retrySnap.data().role as AdminRole | undefined;
          if (docRole === 'super_admin' || docRole === 'gate_operator' || docRole === 'viewer') {
            role = docRole;
          }
        }
      } catch {
        // Non-staff user with no invite simply stays as 'student'
      }
    }
  }

  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'Campus Member',
    photoURL: user.photoURL || undefined,
    emailVerified: user.emailVerified,
    role,
    isStaff: role === 'super_admin' || role === 'gate_operator' || role === 'viewer',
    isBootstrappedSuperAdmin,
  };
}

// ============================================================================
// PUBLIC WORKSHOPS & SUMMARY
// ============================================================================

export async function fetchWorkshops(): Promise<Workshop[]> {
  try {
    const snap = await getDocs(query(collection(db, 'workshops'), limit(20)));
    const list = snap.docs.map((d) => mapWorkshop(d.data() as Record<string, unknown>, d.id));
    list.sort((a, b) => a.code.localeCompare(b.code));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workshops');
  }
}

export async function fetchPublicSummary(workshops: Workshop[]): Promise<PublicEventSummary> {
  let totalRegistered = workshops.reduce((sum, w) => sum + w.registeredCount, 0);
  // If signed in as staff, count unique student docs via aggregation query
  return {
    eventName: EVENT_META.eventName,
    eventTagline: EVENT_META.eventTagline,
    eventDates: EVENT_META.eventDates,
    campusLocation: EVENT_META.campusLocation,
    totalRegistered,
    totalCapacity: workshops.reduce((sum, w) => sum + w.capacity, 0),
    workshopCount: workshops.length,
    gatesActive: 4,
  };
}

// Explicit one-click demo workshop seed (Super Admin only, never auto-seeded on mount)
export async function seedDemoWorkshopsInFirestore(): Promise<Workshop[]> {
  try {
    const batch = writeBatch(db);
    for (const tpl of DEMO_WORKSHOP_TEMPLATES) {
      const ref = doc(db, 'workshops', tpl.id);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        batch.set(ref, {
          ...tpl,
          registeredCount: 0,
          checkedInCount: 0,
          isDemo: true,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return fetchWorkshops();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workshops');
  }
}

export async function updateWorkshopCapacityInFirestore(
  workshopId: string,
  newCapacity: number
): Promise<void> {
  const path = `workshops/${workshopId}`;
  try {
    const ref = doc(db, 'workshops', workshopId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Workshop not found in Firestore.');
      }
      const data = snap.data();
      const registeredCount = Number(data.registeredCount || 0);
      const checkedInCount = Number(data.checkedInCount || 0);
      if (newCapacity < Math.max(registeredCount, checkedInCount)) {
        throw new Error(
          `Capacity cannot be lower than current registrations (${Math.max(registeredCount, checkedInCount)}).`
        );
      }
      tx.update(ref, {
        capacity: newCapacity,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Capacity cannot')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// STUDENT REGISTRATION & DIGITAL PASS (ATOMIC FIRESTORE TRANSACTION)
// ============================================================================

export async function registerStudentInFirestore(input: {
  user: User;
  name: string;
  rollNumber: string;
  college: string;
  workshopIds: string[];
}): Promise<PublicPassView> {
  const uid = input.user.uid;
  const email = (input.user.email || '').trim().toLowerCase();
  const cleanName = input.name.trim().slice(0, 80);
  const cleanRoll = input.rollNumber.trim().toUpperCase().slice(0, 32);
  const cleanCollege = input.college.trim().slice(0, 120);
  const uniqueWorkshops = Array.from(new Set(input.workshopIds)).slice(0, 4);

  if (!input.user.emailVerified || !email) {
    throw new Error('Please sign in with a verified Google account to register.');
  }
  if (uniqueWorkshops.length === 0) {
    throw new Error('Select at least one workshop to register.');
  }

  const passToken = generateOpaquePassToken();

  try {
    const workshopDetails = await runTransaction(db, async (tx) => {
      const studentRef = doc(db, 'students', uid);
      const studentSnap = await tx.get(studentRef);
      if (studentSnap.exists()) {
        throw new Error('Your Google account is already registered for FESTPASS X. View your digital pass in Pass Lookup.');
      }

      const loadedWorkshops: Workshop[] = [];
      for (const wid of uniqueWorkshops) {
        const wsRef = doc(db, 'workshops', wid);
        const wsSnap = await tx.get(wsRef);
        if (!wsSnap.exists()) {
          throw new Error(`Selected workshop (${wid}) no longer exists.`);
        }
        const ws = mapWorkshop(wsSnap.data() as Record<string, unknown>, wid);
        if (ws.registeredCount >= ws.capacity) {
          throw new Error(`${ws.title} has reached its maximum seat capacity (${ws.capacity}).`);
        }
        const regRef = doc(db, 'registrations', `${uid}_${wid}`);
        const regSnap = await tx.get(regRef);
        if (regSnap.exists()) {
          throw new Error(`You are already registered for ${ws.title}.`);
        }
        loadedWorkshops.push(ws);
      }

      // 1. Private Student Profile (PII isolated to owner or staff)
      tx.set(studentRef, {
        uid,
        name: cleanName,
        email,
        rollNumber: cleanRoll,
        college: cleanCollege,
        workshopIds: uniqueWorkshops,
        passToken,
        isDemo: false,
        registeredAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Opaque QR Pass Registry (ZERO private email)
      const passRef = doc(db, 'passes', passToken);
      tx.set(passRef, {
        passToken,
        studentUid: uid,
        studentName: cleanName,
        rollNumber: cleanRoll,
        workshopIds: uniqueWorkshops,
        isDemo: false,
        createdAt: serverTimestamp(),
      });

      // 3. Deterministic seat locks & atomic workshop registeredCount increment
      for (const ws of loadedWorkshops) {
        const regRef = doc(db, 'registrations', `${uid}_${ws.id}`);
        tx.set(regRef, {
          studentUid: uid,
          workshopId: ws.id,
          passToken,
          createdAt: serverTimestamp(),
        });
        tx.update(doc(db, 'workshops', ws.id), {
          registeredCount: ws.registeredCount + 1,
          updatedAt: serverTimestamp(),
        });
      }

      return loadedWorkshops;
    });

    return {
      passToken,
      studentUid: uid,
      studentName: cleanName,
      rollNumber: cleanRoll,
      college: cleanCollege,
      registeredAt: new Date().toISOString(),
      eventName: EVENT_META.eventName,
      eventDates: EVENT_META.eventDates,
      campusLocation: EVENT_META.campusLocation,
      workshops: workshopDetails.map((ws) => ({
        id: ws.id,
        code: ws.code,
        title: ws.title,
        venue: ws.venue,
        schedule: ws.schedule,
        checkedIn: false,
      })),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already registered') ||
        error.message.includes('seat capacity') ||
        error.message.includes('no longer exists'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `students/${uid}`);
  }
}

export async function fetchMyStudentPass(
  user: User,
  workshops: Workshop[]
): Promise<PublicPassView | null> {
  const path = `students/${user.uid}`;
  try {
    const studentSnap = await getDoc(doc(db, 'students', user.uid));
    if (!studentSnap.exists()) return null;

    const s = studentSnap.data();
    const passToken = String(s.passToken || '');
    const workshopIds = Array.isArray(s.workshopIds) ? (s.workshopIds as string[]) : [];

    // Scoped attendance query matching Firestore allow list rule (studentUid == request.auth.uid)
    const attSnap = await getDocs(
      query(collection(db, 'attendance'), where('studentUid', '==', user.uid), limit(20))
    );
    const checkedInMap = new Map<string, string>();
    for (const d of attSnap.docs) {
      const a = d.data();
      checkedInMap.set(String(a.workshopId), String(a.scannedAt || timestampToIso(a.createdAt)));
    }

    const wsLookup = new Map(workshops.map((w) => [w.id, w]));

    return {
      passToken,
      studentUid: user.uid,
      studentName: String(s.name || ''),
      rollNumber: String(s.rollNumber || ''),
      college: String(s.college || ''),
      registeredAt: timestampToIso(s.registeredAt),
      eventName: EVENT_META.eventName,
      eventDates: EVENT_META.eventDates,
      campusLocation: EVENT_META.campusLocation,
      workshops: workshopIds.map((wid) => {
        const ws = wsLookup.get(wid);
        const checkedAt = checkedInMap.get(wid);
        return {
          id: wid,
          code: ws?.code || wid.toUpperCase(),
          title: ws?.title || wid,
          venue: ws?.venue || 'Campus Venue',
          schedule: ws?.schedule || '',
          checkedIn: Boolean(checkedAt),
          checkedInAt: checkedAt,
        };
      }),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupPassByTokenForStaff(
  passToken: string,
  workshops: Workshop[]
): Promise<PublicPassView | null> {
  const cleanToken = passToken.trim().toUpperCase();
  if (!/^FPX-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(cleanToken)) {
    throw new Error('Invalid token format. Expected FPX-XXXX-XXXX-XXXX-XXXX.');
  }
  try {
    const passSnap = await getDoc(doc(db, 'passes', cleanToken));
    if (!passSnap.exists()) return null;

    const p = passSnap.data();
    const studentUid = String(p.studentUid || '');
    const workshopIds = Array.isArray(p.workshopIds) ? (p.workshopIds as string[]) : [];

    let college = 'Registered Attendee';
    const studentSnap = await getDoc(doc(db, 'students', studentUid)).catch(() => null);
    if (studentSnap && studentSnap.exists()) {
      college = String(studentSnap.data().college || college);
    }

    const checkedInMap = new Map<string, string>();
    for (const wid of workshopIds) {
      const attSnap = await getDoc(doc(db, 'attendance', `${cleanToken}_${wid}`));
      if (attSnap.exists()) {
        const a = attSnap.data();
        checkedInMap.set(wid, String(a.scannedAt || timestampToIso(a.createdAt)));
      }
    }

    const wsLookup = new Map(workshops.map((w) => [w.id, w]));

    return {
      passToken: cleanToken,
      studentUid,
      studentName: String(p.studentName || ''),
      rollNumber: String(p.rollNumber || ''),
      college,
      registeredAt: timestampToIso(p.createdAt),
      eventName: EVENT_META.eventName,
      eventDates: EVENT_META.eventDates,
      campusLocation: EVENT_META.campusLocation,
      workshops: workshopIds.map((wid) => {
        const ws = wsLookup.get(wid);
        const checkedAt = checkedInMap.get(wid);
        return {
          id: wid,
          code: ws?.code || wid.toUpperCase(),
          title: ws?.title || wid,
          venue: ws?.venue || 'Campus Venue',
          schedule: ws?.schedule || '',
          checkedIn: Boolean(checkedAt),
          checkedInAt: checkedAt,
        };
      }),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `passes/${cleanToken}`);
  }
}

// ============================================================================
// SERVER-AUTHORIZED CHECK-IN & ATOMIC DUPLICATE PREVENTION
// ============================================================================

export async function verifyAndRecordScanInFirestore(input: {
  passToken: string;
  workshopId: string;
  gateId: string;
  operator: AuthProfile;
  mode: ScanMode;
  scanId?: string;
  scannedAt?: string;
}): Promise<ScanVerificationResult> {
  const cleanToken = input.passToken.trim().toUpperCase();
  const cleanGate = input.gateId.trim().toUpperCase().replace(/[^A-Z0-9\-_]/g, '').slice(0, 32) || 'GATE-A1';
  const scanId = input.scanId?.trim() || generateId('SCN');
  const scannedAt = input.scannedAt || new Date().toISOString();
  const operatorEmail = input.operator.email.toLowerCase();

  const tokenMatchesFormat = /^FPX-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(cleanToken);

  // Record audit log for malformed token immediately
  if (!tokenMatchesFormat) {
    const logId = generateId('AUD');
    const message = 'Invalid QR token format. Expected opaque FESTPASS X token.';
    try {
      await setDoc(doc(db, 'auditLogs', logId), {
        id: logId,
        scanId,
        passToken: cleanToken.slice(0, 80) || 'EMPTY',
        workshopId: input.workshopId,
        gateId: cleanGate,
        operatorUid: input.operator.uid,
        operatorEmail,
        mode: input.mode,
        outcome: 'invalid',
        message,
        scannedAt,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if log rejected
    }
    return {
      accepted: false,
      outcome: 'invalid',
      message,
      gateId: cleanGate,
      timestamp: scannedAt,
      mode: input.mode,
      scanId,
    };
  }

  const attendanceId = `${cleanToken}_${input.workshopId}`;

  try {
    const verdict = await runTransaction(db, async (tx) => {
      const wsRef = doc(db, 'workshops', input.workshopId);
      const passRef = doc(db, 'passes', cleanToken);
      const attRef = doc(db, 'attendance', attendanceId);
      const logId = generateId('AUD');
      const logRef = doc(db, 'auditLogs', logId);

      const [wsSnap, passSnap, attSnap] = await Promise.all([
        tx.get(wsRef),
        tx.get(passRef),
        tx.get(attRef),
      ]);

      const wsTitle = wsSnap.exists() ? String(wsSnap.data().title) : input.workshopId;

      if (!wsSnap.exists()) {
        const message = 'Target workshop does not exist in Firestore.';
        tx.set(logRef, {
          id: logId,
          scanId,
          passToken: cleanToken,
          workshopId: input.workshopId,
          gateId: cleanGate,
          operatorUid: input.operator.uid,
          operatorEmail,
          mode: input.mode,
          outcome: 'invalid',
          message,
          scannedAt,
          createdAt: serverTimestamp(),
        });
        return {
          accepted: false,
          outcome: 'invalid' as const,
          message,
          gateId: cleanGate,
          timestamp: scannedAt,
          mode: input.mode,
          scanId,
        };
      }

      if (!passSnap.exists()) {
        const message = 'Unrecognized QR token. No matching pass found in Cloud Firestore.';
        tx.set(logRef, {
          id: logId,
          scanId,
          passToken: cleanToken,
          workshopId: input.workshopId,
          workshopTitle: wsTitle.slice(0, 100),
          gateId: cleanGate,
          operatorUid: input.operator.uid,
          operatorEmail,
          mode: input.mode,
          outcome: 'invalid',
          message,
          scannedAt,
          createdAt: serverTimestamp(),
        });
        return {
          accepted: false,
          outcome: 'invalid' as const,
          message,
          gateId: cleanGate,
          timestamp: scannedAt,
          mode: input.mode,
          scanId,
          workshopTitle: wsTitle,
        };
      }

      const passData = passSnap.data();
      const studentUid = String(passData.studentUid);
      const studentName = String(passData.studentName);
      const rollNumber = String(passData.rollNumber);
      const workshopIds = Array.isArray(passData.workshopIds)
        ? (passData.workshopIds as string[])
        : [];

      if (!workshopIds.includes(input.workshopId)) {
        const message = `${studentName} is not registered for ${wsTitle}.`;
        tx.set(logRef, {
          id: logId,
          scanId,
          passToken: cleanToken,
          studentName: studentName.slice(0, 80),
          rollNumber: rollNumber.slice(0, 32),
          workshopId: input.workshopId,
          workshopTitle: wsTitle.slice(0, 100),
          gateId: cleanGate,
          operatorUid: input.operator.uid,
          operatorEmail,
          mode: input.mode,
          outcome: 'wrong_workshop',
          message,
          scannedAt,
          createdAt: serverTimestamp(),
        });
        return {
          accepted: false,
          outcome: 'wrong_workshop' as const,
          message,
          gateId: cleanGate,
          timestamp: scannedAt,
          mode: input.mode,
          scanId,
          studentName,
          rollNumber,
          workshopTitle: wsTitle,
        };
      }

      // Deterministic duplicate check inside atomic transaction
      if (attSnap.exists()) {
        const existingAtt = attSnap.data();
        // Idempotent match for repeated offline sync retry with same scanId
        if (input.mode === 'offline' && existingAtt.scanId === scanId) {
          return {
            accepted: true,
            outcome: 'valid' as const,
            message: 'Offline scan already reconciled earlier (idempotent match).',
            gateId: String(existingAtt.gateId),
            timestamp: String(existingAtt.scannedAt || scannedAt),
            mode: input.mode,
            scanId,
            studentName,
            rollNumber,
            workshopTitle: wsTitle,
          };
        }

        const outcome = input.mode === 'offline' ? ('conflict_rejected' as const) : ('duplicate' as const);
        const existingGate = String(existingAtt.gateId || 'gate');
        const existingTime = String(existingAtt.scannedAt || '');
        const message =
          input.mode === 'offline'
            ? `Sync conflict resolved: ${studentName} already checked in at ${existingGate}.`
            : `Duplicate entry blocked: ${studentName} already checked in at ${existingGate}.`;

        tx.set(logRef, {
          id: logId,
          scanId,
          passToken: cleanToken,
          studentName: studentName.slice(0, 80),
          rollNumber: rollNumber.slice(0, 32),
          workshopId: input.workshopId,
          workshopTitle: wsTitle.slice(0, 100),
          gateId: cleanGate,
          operatorUid: input.operator.uid,
          operatorEmail,
          mode: input.mode,
          outcome,
          message,
          scannedAt,
          createdAt: serverTimestamp(),
        });

        return {
          accepted: false,
          outcome,
          message,
          gateId: cleanGate,
          timestamp: new Date().toISOString(),
          mode: input.mode,
          scanId,
          studentName,
          rollNumber,
          workshopTitle: wsTitle,
          alreadyCheckedInAt: existingTime,
        };
      }

      const wsData = wsSnap.data();
      const capacity = Number(wsData.capacity || 0);
      const checkedInCount = Number(wsData.checkedInCount || 0);

      if (checkedInCount >= capacity) {
        const message = `${wsTitle} has reached maximum room capacity (${capacity}).`;
        tx.set(logRef, {
          id: logId,
          scanId,
          passToken: cleanToken,
          studentName: studentName.slice(0, 80),
          rollNumber: rollNumber.slice(0, 32),
          workshopId: input.workshopId,
          workshopTitle: wsTitle.slice(0, 100),
          gateId: cleanGate,
          operatorUid: input.operator.uid,
          operatorEmail,
          mode: input.mode,
          outcome: 'capacity_exceeded',
          message,
          scannedAt,
          createdAt: serverTimestamp(),
        });
        return {
          accepted: false,
          outcome: 'capacity_exceeded' as const,
          message,
          gateId: cleanGate,
          timestamp: scannedAt,
          mode: input.mode,
          scanId,
          studentName,
          rollNumber,
          workshopTitle: wsTitle,
        };
      }

      const syncedAt = input.mode === 'offline' ? new Date().toISOString() : undefined;
      const attPayload: Record<string, unknown> = {
        attendanceId,
        scanId,
        passToken: cleanToken,
        studentUid,
        studentName: studentName.slice(0, 80),
        rollNumber: rollNumber.slice(0, 32),
        workshopId: input.workshopId,
        workshopTitle: wsTitle.slice(0, 100),
        gateId: cleanGate,
        operatorUid: input.operator.uid,
        operatorEmail,
        mode: input.mode,
        status: 'verified',
        scannedAt,
        createdAt: serverTimestamp(),
      };
      if (syncedAt) {
        attPayload.syncedAt = syncedAt;
      }

      const message =
        input.mode === 'offline'
          ? `Offline scan verified and reconciled on Firestore for ${studentName} at ${cleanGate}.`
          : `Check-in verified and recorded for ${studentName} at ${cleanGate}.`;

      tx.set(attRef, attPayload);
      tx.update(wsRef, {
        checkedInCount: checkedInCount + 1,
        updatedAt: serverTimestamp(),
      });
      tx.set(logRef, {
        id: logId,
        scanId,
        passToken: cleanToken,
        studentName: studentName.slice(0, 80),
        rollNumber: rollNumber.slice(0, 32),
        workshopId: input.workshopId,
        workshopTitle: wsTitle.slice(0, 100),
        gateId: cleanGate,
        operatorUid: input.operator.uid,
        operatorEmail,
        mode: input.mode,
        outcome: 'valid',
        message,
        scannedAt,
        createdAt: serverTimestamp(),
      });

      const record: AttendanceRecord = {
        id: attendanceId,
        attendanceId,
        scanId,
        passToken: cleanToken,
        studentId: studentUid,
        studentName,
        rollNumber,
        workshopId: input.workshopId,
        workshopTitle: wsTitle,
        gateId: cleanGate,
        operatorUid: input.operator.uid,
        operatorEmail,
        mode: input.mode,
        status: 'verified',
        scannedAt,
        syncedAt,
      };

      return {
        accepted: true,
        outcome: 'valid' as const,
        message,
        gateId: cleanGate,
        timestamp: scannedAt,
        mode: input.mode,
        scanId,
        studentName,
        rollNumber,
        workshopTitle: wsTitle,
        attendanceRecord: record,
      };
    });

    return verdict;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance/${attendanceId}`);
  }
}

export async function syncOfflineScansToFirestore(
  scans: Array<{
    scanId: string;
    passToken: string;
    workshopId: string;
    gateId: string;
    scannedAt: string;
  }>,
  operator: AuthProfile
): Promise<OfflineSyncResponse> {
  const ordered = [...scans].sort(
    (a, b) => new Date(a.scannedAt).getTime() - new Date(b.scannedAt).getTime()
  );

  const results: OfflineSyncItemResult[] = [];
  let syncedCount = 0;
  let conflictCount = 0;

  for (const item of ordered) {
    const verdict = await verifyAndRecordScanInFirestore({
      passToken: item.passToken,
      workshopId: item.workshopId,
      gateId: item.gateId,
      operator,
      mode: 'offline',
      scanId: item.scanId,
      scannedAt: item.scannedAt,
    });
    if (verdict.accepted) {
      syncedCount += 1;
    } else {
      conflictCount += 1;
    }
    results.push({
      scanId: item.scanId,
      passToken: item.passToken,
      workshopId: item.workshopId,
      accepted: verdict.accepted,
      outcome: verdict.outcome,
      message: verdict.message,
      resolvedAt: new Date().toISOString(),
    });
  }

  return { syncedCount, conflictCount, results };
}

// ============================================================================
// ADMIN QUERIES & OFFLINE CACHE EXPORT
// ============================================================================

export async function downloadOfflineCacheFromFirestore(): Promise<{
  passes: OfflineCachedPass[];
  workshops: Workshop[];
  generatedAt: string;
}> {
  try {
    const [workshops, passesSnap, attSnap] = await Promise.all([
      fetchWorkshops(),
      getDocs(query(collection(db, 'passes'), limit(500))),
      getDocs(query(collection(db, 'attendance'), limit(1000))),
    ]);

    const checkedInByToken = new Map<string, string[]>();
    for (const d of attSnap.docs) {
      const a = d.data();
      const token = String(a.passToken);
      const wid = String(a.workshopId);
      const list = checkedInByToken.get(token) || [];
      if (!list.includes(wid)) list.push(wid);
      checkedInByToken.set(token, list);
    }

    const generatedAt = new Date().toISOString();
    const passes: OfflineCachedPass[] = passesSnap.docs.map((d) => {
      const p = d.data();
      const token = String(p.passToken || d.id);
      return {
        passToken: token,
        studentName: String(p.studentName || ''),
        rollNumber: String(p.rollNumber || ''),
        college: 'Verified Campus Attendee',
        workshopIds: Array.isArray(p.workshopIds) ? (p.workshopIds as string[]) : [],
        checkedInWorkshopIds: checkedInByToken.get(token) || [],
        cachedAt: generatedAt,
      };
    });

    return { passes, workshops, generatedAt };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'passes');
  }
}

export async function fetchAdminConsoleData(isSuperAdmin: boolean): Promise<{
  dashboard: DashboardSummary;
  students: StudentRecord[];
  attendance: AttendanceRecord[];
  auditLogs: AuditLogEntry[];
  staff: AdminUser[];
  invites: StaffInvite[];
}> {
  try {
    const [
      workshops,
      studentsSnap,
      passesCountSnap,
      attendanceSnap,
      auditSnap,
    ] = await Promise.all([
      fetchWorkshops(),
      getDocs(query(collection(db, 'students'), limit(300))),
      getCountFromServer(collection(db, 'passes')),
      getDocs(query(collection(db, 'attendance'), orderBy('createdAt', 'desc'), limit(300))),
      getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(300))),
    ]);

    const students: StudentRecord[] = studentsSnap.docs.map((d) => {
      const s = d.data();
      return {
        id: d.id,
        uid: String(s.uid || d.id),
        name: String(s.name || ''),
        email: String(s.email || ''),
        rollNumber: String(s.rollNumber || ''),
        college: String(s.college || ''),
        workshopIds: Array.isArray(s.workshopIds) ? (s.workshopIds as string[]) : [],
        passToken: String(s.passToken || ''),
        isDemo: Boolean(s.isDemo),
        registeredAt: timestampToIso(s.registeredAt),
        updatedAt: timestampToIso(s.updatedAt),
      };
    });

    const studentCollegeMap = new Map(students.map((s) => [s.uid, s.college]));

    const attendance: AttendanceRecord[] = attendanceSnap.docs.map((d) => {
      const a = d.data();
      const studentUid = String(a.studentUid || '');
      return {
        id: d.id,
        attendanceId: String(a.attendanceId || d.id),
        scanId: String(a.scanId || ''),
        passToken: String(a.passToken || ''),
        studentId: studentUid,
        studentName: String(a.studentName || ''),
        rollNumber: String(a.rollNumber || ''),
        college: studentCollegeMap.get(studentUid),
        workshopId: String(a.workshopId || ''),
        workshopTitle: String(a.workshopTitle || ''),
        gateId: String(a.gateId || ''),
        operatorUid: String(a.operatorUid || ''),
        operatorEmail: String(a.operatorEmail || ''),
        mode: a.mode === 'offline' ? 'offline' : 'online',
        status: 'verified',
        scannedAt: String(a.scannedAt || timestampToIso(a.createdAt)),
        syncedAt: typeof a.syncedAt === 'string' ? a.syncedAt : undefined,
      };
    });

    const auditLogs: AuditLogEntry[] = auditSnap.docs.map((d) => {
      const l = d.data();
      return {
        id: d.id,
        scanId: String(l.scanId || ''),
        timestamp: timestampToIso(l.createdAt || l.scannedAt),
        passToken: String(l.passToken || ''),
        studentName: typeof l.studentName === 'string' ? l.studentName : undefined,
        rollNumber: typeof l.rollNumber === 'string' ? l.rollNumber : undefined,
        workshopId: typeof l.workshopId === 'string' ? l.workshopId : undefined,
        workshopTitle: typeof l.workshopTitle === 'string' ? l.workshopTitle : undefined,
        gateId: String(l.gateId || ''),
        operatorEmail: String(l.operatorEmail || ''),
        mode: l.mode === 'offline' ? 'offline' : 'online',
        outcome: (l.outcome as AuditLogEntry['outcome']) || 'invalid',
        message: String(l.message || ''),
      };
    });

    let staff: AdminUser[] = [];
    let invites: StaffInvite[] = [];

    if (isSuperAdmin) {
      const [adminsSnap, invitesSnap] = await Promise.all([
        getDocs(query(collection(db, 'admins'), limit(100))),
        getDocs(query(collection(db, 'staffInvites'), limit(100))),
      ]);
      staff = adminsSnap.docs.map((d) => {
        const a = d.data();
        return {
          id: d.id,
          email: String(a.email || ''),
          name: String(a.name || ''),
          role: (a.role as AdminRole) || 'viewer',
          createdAt: timestampToIso(a.createdAt),
        };
      });
      invites = invitesSnap.docs.map((d) => {
        const i = d.data();
        return {
          email: String(i.email || d.id),
          name: String(i.name || ''),
          role: (i.role as AdminRole) || 'viewer',
          createdByUid: String(i.createdByUid || ''),
          createdAt: timestampToIso(i.createdAt),
        };
      });
    }

    const totalCapacity = workshops.reduce((sum, w) => sum + w.capacity, 0);
    const validScansCount = auditLogs.filter((l) => l.outcome === 'valid').length;
    const invalidScansCount = auditLogs.filter(
      (l) =>
        l.outcome === 'invalid' ||
        l.outcome === 'wrong_workshop' ||
        l.outcome === 'capacity_exceeded'
    ).length;
    const duplicateScansCount = auditLogs.filter(
      (l) => l.outcome === 'duplicate' || l.outcome === 'conflict_rejected'
    ).length;
    const offlineSyncedCount = attendance.filter((a) => a.mode === 'offline').length;

    const dashboard: DashboardSummary = {
      totalRegistered: students.length,
      totalPasses: passesCountSnap.data().count,
      totalCheckIns: attendance.length,
      totalCapacity,
      validScansCount,
      invalidScansCount,
      duplicateScansCount,
      offlineSyncedCount,
      workshops,
      recentAlerts: auditLogs.filter((l) => l.outcome !== 'valid').slice(0, 8),
      recentCheckIns: attendance.slice(0, 8),
    };

    return { dashboard, students, attendance, auditLogs, staff, invites };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin-console');
  }
}

// ============================================================================
// SUPER ADMIN STAFF INVITE & ROLE MANAGEMENT
// ============================================================================

export async function createStaffInviteInFirestore(input: {
  email: string;
  name: string;
  role: AdminRole;
  createdByUid: string;
}): Promise<StaffInvite> {
  const emailLower = input.email.trim().toLowerCase();
  const path = `staffInvites/${emailLower}`;
  try {
    await setDoc(doc(db, 'staffInvites', emailLower), {
      email: emailLower,
      name: input.name.trim().slice(0, 80),
      role: input.role,
      createdByUid: input.createdByUid,
      createdAt: serverTimestamp(),
    });
    return {
      email: emailLower,
      name: input.name.trim().slice(0, 80),
      role: input.role,
      createdByUid: input.createdByUid,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeStaffInviteInFirestore(email: string): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  try {
    await deleteDoc(doc(db, 'staffInvites', emailLower));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staffInvites/${emailLower}`);
  }
}

export async function updateAdminRoleInFirestore(
  uid: string,
  role: AdminRole
): Promise<void> {
  try {
    await updateDoc(doc(db, 'admins', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admins/${uid}`);
  }
}

export async function removeAdminMemberInFirestore(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}
