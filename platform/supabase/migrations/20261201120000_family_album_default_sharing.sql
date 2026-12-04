-- Family album model:
-- Accepted timeline members can read all existing memories by default.
-- Private is an explicit exception; guest share links remain separate.
--
-- Before this change the composer always inserted visibility='private' and
-- offered no privacy choice. Therefore existing private rows were the old
-- default, not an explicit user selection. Promote those rows to shared,
-- then make shared the database default for future inserts.
update public.memory_items
set visibility = 'shared'
where visibility = 'private';

alter table public.memory_items
  alter column visibility set default 'shared';
