-- Reapply private/shared memory visibility with a migration version newer than
-- 20261207120000. PR #24 and #25 both edited that same timestamped file;
-- this follow-up ensures the corrected predicate also runs if the earlier
-- version was already recorded by a staging environment.
--
-- Owners can see all non-deleted memories. Accepted contributors can see shared
-- memories and their own private memories. The direct membership EXISTS check
-- avoids invoking the timeline membership helper from these SELECT policies.

drop policy if exists "memory items read members" on public.memory_items;
create policy "memory items read members"
on public.memory_items
for select
to authenticated
using (
  deleted_at is null
  and exists (
    select 1
    from public.memory_timelines mt
    where mt.id = memory_items.timeline_id
      and (
        mt.owner_id = (select auth.uid())
        or (
          exists (
            select 1
            from public.memory_members mm
            where mm.timeline_id = mt.id
              and mm.user_id = (select auth.uid())
              and mm.accepted_at is not null
          )
          and (
            memory_items.visibility = 'shared'
            or memory_items.created_by = (select auth.uid())
          )
        )
      )
  )
);

drop policy if exists "memory storage read members" on storage.objects;
create policy "memory storage read members"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'memory-media'
  and exists (
    select 1
    from public.memory_items mi
    join public.memory_timelines mt on mt.id = mi.timeline_id
    where mt.id::text = (storage.foldername(name))[1]
      and mi.id::text = (storage.foldername(name))[2]
      and mi.deleted_at is null
      and (
        mt.owner_id = (select auth.uid())
        or (
          exists (
            select 1
            from public.memory_members mm
            where mm.timeline_id = mt.id
              and mm.user_id = (select auth.uid())
              and mm.accepted_at is not null
          )
          and (
            mi.visibility = 'shared'
            or mi.created_by = (select auth.uid())
          )
        )
      )
  )
);
