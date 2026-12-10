# GoodNews Baby — Family Memories Feature Plan

Status: planning baseline on `feature/memories-edit-family-management`. This branch starts from the tested family-album preview commit `5302b446b6b444ca2448f72348eb34cb504866df`. It is preview/staging work only. Do not merge, deploy to production, or apply migrations to production without explicit product-owner approval.

## Existing implementation and overlap audit

The current release candidate and stacked Memories branches already provide:
- Private family timelines with owner and accepted-member access checks.
- Invitation creation and acceptance, including invited-email matching and expiring one-time tokens.
- A private `memory-media` Storage bucket and media metadata records.
- Memory creation, deletion, shared/private visibility, and one-memory guest links.
- A redesigned photo-first timeline, language selection, and a milestone memory type.
- Account-deletion and Storage-cleanup implementation, with destructive end-to-end failure/retry and pagination verification still outstanding.

The existing schema has `memory_timelines`, `memory_members`, `memory_invitations`, `memory_items`, and `memory_media`. `memory_items` includes caption, kind, occurred_on, milestone_type, visibility, created_by, created_at, updated_at and deleted_at. `memory_media` stores one row per media object and already references a memory, so multiple files can be represented without making each photo a separate memory.

## Feature scope and implementation order

### Workstream A — Edit memories and family management (this branch)

1. **Edit memories**
   - Allow the author to edit their own memory; allow the timeline owner to edit memories in the timeline, subject to the intended ownership rules.
   - Editable fields: caption, memory kind where safe, occurred-on date, milestone label, and visibility.
   - Do not permit changing timeline_id, created_by, or ownership from the client.
   - Preserve the existing private/shared access model. A visibility change must be checked by RLS and verified by affected member sessions.
   - Keep guest links independent; editing visibility must not silently create or broaden a guest link.

2. **Family management**
   - Add an owner-only member management view listing accepted members and pending invitations without exposing token hashes or raw invitation tokens.
   - Owner can revoke pending invitations and remove accepted members.
   - A removed member must immediately lose timeline, memory, signed-media refresh, and Storage object access.
   - Prevent removing the timeline owner or allowing a contributor to manage other members.
   - Avoid exposing unnecessary account details; show only safe display information such as email/name where available and role/status.
   - Invitation revocation must invalidate the stored invitation and acceptance RPC must reject it.

3. **Verification**
   - Add tests for author edits, owner edits, unauthorized edits, immutable protected fields, and private/shared visibility transitions.
   - Test owner, accepted member, removed member, pending invitee, and unrelated account.
   - Verify direct Storage access after member removal, not only hidden UI.
   - Test invite revoke, expiry, replay, and matching-email rules.
   - Do not use production identities or data for destructive tests.

### Workstream B — Multiple photo uploads (separate PR)

- Use the existing one-to-many `memory_media` relation.
- Support multi-select image upload with per-file validation, progress, retry, and partial-failure recovery.
- Keep the current video flow separate initially.
- Enforce the existing MIME allowlist and 50 MB per-object ceiling; decide and document a total-per-memory cap before implementation.
- Clean up orphaned Storage objects and metadata on failed saves.
- Ensure each media object inherits the parent memory's visibility through RLS and Storage policies.

### Workstream C — Baby milestone journey (separate PR)

- Build a dedicated chronological milestone view using existing milestone memories first.
- Add age/date grouping and milestone templates only after confirming the baby's date-of-birth source and privacy rules.
- Do not create duplicate milestone records when a user edits or reorders a milestone.
- Keep manual memories and suggested milestones distinguishable.

### Workstream D — Reactions and comments (separate PR)

- Add normalized reactions and comments linked to memory IDs.
- RLS must derive access from the parent memory and timeline membership/visibility, not merely authenticated status.
- Private memories must not leak through counts, notifications, search, or nested queries.
- Define comment edit/delete ownership and owner moderation before schema work.
- Add abuse controls (length limits, rate limits, and report/hide strategy) before enabling broadly.

### Workstream E — Notifications (separate PR)

- Start with in-app notifications and user preferences.
- Generate events only after successful committed actions.
- Avoid notification content that leaks private captions or media to unauthorized recipients.
- Push notifications are a later platform integration after Android/iOS packaging is stable.
- Include deduplication, read state, retention, and opt-out behavior.

### Workstream F — Memory export (separate PR)

- Offer individual media download and a full timeline archive.
- Generate exports server-side with authorization rechecked at request time.
- Include only memories/media visible to the requesting user; never include private items authored by another member.
- Use short-lived download links, bounded archive size, and cleanup of temporary files.
- A printable PDF memory book can follow the secure archive implementation.

## Release integration and gates

1. Keep the existing dependency chain: PR #13 release candidate -> PR #14 redesign -> PR #15 family-album default. Do not merge these independently until their final combined diff, migrations, and CI are reviewed.
2. Treat PR #10 as an upstream security change already represented in the release candidate; verify the exact migration and code are present once, not duplicated.
3. Complete outstanding account-deletion success/failure/retry, Storage direct API, unverified-email invitation, and latest-game regression checks.
4. Run lint, TypeScript, Deno unit tests/type checks, and production build on the final combined branch.
5. Validate all schema changes on isolated staging only, inspect RLS and Storage policies, and run Supabase security/performance advisors.
6. Test preview with owner, invited member, removed member, and unrelated account.
7. Prepare signed Android and iOS release candidates and test on devices.
8. Production merge, production migrations, store submission, and release require explicit approval.

## Current implementation branch

This branch is intentionally based on the latest tested PR #15 commit. The first implementation unit is Workstream A: edit-memory flows and owner-only family management, followed by focused RLS/Storage tests. New feature branches should be based on this branch only when their dependencies are ready; avoid stacking all future work into one oversized PR.
