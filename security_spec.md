# Security Specification — Ultimate Speed Racers (Firebase Auth & Cloud Save)

## 1. Data Invariants
1. **Owner-Only Profile & PII Isolation**: `/users/{userId}` holds `email` (Google account PII). Only the authenticated, verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can `get`, `create`, `update`, or `delete` their profile. Blanket `list` queries on `/users` are strictly denied.
2. **Master Gate on Progress**: `/users/{userId}/progress/{progressId}` only permits `progressId == 'main'`, only for the owning verified user, and requires the parent `/users/{userId}` document to exist on create/update/read/delete.
3. **Immutable Ownership & Timestamps**: `userId` and `createdAt` cannot change after creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
4. **No Shadow Fields & Strict Bounds**: Every document enforces exact `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update. Every string, list, map, and numeric field is bounded to prevent poisoning and quota abuse.
5. **No Admin Privilege Escalation**: No `role` or `isAdmin` field is accepted on user documents.

## 2. "Dirty Dozen" Attack Payloads (Must All Return `PERMISSION_DENIED`)
1. **Cross-user profile read**: User B calls `getDoc(doc(db, 'users', userA))` -> DENIED.
2. **User directory scraping**: User B calls `getDocs(collection(db, 'users'))` -> DENIED (`allow list: if false`).
3. **Spoofed owner UID on create**: User A creates `/users/userA` with `{ userId: 'userB', ... }` -> DENIED.
4. **Unverified email write**: Token with `email_verified: false` writes `/users/userA` -> DENIED.
5. **Shadow ghost field**: Creating `/users/userA` with extra `{ isAdmin: true }` -> DENIED.
6. **Display name XSS/oversize**: Updating `displayName` to `"<script>x</script>"` or `"A".repeat(40)` -> DENIED.
7. **ID poisoning**: Accessing `/users/${'a'.repeat(300)}` -> DENIED by `isValidId()`.
8. **Orphaned progress write**: Creating `/users/userA/progress/main` before `/users/userA` exists -> DENIED by Master Gate `exists(...)`.
9. **Wrong progress doc ID**: Writing `/users/userA/progress/hacked` -> DENIED (`progressId == 'main'`).
10. **Client-forged timestamp**: Creating `/users/userA/progress/main` with `createdAt: new Date(0)` -> DENIED (`request.time`).
11. **Unbounded array poisoning**: Saving `purchasedCars` with 500 elements -> DENIED (`size() <= 20`).
12. **Type poisoning on update**: Updating `coins` to `"999999"` or `-100` -> DENIED by `isValidPlayerProgress()`.
