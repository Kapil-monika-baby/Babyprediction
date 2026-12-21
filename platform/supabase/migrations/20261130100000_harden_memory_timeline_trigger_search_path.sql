-- Harden the family-timeline ownership trigger against search_path substitution.
-- All application objects referenced by this trigger are schema-qualified.
alter function public.enforce_memory_timeline_baby_owner() set search_path = '';
