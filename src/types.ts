export type AdminRole = 'super_admin' | 'gate_operator' | 'viewer';
export type AppRole = 'student' | AdminRole;

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  createdAt: string;
}

export interface StaffInvite {
  email: string;
  name: string;
  role: AdminRole;
  createdByUid: string;
  createdAt: string;
}

export interface AuthProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  emailVerified: boolean;
  role: AppRole;
  isStaff: boolean;
  isBootstrappedSuperAdmin: boolean;
}

export interface Workshop {
  id: string;
  code: string;
  title: string;
  track: string;
  venue: string;
  schedule: string;
  instructor: string;
  description: string;
  capacity: number;
  registeredCount: number;
  checkedInCount: number;
  isDemo?: boolean;
  updatedAt?: string;
}

export interface StudentRecord {
  id: string;
  uid: string;
  name: string;
  email: string;
  rollNumber: string;
  college: string;
  workshopIds: string[];
  passToken: string;
  isDemo?: boolean;
  registeredAt: string;
  updatedAt?: string;
}

export interface PublicPassWorkshop {
  id: string;
  code: string;
  title: string;
  venue: string;
  schedule: string;
  checkedIn: boolean;
  checkedInAt?: string;
}

export interface PublicPassView {
  passToken: string;
  studentUid?: string;
  studentName: string;
  rollNumber: string;
  college: string;
  registeredAt: string;
  eventName: string;
  eventDates: string;
  campusLocation: string;
  workshops: PublicPassWorkshop[];
}

export type ScanMode = 'online' | 'offline';

export type ScanOutcome =
  | 'valid'
  | 'invalid'
  | 'duplicate'
  | 'wrong_workshop'
  | 'capacity_exceeded'
  | 'conflict_rejected';

export interface AttendanceRecord {
  id: string;
  attendanceId?: string;
  scanId: string;
  passToken: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  college?: string;
  workshopId: string;
  workshopTitle: string;
  gateId: string;
  operatorUid?: string;
  operatorEmail: string;
  mode: ScanMode;
  status: 'verified' | 'pending_sync';
  scannedAt: string;
  syncedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  scanId?: string;
  timestamp: string;
  passToken: string;
  studentName?: string;
  rollNumber?: string;
  workshopId?: string;
  workshopTitle?: string;
  gateId: string;
  operatorEmail: string;
  mode: ScanMode;
  outcome: ScanOutcome;
  message: string;
}

export interface DashboardSummary {
  totalRegistered: number;
  totalPasses: number;
  totalCheckIns: number;
  totalCapacity: number;
  validScansCount: number;
  invalidScansCount: number;
  duplicateScansCount: number;
  offlineSyncedCount: number;
  workshops: Workshop[];
  recentAlerts: AuditLogEntry[];
  recentCheckIns: AttendanceRecord[];
}

export interface PublicEventSummary {
  eventName: string;
  eventTagline: string;
  eventDates: string;
  campusLocation: string;
  totalRegistered: number;
  totalCapacity: number;
  workshopCount: number;
  gatesActive: number;
}

export interface ScanVerificationResult {
  accepted: boolean;
  outcome: ScanOutcome;
  message: string;
  gateId: string;
  timestamp: string;
  mode: ScanMode;
  scanId: string;
  studentName?: string;
  rollNumber?: string;
  college?: string;
  workshopTitle?: string;
  alreadyCheckedInAt?: string;
  attendanceRecord?: AttendanceRecord;
}

export interface OfflineCachedPass {
  passToken: string;
  studentName: string;
  rollNumber: string;
  college: string;
  workshopIds: string[];
  checkedInWorkshopIds: string[];
  cachedAt: string;
}

export interface OfflinePendingScan {
  scanId: string;
  passToken: string;
  workshopId: string;
  workshopTitle: string;
  gateId: string;
  scannedAt: string;
  studentName?: string;
  rollNumber?: string;
  localVerdict: 'pending_valid';
  syncState: 'pending' | 'synced' | 'conflict';
  syncMessage?: string;
  syncedAt?: string;
}

export interface OfflineSyncItemResult {
  scanId: string;
  passToken: string;
  workshopId: string;
  accepted: boolean;
  outcome: ScanOutcome;
  message: string;
  resolvedAt: string;
}

export interface OfflineSyncResponse {
  syncedCount: number;
  conflictCount: number;
  results: OfflineSyncItemResult[];
}

export interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
