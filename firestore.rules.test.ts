/**
 * Security TDD verification spec for FESTPASS X Cloud Firestore rules.
 * Covers the Dirty Dozen attack payloads documented in security_spec.md.
 * Run with Firebase Emulator Suite:
 *   npx firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
export const DIRTY_DOZEN_SCENARIOS = [
  { id: 1, name: 'Unverified admin email spoof on /workshops/ws-evil', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Self-assigned super_admin role in /admins/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Shadow field isAdmin:true injected into /students/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-student PII read on /students/{otherUid}', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Student list scraping on /students', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Forged pass ownership in /passes/{token}', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Wrong workshop check-in in /attendance/{token}_{wsId}', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Duplicate check-in overwrite on /attendance/{token}_{wsId}', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Audit log update/delete tampering on /auditLogs/{logId}', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client backdated timestamp on /students/{uid}', expected: 'PERMISSION_DENIED' },
  { id: 11, name: '1.5KB junk document ID poisoning on /workshops', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Workshop capacity tampering by student on /workshops/{id}', expected: 'PERMISSION_DENIED' },
];
