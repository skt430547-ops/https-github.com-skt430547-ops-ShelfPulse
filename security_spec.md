# ShelfPulse Firestore Security Spec

## 1. Data Invariants
- Every user document at `users/{userId}` can only be read, created, updated, or deleted by the authenticated owner (`request.auth.uid == userId`).
- PII (`email`, `phoneNumber`, `gmailVerified`, `phoneVerified`) is strictly isolated inside `users/{userId}/private/profile`.
- `gmailVerified` can ONLY be `true` when the Firebase Auth token proves `request.auth.token.email_verified == true` and `request.auth.token.email == email`.
- `phoneVerified` can ONLY be `true` when the Firebase Auth token proves `request.auth.token.phone_number == phoneNumber`.
- Creating or updating a profile requires a verified identity (either verified email or verified phone number on the auth token).
- All timestamps (`createdAt`, `updatedAt`) must match `request.time`.
- Shadow fields and cross-user reads/writes are denied unconditionally.
- Listing `/users` or `/users/{userId}/private` is disabled.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user private read**: User B calls `get('/users/userA/private/profile')`.
2. **Cross-user write**: User B calls `set('/users/userA', { uid: 'userA', ... })`.
3. **Spoofed `gmailVerified`**: User creates `private/profile` with `email: 'admin@gmail.com', gmailVerified: true` while `email_verified: false`.
4. **Spoofed `phoneVerified`**: User sets `phoneNumber: '+919876543210', phoneVerified: true` while `token.phone_number` is null.
5. **Mismatched verified phone**: User sets `phoneNumber: '+911111111111', phoneVerified: true` while `token.phone_number == '+919876543210'`.
6. **Shadow field injection**: User adds `role: 'superadmin'` or `isAdmin: true` to `users/{uid}` or `private/profile`.
7. **ID poisoning**: User writes to `/users/` with a 500-char ID or invalid characters (`../hack`).
8. **Invalid phone format**: User writes `phoneNumber: 'not-a-phone-number'`.
9. **Oversized displayName**: User writes `displayName` with 500 characters (> 120).
10. **Immutable field tamper**: User updates `createdAt` or `uid` on an existing `users/{uid}` document.
11. **Client timestamp forgery**: User passes a past/future timestamp instead of `serverTimestamp()` (`request.time`).
12. **Blanket collection list**: Authenticated user tries `getDocs(collection(db, 'users'))` to enumerate store accounts.

## 3. Red Team Audit Summary
- **Identity Spoofing**: Closed via `isOwner(userId)` and `data.uid == userId && data.uid == request.auth.uid`.
- **Verification Flag Spoofing**: Closed via token checks against `request.auth.token.email_verified`, `request.auth.token.email`, and `request.auth.token.phone_number`.
- **Shadow Update / Value Poisoning**: Closed via `hasAll` + `hasOnly` in validation helpers and `affectedKeys().hasOnly(...)` on every update branch.
- **PII Isolation**: Closed via split subcollection `users/{userId}/private/profile` with owner-only `get` and `allow list: if false`.
- **Orphaned Private Profile**: Closed on create via `existsAfter(/databases/$(database)/documents/users/$(userId))`.
