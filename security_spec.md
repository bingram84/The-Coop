# Coop Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Default Deny**: Unmatched Firestore paths deny all reads and writes.
2. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info`, readable and writable only by `request.auth.uid == userId`.
3. **Single Owner Per Farm**: `/farms/{farmId}` has an immutable `ownerId`. Only the owner can change farm settings, plan tier, invite code, or delete the farm or any record inside it.
4. **Worker RBAC Verification Gate**:
   - An active worker (`/farms/{farmId}/members/{uid}` with `role == 'worker'`, `status == 'active'`) can read farm data and create logs/birds/tasks, **only** with `verificationStatus == 'pending'` and `createdBy == request.auth.uid`.
   - Workers **cannot** verify entries (`verificationStatus` cannot transition to `'verified'`), **cannot** modify `coops` directly (feed levels adjust only when the Owner commits/verifies), and **cannot** delete any document anywhere in the farm.
   - Revoking a member (`status: 'revoked'`) or deleting the member document immediately removes all read/write access to the farm and its subcollections.
5. **Invite Code Protection**: `/farmInvites/{inviteCode}` permits exact `get` only (no `list`). Submitting a join request requires an active invite whose `farmId` matches the path.
6. **Strict Schema & Size Bounds**: Every document enforces `hasAll` + `hasOnly` keys on create, `affectedKeys().hasOnly(...)` on action-based updates, strict string length limits, valid ID regexes, numeric bounds, and `request.time` timestamp validation.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Verified Worker Egg Log**: Worker creates `/farms/f1/eggLogs/e1` with `verificationStatus: "verified"`.
2. **Worker Deletes Permanent Egg Log**: Worker calls `delete` on `/farms/f1/eggLogs/e1`.
3. **Worker Verifies Own Pending Log**: Worker updates `/farms/f1/eggLogs/e1` changing `verificationStatus` from `"pending"` to `"verified"`.
4. **Identity Spoofing on Bird Creation**: Worker creates `/farms/f1/birds/b1` with `createdBy: "someone_else_uid"`.
5. **Shadow Ghost Field Injection**: Owner creates `/farms/f1/eggLogs/e2` with extra field `isAdmin: true`.
6. **Cross-User PII Read**: Authenticated non-owner reads `/users/victim_uid/private/info`.
7. **Unauthorized Farm List Scrape**: User lists `/farms` without filtering `ownerId == request.auth.uid`.
8. **Invite Code Enumeration**: User lists `/farmInvites` collection.
9. **Worker Mutates Subscription Plan**: Worker updates `/farms/f1` changing `plan: "pro"`.
10. **Owner Transfer Attack**: Attacker updates `/farms/f1` changing `ownerId` to their own UID.
11. **Oversized String / Resource Poisoning**: User creates `/farms/f1/coops/c1` with a 5,000-character `name` or invalid `coopId` containing spaces/symbols.
12. **Client Timestamp Forgery**: User creates `/farms/f1/eggLogs/e3` with `createdAt` set to a forged past timestamp instead of `serverTimestamp()`.
