# Security Specification — BOOS LOOP Shared Sync

## 1. Data Invariants
1. Every server timer, queue entry, and kill log belongs strictly to an existing parent `/boards/{boardId}` document.
2. Unauthenticated or unverified users (`request.auth == null` or `email_verified != true`) have zero read or write access to any board or subcollection.
3. Only authenticated board members (`/boards/{boardId}/members/{uid}`) or the board owner / verified admin (`paodechanan2546@gmail.com`) can list, read, or mutate servers, queue items, and logs inside that board.
4. No PII (`email`, `phone`, `address`) is stored in `/members`, `/queue`, `/servers`, or `/logs`.
5. All document IDs (`boardId`, `memberId`, `serverId`, `queueId`, `logId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
6. All timestamps (`createdAt`, `updatedAt`, `joinedAt`) must equal `request.time`, and `createdAt` / `ownerId` / `addedBy` are immutable after creation.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/boards/boos-loop-main/servers`
2. Unverified email (`email_verified: false`) attempting admin override on `/boards/boos-loop-main`
3. Creating a server with a 2KB oversized `name` string (`> 60` chars)
4. Creating a server with a shadow field `isVerified: true`
5. Creating a board with `ownerId` set to another user's UID
6. Updating a board to change `ownerId` or `createdAt`
7. Creating a member doc with `role: "owner"` by a non-owner user
8. Creating a member doc under another user's UID (`memberId != request.auth.uid`)
9. Creating a server with invalid `tier: "vip"` or `durationSeconds: -10`
10. Updating a server with client-forged `updatedAt` != `request.time` or wrong `updatedBy`
11. Reading `/boards/{otherBoard}/servers` by a user who is not a member of `{otherBoard}`
12. Modifying an existing `/boards/{boardId}/logs/{logId}` entry (logs are append-only/deletable, never mutable)
