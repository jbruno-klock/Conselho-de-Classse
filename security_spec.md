# Security Specification — Conselho de Classe Final 2026 (Colégio Fleming FLN)

## 1. Data Invariants
1. **Verified Identity Gate**: Every read and write to Firestore requires an authenticated Google user with `request.auth.token.email_verified == true`.
2. **PII Isolation**: Teacher email addresses are stored exclusively in `/users/{userId}` and readable only by the document owner (`request.auth.uid == userId`) or the verified bootstrapped admin (`jbruno.klock@gmail.com`). Live teacher presence in `/presence/{userId}` never stores emails or PII.
3. **Room Boundary Enforcement**: All collaborative council collections (`/council_records`, `/student_overrides`, `/resolved_pendentes`, `/presence`) strictly require `roomId == 'conselho-3serie-2026'` on both writes and `allow list` queries (`resource.data.roomId == 'conselho-3serie-2026'`), preventing blanket reads and cross-room leakage.
4. **Identity Attribution Integrity**: On every write to `/council_records`, `/student_overrides`, or `/resolved_pendentes`, `updatedByUid` MUST strictly equal `request.auth.uid`. On `/presence/{userId}`, `uid` MUST equal `userId` and `request.auth.uid`.
5. **Immutable Creation & Server Timestamps**: `createdAt` is immutable after creation (`incoming().createdAt == existing().createdAt`). `createdAt` on create and `updatedAt`/`lastSeen` on create/update MUST equal `request.time`.
6. **Privilege Escalation Guard**: Regular users creating `/users/{userId}` can only assign `role == 'teacher'` (unless verified admin email) and cannot modify `role` during updates.
7. **Volumetric & Key Strictness**: Every document validates path IDs via `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128`), enforces `hasAll` + `hasOnly` key allowlists, checks every string's `.size()`, and bounds numeric grades to `0..10` and percentages to `0..100`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Email Spoofing**: Claiming `email == 'jbruno.klock@gmail.com'` with `email_verified: false` attempting to read `/users/otherUid`.
2. **Self-Assigned Admin Role**: Non-admin user creating `/users/{myUid}` with `{ "role": "admin", ... }`.
3. **Role Escalation Update**: Existing teacher updating `/users/{myUid}` with `{ "role": "admin" }`.
4. **PII Cross-Read**: Teacher A calling `get` on `/users/{teacherBUid}`.
5. **Shadow / Ghost Field Injection**: Writing `/council_records/2012991_Arte` with an undeclared field `{ "isVerified": true }`.
6. **Author Identity Spoofing**: Teacher A writing `/council_records/2012991_Arte` with `{ "updatedByUid": "teacherB_uid" }`.
7. **Forged Client Timestamp**: Writing `/council_records/2012991_Arte` with client-supplied `updatedAt` != `request.time`.
8. **Immutable Field Mutation**: Updating `/council_records/2012991_Arte` while changing `recordId`, `roomId`, or `createdAt`.
9. **ID Poisoning**: Creating `/council_records/invalid id with spaces & 200 chars...`.
10. **Value Poisoning (Out-of-Range Grade)**: Updating `/council_records/2012991_Arte` with `{ "ef": 999 }` or `{ "obs": "<600 chars>" }`.
11. **Presence Impersonation**: Teacher A writing `/presence/{teacherBUid}` with another teacher's UID.
12. **Blanket Unfiltered List Query**: Listing `/council_records` without matching `roomId == 'conselho-3serie-2026'`, or listing `/users` as a non-admin.
