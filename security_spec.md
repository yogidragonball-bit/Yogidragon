# DailyDigest Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs exclusively to the authenticated user whose `request.auth.uid == userId`.
2. Private progress photos under `/users/{userId}/progressPhotos/{photoId}` are never readable or listable by any other user.
3. Waitlist (`/waitlist/{entryId}`) and feedback (`/feedback/{feedbackId}`) collections are write-only from clients; no client can read or list submitted emails or feedback.
4. Immutable ownership (`userId`, `uid`) and creation timestamps (`createdAt`) cannot be altered after creation.
5. All string fields enforce explicit `.size()` bounds and IDs match `^[a-zA-Z0-9_-]+$`.

## 2. Adversarial "Dirty Dozen" Payloads
1. Cross-user read on `/users/victim-uid` -> `PERMISSION_DENIED`.
2. Cross-user read on `/users/victim-uid/progressPhotos/photo1` -> `PERMISSION_DENIED`.
3. Cross-user list on `/users/victim-uid/foodLogs` -> `PERMISSION_DENIED`.
4. Spoofed `userId` inside `/users/attacker-uid/foodLogs/f1` (`userId: 'victim-uid'`) -> `PERMISSION_DENIED`.
5. Shadow ghost field (`isVerified: true` or `plan: 'pro_paid'`) on `/users/attacker-uid` -> `PERMISSION_DENIED`.
6. Client-forged `createdAt` timestamp on create -> `PERMISSION_DENIED`.
7. Mutating `createdAt` or `uid` on `/users/attacker-uid` update -> `PERMISSION_DENIED`.
8. Oversized ID poisoning (`> 128` chars or invalid chars) -> `PERMISSION_DENIED`.
9. Unbounded string payload (`name` > 100 chars on habit) -> `PERMISSION_DENIED`.
10. Reading/listing `/waitlist` as signed-in user -> `PERMISSION_DENIED`.
11. Unauthenticated write to `/users/any-uid/habits/h1` -> `PERMISSION_DENIED`.
12. Deleting another user's `/users/victim-uid/memories/m1` -> `PERMISSION_DENIED`.
