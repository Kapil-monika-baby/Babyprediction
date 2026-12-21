-- Family album model:
-- Accepted timeline members can read shared memories by default.
-- Existing private memories retain their explicitly stored visibility;
-- never bulk-change privacy choices during a release migration.
-- Guest share links remain separate from family timeline visibility.

alter table public.memory_items
  alter column visibility set default 'shared';

-- Migration intentionally does not UPDATE historical private rows.
