-- Require accepted timeline membership for contributor write/delete access.
-- Owners retain full access to non-deleted memories and their media.
-- Contributors may create/delete their own items/media only while accepted.
-- This tightens existing policies; it does not change private/shared read rules.

drop policy if exists "memory items delete owner or author" on public.memory_items;
create policy "memory items delete owner or author"
on public.memory_items
for delete
to authenticated
using (
  exists (
    select 1
    from public.memory_timelines mt
    where mt.id = memory_items.timeline_id
      and mt.owner_id = (select auth.uid())
  )
  or (
    memory_items.created_by = (select auth.uid())
    and exists (
      select 1
      from public.memory_timelines mt
      join public.memory_members mm on mm.timeline_id = mt.id
      where mt.id = memory_items.timeline_id
        and mm.user_id = (select auth.uid())
        and mm.accepted_at is not null
    )
  )
);

drop policy if exists "memory storage upload members" on storage.objects;
create policy "memory storage upload members"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'memory-media'
  and exists (
    select 1
    from public.memory_items mi
    join public.memory_timelines mt on mt.id = mi.timeline_id
    where mt.id::text = (storage.foldername(name))[1]
      and mi.id::text = (storage.foldername(name))[2]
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

drop policy if exists "memory storage delete owner or author" on storage.objects;
create policy "memory storage delete owner or author"
on storage.objects
for delete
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
