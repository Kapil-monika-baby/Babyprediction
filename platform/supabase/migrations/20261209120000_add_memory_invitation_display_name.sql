alter table public.memory_invitations
  add column if not exists invited_name text;

comment on column public.memory_invitations.invited_name is
  'Optional display name entered by the timeline owner for the invited family member; not used for authentication or access control.';
