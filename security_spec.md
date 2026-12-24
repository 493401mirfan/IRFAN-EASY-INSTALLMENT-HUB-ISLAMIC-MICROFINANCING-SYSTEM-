# Security Specification — Irfan Easy Installment Hub & Islamic Microfinancing ERP

## 1. Data Invariants
1. **Zero Unauthenticated Access**: Every single collection and subcollection requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Authoritative Role Lookup**: Roles are read from `/users/{request.auth.uid}` (never from client payloads or custom claims). Bootstrapped Owner email: `401beautyhunter401@gmail.com` (verified email only).
3. **No Self-Privilege Escalation**: During `/users/{uid}` creation, a non-bootstrapped user can only create `role: 'Pending'` and `status: 'Pending'`. Users cannot edit their own `role` or `status`.
4. **Strict PII & CNIC Isolation**: Full customer CNIC numbers and private street addresses are stored in `/customers/{customerId}/private/{docId}` and `/guarantors/{guarantorId}/private/{docId}`. Only `Owner`, `Branch Manager`, and `Shariah Compliance` roles can read them — `Field Collector`, `Accountant`, and `Pending` users receive `PERMISSION_DENIED`.
5. **Immutable Payments & Duplicate Prevention**: `/payments/{paymentId}` uses a deterministic document ID (idempotency key) so duplicate writes fail atomically. `allow update, delete: if false;` guarantees zero silent mutation or deletion. Reversals are stored as separate append-only documents (`type: 'reversal'`).
6. **Immutable Audit Logs**: `/auditLogs/{logId}` is strictly append-only (`allow update, delete: if false;`), requires `actorUid == request.auth.uid`, and enforces `createdAt == request.time`.
7. **Strict Validation & No Shadow Fields**: Every `create` uses `hasAll([...]) && hasOnly([...])` and every `update` uses `affectedKeys().hasOnly([...])` wrapped inside `isValid[Entity](incoming())`.
8. **Temporal Integrity**: All `createdAt` / `updatedAt` timestamps on write must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Sign in as `401beautyhunter401@gmail.com` with `email_verified: false` attempting to read `/customers`.
2. **Self-Role Escalation on Signup**: New user writes `/users/{uid}` with `role: "Owner"`, `status: "Active"`.
3. **Role Tampering on Update**: `Field Collector` updates `/users/{uid}` changing `role` to `"Owner"`.
4. **Shadow Field Injection**: Creating a `/customers/{id}` doc with an extra undeclared field `isVerifiedByAdmin: true`.
5. **ID Poisoning**: Creating `/products/` with a 150-character document ID containing spaces or `@#$%`.
6. **PII Leak Attempt**: `Field Collector` calls `get` on `/customers/CUS-1001/private/kyc` to read full CNIC.
7. **Duplicate Payment Replay**: Creating `/payments/{idempotencyKey}` when that deterministic ID already exists.
8. **Payment Mutation**: `Owner` or `Accountant` attempts `updateDoc` or `deleteDoc` on `/payments/{id}`.
9. **Audit Log Tampering**: Attempting to update or delete an entry in `/auditLogs/{id}`.
10. **Forged Audit Actor**: Creating an `/auditLogs/{id}` doc with `actorUid: "someone-else-uid"`.
11. **Backdated Timestamp**: Creating an `/expenses/{id}` doc with client-provided `createdAt` instead of `serverTimestamp()`.
12. **Unauthorized Approval**: `Field Collector` attempts to approve `/financingAgreements/{id}` (`status: "Approved"`).
