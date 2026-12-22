# EdarKit Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & Role Isolation**: Regular users can only create `/users/{uid}` with `role` in `['MEMBER', 'BUYER']` and `isMemberActivated == false`. Only verified Admins (`006akuntektok@gmail.com` or `/admins/{uid}`) can grant admin privileges or verify activation.
2. **PII Isolation**: Primary user `email` is isolated in `/users/{uid}/private/profile`, readable and writable only by the owner (`uid`) or verified Admin.
3. **Order Ownership & State**: Only verified Buyers (`buyerId == request.auth.uid`) can create `orders` starting in `PENDING_PAYMENT` with zeroed counters. Terminal states (`COMPLETED`, `CANCELLED`) lock non-admin updates.
4. **Whitelist Binding**: Only the owner (`memberId == request.auth.uid`) can create or toggle their own `whitelists` records.
5. **Submission Integrity**: `submissions` can only reference an existing `ACTIVE` order and an existing active `whitelist` owned by the submitting `memberId == request.auth.uid`.
6. **Immutable Ledger & Logs**: `walletTransactions` and `activityLogs` cannot be updated or deleted by any client.
7. **Server Timestamps & Bounded Strings/Arrays**: All `createdAt`/`updatedAt` timestamps must match `request.time`, all IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars), and all strings/lists have strict upper bounds.

## 2. Dirty Dozen Attack Payloads (Must Return `PERMISSION_DENIED`)
1. **Self-Admin Escalation**: Creating `/users/{uid}` with `role: "ADMIN"` or `isMemberActivated: true`.
2. **Shadow Field Injection**: Creating `/orders/{id}` with extra ghost field `isPaid: true`.
3. **Cross-Owner Whitelist Spoofing**: Creating `/whitelists/{id}` with `memberId` set to another user's UID.
4. **Unverified Email Write**: Creating `/orders/{id}` when `request.auth.token.email_verified == false`.
5. **PII Scraping**: Reading `/users/{otherUid}/private/profile` as a non-admin, non-owner user.
6. **Blanket List Query**: Listing `/submissions` without scoping to `memberId == uid` or `buyerId == uid && status == 'APPROVED'`.
7. **State Shortcutting**: Buyer creating `/orders/{id}` directly with `status: "ACTIVE"` or `approvedCount: 300`.
8. **Ledger Tampering**: Member updating or deleting `/walletTransactions/{txId}` or crediting `REWARD_APPROVED` directly.
9. **Terminal State Bypass**: Non-admin modifying an order whose `status` is `COMPLETED`.
10. **ID Poisoning**: Creating `/whitelists/{1.5KB-junk-id}` exceeding 128 chars or containing invalid characters.
11. **Backdated Timestamp**: Creating `/submissions/{id}` with a client-supplied `createdAt` not equal to `request.time`.
12. **Orphaned/Unowned Submission**: Submitting proof referencing a `whitelistId` owned by another Member or `isActive == false`.
