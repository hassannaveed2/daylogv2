# Daylog Security Specification

## 1. Data Invariants

1. **Private Personal Ownership**: Every `users`, `projects`, `timeEntries`, `dailyReports`, and `tasks` document is strictly owned by a single verified user (`request.auth.uid == ownerId` and `request.auth.token.email_verified == true`). No cross-user reads or writes are permitted.
2. **PII Isolation**: `/users/{userId}` restricts `get` strictly to `userId == request.auth.uid` and denies `list` unconditionally (`allow list: if false`).
3. **Referential Integrity**: A `timeEntries` or `tasks` document cannot be created or reassigned to a `projectId` unless `/projects/{projectId}` exists and is owned by `request.auth.uid`.
4. **Immutable Identity & Timestamps**: `id`, `ownerId`/`uid`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Payloads**: All IDs match `^[a-zA-Z0-9_\-]+$` (max 128 chars), strings enforce explicit `.size()` ceilings (`title <= 140`, `description <= 600`), `durationMinutes` is an integer in `[1, 1440]`, `totalMinutes` is an integer in `[0, 1440]`, and `tasks.status`/`priority` validate against strict enums.

## 2. Adversarial Payloads ("Dirty Dozen")

1. **Unauthenticated read/write**: Missing `request.auth` on `/projects`, `/timeEntries`, or `/tasks`.
2. **Unverified email spoofing**: `request.auth != null` with `email_verified: false`.
3. **Cross-user `ownerId` spoofing on create**: Authenticated User A creates a `Project` or `Task` with `ownerId: "user_B"`.
4. **Blanket `users` list scrape**: Authenticated user attempts `list` on `/users`.
5. **Ghost / Shadow field injection**: Creating a `DailyReport` or `Task` with an extra `isAdmin: true` or `verified: true` field.
6. **Oversized ID poisoning**: Writing `/projects/<200-char-string>` or `/tasks/<200-char-string>` or invalid characters in `id`.
7. **Orphaned TimeEntry or Task**: Creating a `TimeEntry` or `Task` referencing a non-existent `projectId`.
8. **Cross-owner Project Hijack**: Creating or reassigning a `TimeEntry` or `Task` to a `projectId` owned by another user.
9. **Immutable field mutation**: Updating `ownerId` or `createdAt` on an existing `Project` or `Task`.
10. **Forged client timestamp**: Creating a `DailyReport` or `Task` with `createdAt` in the past instead of `request.time`.
11. **Value poisoning on whitelisted update key**: Updating `durationMinutes` to `-50`, `color` to `"red"`, or `tasks.status` to `"hacked"`.
12. **Cross-user list query**: Querying `/timeEntries` or `/tasks` without scoping to `ownerId == request.auth.uid`.
