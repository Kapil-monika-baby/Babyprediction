-- Allow accepted family members to add shared memories.
-- Timeline owners retain control over visibility for every memory.
drop policy if exists "memory items insert members" on public.memory_items;
create policy "memory items insert members"
on public.memory_items
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and visibility in ('shared', 'private')
  and exists (
    select 1
    from public.memory_timelines mt
    where mt.id = memory_items.timeline_id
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

-- Owners may change visibility on any memory in their timeline.
-- Authors may edit their own memory while remaining a valid timeline member.
drop policy if exists "memory items update owner or author" on public.memory_items;
create policy "memory items update owner or author"
on public.memory_items
for update
to authenticated
using (
  exists (
    select 1
    from public.memory_timelines mt
    where mt.id = memory_items.timeline_id
      and (
        mt.owner_id = (select auth.uid())
        or (
          memory_items.created_by = (select auth.uid())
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
)
with check (
  visibility in ('shared', 'private')
  and exists (
    select 1
    from public.memory_timelines mt
    where mt.id = memory_items.timeline_id
      and (
        mt.owner_id = (select auth.uid())
        or (
          memory_items.created_by = (select auth.uid())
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
