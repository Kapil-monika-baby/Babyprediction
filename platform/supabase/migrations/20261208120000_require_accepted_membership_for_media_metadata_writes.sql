-- Require accepted timeline membership for contributor writes to media metadata.
-- Storage object policies already gate uploads/deletes, but the companion
-- memory_media rows must enforce the same membership rule to prevent orphaned
-- or unauthorized metadata changes. Owners retain timeline-wide access.

drop policy if exists "memory media insert members" on public.memory_media;
create policy "memory media insert members"
on public.memory_media
for insert
to authenticated
with check (
  exists (
    select 1
    from public.memory_items mi
    join public.memory_timelines mt on mt.id = mi.timeline_id
    where mi.id = memory_media.memory_id
      and mi.created_by = (select auth.uid())
      and mi.deleted_at is null
      and (
        mt.owner_id = (select auth.uid())
        or exists (
          select 1
          from public.memory_members mm
          where mm.timeline_id = mt.id
            and mm.user_id = (select auth.uid())
            and mm.accepted_at is not null
        )
      )
  )
);

drop policy if exists "memory media delete owner or author" on public.memory_media;
create policy "memory media delete owner or author"
on public.memory_media
for delete
to authenticated
using (
  exists (
    select 1
    from public.memory_items mi
    join public.memory_timelines mt on mt.id = mi.timeline_id
    where mi.id = memory_media.memory_id
      and (
        mt.owner_id = (select auth.uid())
        or (
          mi.created_by = (select auth.uid())
          and exists (
            select 1
            from public.memory_members mm
            where mm.timeline_id = mt.id
              and mm.user_id = (select auth.uid())
              and mm.accepted_at is not null
          )
        )
      )
  )
);
