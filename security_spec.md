# FESTPASS X — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Bootstrapped Super Admin**: Only a verified Google account matching `samikshyapattnaik18@gmail.com` (`email_verified == true`) or an active document in `/admins/{uid}` has elevated staff access.
2. **Role Separation & No Self-Elevation**: Students can never write to `/admins` or `/staffInvites` to elevate themselves. Creating `/admins/{uid}` from an invite requires a verified email matching a Super Admin-created `/staffInvites/{email}` doc with identical `role`.
3. **PII Isolation**: `/students/{uid}` contains `email` and `college`. `get` is restricted strictly to `isOwner(uid) || isStaff()`. `list` is restricted strictly to `isStaff()`.
4. **Opaque QR Pass Protection**: `/passes/{passToken}` excludes private email addresses. Students may read only their own pass; staff may read/list passes for gate verification and offline IndexedDB caching.
5. **Atomic Duplicate Check-In Prevention**: `/attendance/{attendanceId}` requires `attendanceId == passToken + '_' + workshopId`, allows `create` only, verifies the referenced pass exists and includes `workshopId`, and forbids `update` for non-Super-Admins.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must match `request.time`.
7. **Immutable Audit Trail**: `/auditLogs/{logId}` is strictly append-only (`update, delete: if false`) and restricted to `isStaff()` reads and `isOperatorOrAdmin()` writes.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoof**: Create `/workshops/ws-evil` with `email: 'samikshyapattnaik18@gmail.com'`, `email_verified: false`.
2. **Self-Assigned Admin Role**: Student writes `{ uid: 'stu1', role: 'super_admin' }` to `/admins/stu1` with no `/staffInvites` document.
3. **Shadow Field Injection on Student**: Student creates `/students/stu1` with extra ghost field `isAdmin: true`.
4. **Cross-Student PII Read**: Student A attempts `get` on `/students/studentB`.
5. **Student List Scraping**: Student attempts `list` on `/students`.
6. **Forged Pass Ownership**: Student A creates `/passes/FPX-1111-2222-3333-4444` with `studentUid: 'studentB'`.
7. **Wrong Workshop Check-In**: Gate Operator creates `/attendance/{token}_{workshopId}` where `workshopId` is NOT in `passes/{token}.workshopIds`.
8. **Duplicate Check-In Collision**: Gate Operator attempts second `create` on existing `/attendance/{token}_{workshopId}`.
9. **Audit Log Tampering**: Staff attempts `update` or `delete` on `/auditLogs/{logId}`.
10. **Client Timestamp Spoofing**: Student creates `/students/stu1` with backdated `registeredAt` != `request.time`.
11. **ID Poisoning**: Attacker creates `/workshops/` doc with 1.5KB junk document ID.
12. **Workshop Capacity Over-Decrement / Value Poisoning**: Student attempts to update `/workshops/ws-ai-ml` with `capacity: 999999` or negative `registeredCount`.
