# GoodNews Baby — Milestone Journey

## Scope
This preview-only branch adds a dedicated chronological milestone section to Family Memories using the existing `memory_items` model. It does not introduce new tables, migrations, DOB collection, calculated age, or milestone template data.

## Behavior
- Reads only milestone memories already returned by the timeline's existing authenticated/RLS-guarded query.
- Orders saved milestones by date and groups them by calendar year.
- Displays each milestone label, date, and optional caption.
- Provides an empty state and a shortcut to the existing milestone composer.
- Keeps the same visibility and access model as the timeline; it does not query private data separately or broaden member access.
- Edits remain in the existing memory edit flow, avoiding duplicate records or reorder-only writes.

## Validation required
- Build/TypeScript CI and preview deployment.
- Owner sees permitted milestones; accepted member sees shared milestones and their own private items only; unrelated account remains denied.
- Empty, one-item, mixed-year, private/shared, edited date and deleted milestone cases.
- Manual preview review on mobile and desktop.

## Safety
Draft branch based on the latest gallery preview branch. No PR merged, no production changes, no database migration or deployment to production.
