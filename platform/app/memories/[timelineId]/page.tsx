'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '../../../lib/supabase-browser';
import { MEMORY_LANGUAGES, useMemoryLanguage } from '../memory-language';

type Timeline = { id: string; title: string; owner_id: string };
type Memory = { id: string; kind: string; caption: string; occurred_on: string; milestone_type: string | null; created_at: string; created_by: string; visibility: 'shared' | 'private' };
type Media = { id: string; memory_id: string; storage_path: string; mime_type: string };
type MemoryShare = { id: string; url?: string };
type FamilyMember = { id: string; user_id: string; created_at: string; accepted_at: string | null; label?: string };
type FamilyInvitation = { id: string; invited_email: string; expires_at: string; created_at: string };

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'];

export default function MemoryTimelinePage() {
  const params = useParams<{ timelineId: string }>();
  const timelineId = params.timelineId;
  const { language, setLanguage, t } = useMemoryLanguage();
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [items, setItems] = useState<Memory[]>([]);
  const [media, setMedia] = useState<Record<string, string[]>>({});
  const [caption, setCaption] = useState('');
  const [kind, setKind] = useState('story');
  const [occurredOn, setOccurredOn] = useState(new Date().toISOString().slice(0, 10));
  const [milestone, setMilestone] = useState('');
  const [visibility, setVisibility] = useState<'shared' | 'private'>('shared');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [notice, setNotice] = useState('');
  const [currentUser, setCurrentUser] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [inviting, setInviting] = useState(false);
  const [sharingMemory, setSharingMemory] = useState('');
  const [shareLinks, setShareLinks] = useState<Record<string, MemoryShare>>({});
  const [showComposer, setShowComposer] = useState(false);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<FamilyInvitation[]>([]);
  const [editingMemoryId, setEditingMemoryId] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editOccurredOn, setEditOccurredOn] = useState('');
  const [editMilestone, setEditMilestone] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotice(''); setAccessDenied(false);
    setTimeline(null); setItems([]); setMedia({}); setShareLinks({});
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.replace('/login?next=' + encodeURIComponent('/memories/' + timelineId)); return; }
    setCurrentUser(user.id);
    const { data: timelineData, error: timelineError } = await supabase.from('memory_timelines').select('id,title,owner_id').eq('id', timelineId).single();
    const { data: isMember, error: membershipError } = timelineData
      ? await supabase.rpc('is_memory_timeline_member', { p_timeline_id: timelineId })
      : { data: false, error: null };
    if (timelineError || !timelineData || membershipError || isMember !== true) {
      setTimeline(null); setItems([]); setMedia({}); setAccessDenied(true);
      setError('This timeline is unavailable, or you do not have permission to view it.');
      setLoading(false); return;
    }
    setTimeline(timelineData); setAccessDenied(false);
    if (timelineData.owner_id === user.id) {
      const [{ data: memberRows }, { data: invitationRows }] = await Promise.all([
        supabase.from('memory_members').select('id,user_id,created_at,accepted_at').eq('timeline_id', timelineId).neq('user_id', user.id).order('created_at', { ascending: true }),
        supabase.from('memory_invitations').select('id,invited_email,expires_at,created_at').eq('timeline_id', timelineId).is('accepted_at', null).is('revoked_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })
      ]);
      const acceptedInvitations = await supabase.from('memory_invitations').select('invited_email,invited_name,accepted_at').eq('timeline_id', timelineId).not('accepted_at', 'is', null);
      const invitationByJoinDate = new Map((acceptedInvitations.data ?? []).map(row => [row.accepted_at, { email: row.invited_email, name: row.invited_name }]));
      setMembers(((memberRows ?? []) as FamilyMember[]).map(member => {
        const invitation = invitationByJoinDate.get(member.accepted_at ?? '');
        return { ...member, label: invitation?.name || invitation?.email || 'Family member' };
      })));
      setPendingInvitations((invitationRows ?? []) as FamilyInvitation[]);
    } else { setMembers([]); setPendingInvitations([]); }
    const { data: memoryData, error: memoryError } = await supabase.from('memory_items').select('id,kind,caption,occurred_on,milestone_type,created_at,created_by,visibility').eq('timeline_id', timelineId).is('deleted_at', null).order('occurred_on', { ascending: false });
    if (memoryError) { setError(memoryError.message); setLoading(false); return; }
    const rows = memoryData ?? [];
    setItems(rows);
    if (timelineData.owner_id === user.id && rows.length) {
      const { data: activeShares } = await supabase.from('memory_share_links').select('id,memory_id').in('memory_id', rows.map(x => x.id)).is('revoked_at', null).gt('expires_at', new Date().toISOString());
      const existing: Record<string, MemoryShare> = {};
      for (const share of activeShares ?? []) existing[share.memory_id] = { id: share.id };
      setShareLinks(existing);
    }
    const nextMedia: Record<string, string[]> = {};
    if (rows.length) {
      const { data: mediaRows } = await supabase.from('memory_media').select('id,memory_id,storage_path,mime_type').in('memory_id', rows.map(x => x.id));
      for (const m of (mediaRows ?? []) as Media[]) {
        const { data } = await supabase.storage.from('memory-media').createSignedUrl(m.storage_path, 300);
        if (data?.signedUrl) (nextMedia[m.memory_id] ||= []).push(data.signedUrl);
      }
    }
    setMedia(nextMedia); setLoading(false);
  }, [timelineId]);

  useEffect(() => { void load(); }, [load]);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    setError('');
    const isPhoto = kind === 'photo';
    const maxCount = isPhoto ? 10 : 1;
    const maxTotalBytes = 200 * 1024 * 1024;
    if (selected.length > maxCount) {
      setFiles([]); event.target.value = '';
      setError(isPhoto ? 'Choose up to 10 photos for one memory.' : 'Choose one video for a memory.');
      return;
    }
    if (selected.some(file => !ACCEPTED.includes(file.type) || file.size <= 0 || file.size > MAX_FILE_BYTES)) {
      setFiles([]); event.target.value = '';
      setError('Each file must be a JPG, PNG, WebP, MP4 or MOV file no larger than 50 MB.');
      return;
    }
    if (selected.reduce((total, file) => total + file.size, 0) > maxTotalBytes) {
      setFiles([]); event.target.value = '';
      setError('The combined upload size for one memory cannot exceed 200 MB.');
      return;
    }
    if (isPhoto && selected.some(file => !file.type.startsWith('image/'))) {
      setFiles([]); event.target.value = '';
      setError('Choose image files only for a photo memory.');
      return;
    }
    if (kind === 'video' && selected.some(file => !file.type.startsWith('video/'))) {
      setFiles([]); event.target.value = '';
      setError('Choose a video file for a video memory.');
      return;
    }
    setFiles(selected);
  }

  async function addMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!timeline || saving) return;
    if ((kind === 'photo' || kind === 'video') && files.length === 0) { setError('Choose a photo or video for this memory.'); return; }
    if (kind === 'video' && (files.length !== 1 || files.some(file => !file.type.startsWith('video/') || !ACCEPTED.includes(file.type) || file.size <= 0 || file.size > MAX_FILE_BYTES))) { setError('Choose exactly one valid MP4 or MOV video no larger than 50 MB.'); return; }
    if (kind === 'photo' && (files.length > 10 || files.some(file => !file.type.startsWith('image/') || !ACCEPTED.includes(file.type) || file.size <= 0 || file.size > MAX_FILE_BYTES) || files.reduce((total, file) => total + file.size, 0) > 200 * 1024 * 1024)) { setError('Choose up to 10 valid JPG, PNG or WebP photos, 50 MB each and 200 MB total.'); return; }
    setSaving(true); setError(''); setNotice('');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSaving(false); window.location.replace('/login?next=' + encodeURIComponent('/memories/' + timelineId)); return; }
    const { data: memory, error: insertError } = await supabase.from('memory_items').insert({
      timeline_id: timeline.id, created_by: user.id, kind, caption: caption.trim(),
      occurred_on: occurredOn, milestone_type: kind === 'milestone' ? (milestone.trim() || null) : null, visibility
    }).select('id').single();
    if (insertError || !memory) { setError(insertError?.message ?? 'Could not save this memory.'); setSaving(false); return; }
    const uploadedPaths: string[] = [];
    for (const file of files) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'upload';
      const path = timeline.id + '/' + memory.id + '/' + crypto.randomUUID() + '-' + safeName;
      const { error: uploadError } = await supabase.storage.from('memory-media').upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        const { error: storageCleanupError } = uploadedPaths.length
          ? await supabase.storage.from('memory-media').remove(uploadedPaths)
          : { error: null };
        const { error: memoryCleanupError } = await supabase.from('memory_items').delete().eq('id', memory.id);
        const cleanupFailed = Boolean(storageCleanupError || memoryCleanupError);
        setError('The media upload stopped at ' + file.name + '. ' + (cleanupFailed
          ? 'Automatic cleanup was incomplete; please contact support before retrying. '
          : 'Earlier files and the draft memory were cleaned up. Please retry. ') + uploadError.message);
        setSaving(false); return;
      }
      uploadedPaths.push(path);
      const { error: mediaError } = await supabase.from('memory_media').insert({ memory_id: memory.id, storage_path: path, mime_type: file.type, byte_size: file.size });
      if (mediaError) {
        const { error: storageCleanupError } = await supabase.storage.from('memory-media').remove(uploadedPaths);
        const { error: memoryCleanupError } = await supabase.from('memory_items').delete().eq('id', memory.id);
        setError(storageCleanupError || memoryCleanupError
          ? 'The media metadata could not be saved and automatic cleanup was incomplete. Please contact support before retrying.'
          : 'The media metadata could not be saved. Uploaded files and the draft memory were cleaned up; please retry.');
        setSaving(false); return;
      }
    }
    setCaption(''); setKind('story'); setMilestone(''); setVisibility('shared'); setFiles([]); setShowComposer(false);
    const input = document.getElementById('memory-file') as HTMLInputElement | null;
    if (input) input.value = '';
    setNotice(visibility === 'shared' ? 'Memory saved and shared with accepted family members.' : 'Memory saved privately.'); setSaving(false); await load();
  }

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!timeline || timeline.owner_id !== currentUser || inviting) return;
    setInviting(true); setError(''); setNotice(''); setInviteLink('');
    const { data, error: inviteError } = await supabase.functions.invoke('create-memory-invitation', {
      body: { timelineId: timeline.id, email: inviteEmail.trim().toLowerCase(), name: inviteName.trim() },
    });
    if (inviteError || !data?.token) {
      setError(data?.error || inviteError?.message || 'Could not create the invitation. Please retry.');
      setInviting(false); return;
    }
    const link = window.location.origin + '/memories/invite?token=' + encodeURIComponent(data.token);
    setInviteLink(link);
    setNotice('Invitation link created. It expires ' + new Date(data.expiresAt).toLocaleString() + ' and only the invited email can accept it.');
    setInviteEmail('');
    setInviteName('');
    setInviting(false);
  }

  async function copyInvitationLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setError('');
      setNotice('Invitation link copied. Share it privately with the invited person only.');
    } catch {
      setError('Automatic copy was blocked. Select the invitation link and copy it manually.');
    }
  }

  async function createMemoryShare(memory: Memory) {
    if (timeline?.owner_id !== currentUser || sharingMemory) return;
    setSharingMemory(memory.id); setError(''); setNotice('');
    const { data, error: shareError } = await supabase.functions.invoke('create-memory-share', { body: { memoryId: memory.id } });
    if (shareError || !data?.token || !data?.shareId) {
      setError(data?.error || shareError?.message || 'Could not create a private guest link.');
      setSharingMemory(''); return;
    }
    const url = window.location.origin + '/memories/share?token=' + encodeURIComponent(data.token);
    setShareLinks(previous => ({ ...previous, [memory.id]: { id: data.shareId, url } }));
    setNotice('A private link for this one memory is ready. It expires in 30 days.');
    setSharingMemory('');
  }

  async function copyMemoryShare(memoryId: string) {
    const link = shareLinks[memoryId];
    if (!link?.url) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setNotice('Private memory link copied. Share it only with the intended guest.');
    } catch {
      setError('Copy was blocked. Select the link and copy it manually.');
    }
  }

  async function revokeMemoryShare(memoryId: string) {
    const link = shareLinks[memoryId];
    if (!link) return;
    if (!window.confirm('Revoke this guest link? The guest will no longer be able to open this memory.')) return;
    const { data, error: revokeError } = await supabase.functions.invoke('revoke-memory-share', { body: { shareId: link.id } });
    if (revokeError || !data?.success) {
      setError(data?.error || revokeError?.message || 'Could not revoke this link.');
      return;
    }
    setShareLinks(previous => { const next = { ...previous }; delete next[memoryId]; return next; });
    setNotice('Guest access to this memory has been revoked.');
  }

  async function changeMemoryVisibility(memory: Memory) {
    if (timeline?.owner_id !== currentUser || saving) return;
    const nextVisibility = memory.visibility === 'shared' ? 'private' : 'shared';
    if (!window.confirm(nextVisibility === 'shared'
      ? 'Share this memory with all accepted family members?'
      : 'Make this memory private? Accepted family members will no longer see it.')) return;
    setSaving(true); setError(''); setNotice('');
    const { error: updateError } = await supabase.from('memory_items')
      .update({ visibility: nextVisibility })
      .eq('id', memory.id)
      .eq('timeline_id', timeline.id);
    if (updateError) {
      setError('Could not update memory sharing. ' + updateError.message);
      setSaving(false); return;
    }
    setNotice(nextVisibility === 'shared' ? 'Memory shared with accepted family members.' : 'Memory is now private.');
    setSaving(false);
    await load();
  }


  function beginEditMemory(memory: Memory) {
    setEditingMemoryId(memory.id); setEditCaption(memory.caption); setEditOccurredOn(memory.occurred_on); setEditMilestone(memory.milestone_type ?? ''); setError(''); setNotice('');
  }

  async function saveMemoryEdits(memory: Memory) {
    if (!timeline || editSaving || (timeline.owner_id !== currentUser && !(memory.created_by === currentUser && memory.visibility === 'private'))) return;
    setEditSaving(true); setError(''); setNotice('');
    const { error: updateError } = await supabase.from('memory_items').update({ caption: editCaption.trim(), occurred_on: editOccurredOn, milestone_type: memory.kind === 'milestone' ? (editMilestone.trim() || null) : memory.milestone_type }).eq('id', memory.id).eq('timeline_id', timeline.id);
    if (updateError) { setError('Could not update this memory. ' + updateError.message); setEditSaving(false); return; }
    setEditingMemoryId(''); setEditSaving(false); setNotice('Memory updated.'); await load();
  }

  async function removeFamilyMember(member: FamilyMember) {
    if (timeline?.owner_id !== currentUser || !window.confirm('Remove this family member? New timeline and Storage access will be blocked. Previously issued signed media links may remain valid until they expire.')) return;
    const { error: removeError } = await supabase.from('memory_members').delete().eq('id', member.id).eq('timeline_id', timeline.id);
    if (removeError) { setError('Could not remove this member. ' + removeError.message); return; }
    setNotice('Family member removed. New timeline and Storage requests are blocked; previously issued signed media links expire automatically.'); await load();
  }

  async function revokeInvitation(invitation: FamilyInvitation) {
    if (timeline?.owner_id !== currentUser || !window.confirm('Revoke this pending invitation? Its link will stop working.')) return;
    const { error: revokeError } = await supabase.from('memory_invitations').update({ revoked_at: new Date().toISOString() }).eq('id', invitation.id).eq('timeline_id', timeline.id);
    if (revokeError) { setError('Could not revoke this invitation. ' + revokeError.message); return; }
    setNotice('Invitation revoked.'); await load();
  }

  async function deleteMemory(memory: Memory) {
    if (timeline?.owner_id !== currentUser && memory.created_by !== currentUser) return;
    if (!window.confirm('Delete this memory? This cannot be undone.')) return;
    setError(''); setNotice('');
    const { data: mediaRows, error: mediaQueryError } = await supabase.from('memory_media').select('storage_path').eq('memory_id', memory.id);
    if (mediaQueryError || !mediaRows) { setError('Could not verify this memory’s media files. Nothing was deleted. Please try again.'); return; }
    if (mediaRows.length) {
      const { error: removeError } = await supabase.storage.from('memory-media').remove(mediaRows.map(row => row.storage_path));
      if (removeError) { setError('Could not remove the media file. Nothing was deleted. ' + removeError.message); return; }
    }
    const { error: deleteError } = await supabase.from('memory_items').delete().eq('id', memory.id);
    if (deleteError) { setError('Could not delete this memory. ' + deleteError.message); return; }
    setNotice('Memory deleted.'); await load();
  }

  const groupedItems = items.reduce<Record<string, Memory[]>>((groups, item) => {
    const date = new Date(item.occurred_on + 'T12:00:00');
    const label = date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    (groups[label] ||= []).push(item);
    return groups;
  }, {});
  const milestoneItems = items.filter(item => item.kind === 'milestone').sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
  const milestoneYears = milestoneItems.reduce<Record<string, Memory[]>>((groups, item) => {
    const year = new Date(item.occurred_on + 'T12:00:00').getFullYear().toString();
    (groups[year] ||= []).push(item);
    return groups;
  }, {});
  const photoCount = items.filter(item => item.kind === 'photo' || item.kind === 'video').length;
  const milestoneCount = items.filter(item => item.kind === 'milestone').length;

  const languagePicker = <label className="flex items-center gap-2 rounded-full border border-[#e7e0d6] bg-white/75 px-3 py-2 text-xs font-semibold text-[#777b70]"><span>{t('language')}</span><select aria-label={t('language')} value={language} onChange={e => setLanguage(e.target.value as (typeof MEMORY_LANGUAGES)[number]['code'])} className="max-w-[7rem] bg-transparent text-xs font-semibold text-[#343b32]">{MEMORY_LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName}</option>)}</select></label>;

  if (accessDenied) {
    return <main className="min-h-screen bg-[#f8f5ef] px-4 py-8 text-[#343b32]"><div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between"><Link href="/memories" className="text-sm font-semibold text-[#777b70]">← {t('allTimelines')}</Link>{languagePicker}</div>
      <section className="mt-8 rounded-[2rem] border border-[#e8e1d7] bg-[#fffdf9] p-8 sm:p-12"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a17d6e]">GOODNEWS BABY · PRIVATE FAMILY JOURNAL</p><h1 className="mt-4 font-serif text-4xl">{t('memories')}</h1><div role="alert" className="mt-7 rounded-2xl border border-[#e8c5bd] bg-[#fff4ef] p-5 text-sm leading-6 text-[#8b4037]">{error || 'This timeline is unavailable, or you do not have permission to view it.'}</div><Link href="/memories" className="mt-6 inline-flex rounded-full bg-[#424c3e] px-5 py-3 text-sm font-semibold text-white">{t('allTimelines')}</Link></section>
    </div></main>;
  }

  return <main className="min-h-screen overflow-hidden bg-[#f8f5ef] text-[#343b32]">
    <div className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[34rem] bg-[radial-gradient(ellipse_at_15%_0%,rgba(224,190,177,.38),transparent_48%),radial-gradient(ellipse_at_90%_10%,rgba(207,220,202,.58),transparent_42%)]"/>
    <div className="relative mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pt-8">
      <nav className="flex items-center justify-between gap-3"><Link href="/memories" className="text-sm font-semibold text-[#777b70] hover:text-[#343b32]">← {t('allTimelines')}</Link>{languagePicker}</nav>

      <header className="relative mt-7 overflow-hidden rounded-[2rem] border border-white/70 bg-[#e9ded2] shadow-[0_24px_70px_rgba(72,67,54,.08)] sm:rounded-[2.5rem]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_83%_25%,rgba(255,255,255,.72),transparent_27%),linear-gradient(115deg,#f4e9df,#e9d9ce_58%,#d6dfd0)]"/>
        <div className="absolute -right-12 -top-20 h-72 w-72 rounded-full border border-white/50 sm:right-16 sm:top-[-9rem] sm:h-[32rem] sm:w-[32rem]"/>
        <div className="relative max-w-3xl px-6 py-9 sm:px-11 sm:py-12">
          <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/70 bg-white/50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-[#80685a]">A private family journal</span><span className="text-xs text-[#777b70]">Only your invited family can see this</span></div>
          <h1 className="mt-5 max-w-2xl font-serif text-4xl leading-[1.04] tracking-[-.04em] text-[#343b32] sm:text-6xl">{timeline?.title ?? 'Your family story'}</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-[#62685c] sm:text-base">{t('privateIntro')}</p>
          <div className="mt-7 flex flex-wrap gap-3"><button type="button" onClick={() => setShowComposer(true)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#424c3e] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#424c3e]/15 hover:bg-[#303a2e]"><span className="text-lg">＋</span>{t('addMemory')}</button><a href="#journal" className="inline-flex min-h-12 items-center rounded-full border border-white/80 bg-white/50 px-5 py-3 text-sm font-semibold text-[#62685c] hover:bg-white/80">Explore journal ↓</a></div>
        </div>
        <div className="absolute bottom-5 right-8 hidden font-serif text-5xl italic text-[#8a7868]/60 lg:block">every little moment</div>
      </header>

      {error && <div role="alert" className="mt-5 rounded-2xl border border-[#e8c5bd] bg-[#fff4ef] p-4 text-sm leading-6 text-[#8b4037]">{error}</div>}
      {notice && <div role="status" className="mt-5 rounded-2xl border border-[#d4dfd0] bg-[#f0f5ed] p-4 text-sm leading-6 text-[#465842]">{notice}</div>}

      <section className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#e8e1d7] bg-[#fffdf9] p-4 sm:rounded-3xl sm:p-5"><p className="font-serif text-3xl text-[#343b32]">{loading ? '—' : items.length}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[.13em] text-[#8a8d82] sm:text-xs">Memories</p></div>
        <div className="rounded-2xl border border-[#e8e1d7] bg-[#fffdf9] p-4 sm:rounded-3xl sm:p-5"><p className="font-serif text-3xl text-[#343b32]">{loading ? '—' : photoCount}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[.13em] text-[#8a8d82] sm:text-xs">Photos & videos</p></div>
        <div className="rounded-2xl border border-[#e8e1d7] bg-[#fffdf9] p-4 sm:rounded-3xl sm:p-5"><p className="font-serif text-3xl text-[#343b32]">{loading ? '—' : milestoneCount}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[.13em] text-[#8a8d82] sm:text-xs">Milestones</p></div>
      </section>

      {timeline?.owner_id === currentUser && <details className="group mt-5 overflow-hidden rounded-[1.7rem] border border-[#e8e1d7] bg-[#fffdf9]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 sm:p-6"><span className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#eaf0e6] text-xl">♡</span><span><span className="block font-serif text-xl text-[#343b32]">{t('inviteFamily')}</span><span className="mt-1 block text-xs text-[#8a8d82]">Bring grandparents and the people you love into this journal</span></span></span><span className="text-xl text-[#8a8d82] transition group-open:rotate-180">⌄</span></summary>
        <div className="border-t border-[#eee8df] px-5 pb-5 pt-4 sm:px-6 sm:pb-6"><p className="max-w-2xl text-sm leading-6 text-[#777b70]">{t('inviteDescription')}</p>
          <form onSubmit={createInvitation} className="mt-4 flex flex-col gap-3 sm:flex-row"><label htmlFor="memory-invite-name" className="sr-only">Family member display name (optional)</label><input id="memory-invite-name" type="text" autoComplete="name" maxLength={100} value={inviteName} onChange={e => setInviteName(e.target.value)} placeholder="Name (optional)" className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base text-[#343b32]"/><label htmlFor="memory-invite-email" className="sr-only">Family member email address</label><input id="memory-invite-email" type="email" autoComplete="email" required maxLength={320} value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="family.member@example.com" className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base text-[#343b32]"/><button disabled={inviting || loading} className="min-h-12 rounded-xl bg-[#424c3e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#303a2e] disabled:opacity-50">{inviting ? t('creatingInvite') : t('createInvite')}</button></form>
          {inviteLink && <div className="mt-4 rounded-2xl bg-[#f2f4ed] p-4"><label htmlFor="memory-invite-link" className="block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">{t('inviteLinkLabel')}</label><input id="memory-invite-link" readOnly value={inviteLink} onFocus={e => e.currentTarget.select()} className="mt-2 w-full rounded-lg border border-[#dfe5d9] bg-white px-3 py-3 text-xs"/><button type="button" onClick={() => void copyInvitationLink()} className="mt-3 rounded-full bg-[#424c3e] px-4 py-2.5 text-xs font-semibold text-white">{t('copyInvite')}</button></div>}
        </div>
      </details>}
      {timeline?.owner_id === currentUser && <details className="group mt-4 overflow-hidden rounded-[1.7rem] border border-[#e8e1d7] bg-[#fffdf9]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 sm:p-6"><span><span className="block font-serif text-xl text-[#343b32]">Manage family access</span><span className="mt-1 block text-xs text-[#8a8d82]">Accepted members and outstanding invitations</span></span><span className="text-xl text-[#8a8d82]">⌄</span></summary>
        <div className="border-t border-[#eee8df] p-5 sm:p-6"><h3 className="text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">Accepted members ({members.length})</h3>
          {members.length === 0 ? <p className="mt-3 text-sm text-[#8a8d82]">No additional family members yet.</p> : <ul className="mt-3 divide-y divide-[#eee8df]">{members.map(member => <li key={member.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="block truncate text-sm font-semibold text-[#343b32]">{member.label}</span><span className="text-xs text-[#8a8d82]">Joined {new Date(member.accepted_at ?? member.created_at).toLocaleDateString()}</span></span><button type="button" onClick={() => void removeFamilyMember(member)} className="shrink-0 text-xs font-semibold text-[#a45f55] underline">Remove access</button></li>)}</ul>}
          <h3 className="mt-6 text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">Pending invitations ({pendingInvitations.length})</h3>
          {pendingInvitations.length === 0 ? <p className="mt-3 text-sm text-[#8a8d82]">No pending invitations.</p> : <ul className="mt-3 divide-y divide-[#eee8df]">{pendingInvitations.map(invitation => <li key={invitation.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="block truncate text-sm font-semibold text-[#343b32]">{invitation.invited_email}</span><span className="text-xs text-[#8a8d82]">Expires {new Date(invitation.expires_at).toLocaleDateString()}</span></span><button type="button" onClick={() => void revokeInvitation(invitation)} className="shrink-0 text-xs font-semibold text-[#a45f55] underline">Revoke invite</button></li>)}</ul>}
        </div>
      </details>}

      <section id="milestone-journey" className="mt-10 scroll-mt-6 sm:mt-14">
        <div className="mb-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a17d6e]">Growing up, one little step at a time</p><h2 className="mt-2 font-serif text-3xl text-[#343b32] sm:text-4xl">Baby milestone journey</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-[#777b70]">A chronological view of milestone memories you have saved. Add a milestone from the memory composer to keep it on this journey.</p></div>
        {loading ? <div className="h-24 animate-pulse rounded-2xl bg-white/70"/> : milestoneItems.length === 0 ? <div className="rounded-2xl border border-[#e8e1d7] bg-[#fffdf9] p-6"><p className="text-sm text-[#777b70]">No milestones yet. Save a memory as a milestone to begin your baby's journey.</p><button type="button" onClick={() => { setKind('milestone'); setShowComposer(true); }} className="mt-4 rounded-full bg-[#424c3e] px-5 py-3 text-sm font-semibold text-white">Add first milestone</button></div> : <div className="space-y-8">{Object.entries(milestoneYears).map(([year, yearItems]) => <div key={year}><h3 className="mb-4 font-serif text-2xl text-[#69705f]">{year}</h3><ol className="relative ml-3 border-l-2 border-[#dbe3d4] pl-6">{yearItems.map(item => <li key={item.id} className="relative mb-6 last:mb-0"><span className="absolute -left-[2.02rem] top-1 h-3 w-3 rounded-full border-2 border-[#fffdf9] bg-[#84977b] ring-2 ring-[#dbe3d4]"/><article className="rounded-2xl border border-[#e8e1d7] bg-[#fffdf9] p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-serif text-xl text-[#343b32]">{item.milestone_type || 'Baby milestone'}</h4><time className="text-xs text-[#92948a]">{new Date(item.occurred_on + 'T12:00:00').toLocaleDateString(undefined, {day:'numeric',month:'short',year:'numeric'})}</time></div>{item.caption && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-[#555d50]">{item.caption}</p>}<button type="button" onClick={() => { const target = document.getElementById('journal'); target?.scrollIntoView({behavior:'smooth'}); }} className="mt-3 text-xs font-semibold text-[#52634b] underline">View in family journal</button></article></li>)}</ol></div>)}</div>}
      </section>

      <section id="journal" className="mt-10 scroll-mt-6 sm:mt-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a17d6e]">The story so far</p><h2 className="mt-2 font-serif text-3xl text-[#343b32] sm:text-4xl">{t('timeline')}</h2></div><span className="rounded-full border border-[#e5ded3] bg-white/70 px-4 py-2 text-xs font-semibold text-[#777b70]">{loading ? 'Loading…' : items.length + (items.length === 1 ? ' moment' : ' moments')}</span></div>

        {loading ? <div className="space-y-5"><div className="h-64 animate-pulse rounded-[1.8rem] bg-white/70"/><div className="h-64 animate-pulse rounded-[1.8rem] bg-white/70"/></div>
        : items.length === 0 ? <div className="overflow-hidden rounded-[2rem] border border-[#e8e1d7] bg-[#fffdf9]"><div className="grid md:grid-cols-[1fr_.85fr]"><div className="px-7 py-9 sm:px-10 sm:py-12"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a17d6e]">Every family has a first page</p><h3 className="mt-4 font-serif text-3xl leading-tight text-[#343b32] sm:text-4xl">{t('firstMemory')}</h3><p className="mt-4 max-w-md text-sm leading-7 text-[#777b70]">{t('firstMemoryDescription')}</p><button type="button" onClick={() => setShowComposer(true)} className="mt-7 rounded-full bg-[#424c3e] px-6 py-3 text-sm font-semibold text-white">{t('addMemory')} ↗</button></div><div className="relative min-h-56 bg-[linear-gradient(145deg,#e8d8cc,#f2e8dc_52%,#d6dfd0)]"><div className="absolute left-[20%] top-[13%] h-44 w-36 rotate-[-8deg] rounded-lg border-[8px] border-white/90 bg-[linear-gradient(145deg,#c7b19f,#f3e7d8_50%,#aab69f)] shadow-xl"/><div className="absolute left-[47%] top-[24%] h-44 w-36 rotate-[8deg] rounded-lg border-[8px] border-white/90 bg-[linear-gradient(145deg,#e7c7b6,#d4d9c8_60%,#a18b7c)] shadow-xl"/></div></div></div>
        : <div className="space-y-10">{Object.entries(groupedItems).map(([month, monthItems]) => <div key={month}><div className="mb-4 flex items-center gap-4"><h3 className="font-serif text-2xl text-[#69705f]">{month}</h3><div className="h-px flex-1 bg-[#e4ddd2]"/><span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#9a9b91]">{monthItems.length} {monthItems.length === 1 ? 'moment' : 'moments'}</span></div><div className="grid gap-5 md:grid-cols-2">{monthItems.map(item => <article key={item.id} className="group overflow-hidden rounded-[1.7rem] border border-[#e8e1d7] bg-[#fffdf9] shadow-[0_12px_35px_rgba(60,60,45,.045)] transition hover:shadow-[0_18px_42px_rgba(60,60,45,.09)]">
          {media[item.id]?.length ? (item.kind === 'video' ? <div className="relative bg-[#e9e4dc]"><video controls preload="metadata" src={media[item.id][0]} className="max-h-[34rem] w-full object-contain"/><span className="absolute left-4 top-4 rounded-full bg-white/85 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-[#62685c]">Video memory</span></div> : <div className="relative overflow-hidden bg-[#eee9e1]"><div className="flex snap-x snap-mandatory overflow-x-auto" aria-label={'Photo gallery, ' + media[item.id].length + ' photos'}>{media[item.id].map((url, index) => <img key={url} src={url} alt={'Family memory photo ' + (index + 1) + ' of ' + media[item.id].length} className="max-h-[34rem] min-w-full snap-center object-contain" loading={index === 0 ? 'eager' : 'lazy'}/>)}</div><p className="px-4 py-2 text-center text-xs text-[#62685c]">Swipe to view {media[item.id].length} photos</p></div>) : <div className={`flex min-h-36 items-center justify-center ${item.kind === 'milestone' ? 'bg-[#e9eee4]' : 'bg-[#f1e8df]'}`}><span className="font-serif text-5xl text-[#9a8879]">{item.kind === 'milestone' ? '✧' : '“ ”'}</span></div>}
          <div className="p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><span className="rounded-full bg-[#f0eee7] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-[#69705f]">{item.kind === 'milestone' ? item.milestone_type || t('milestone') : item.kind}</span><span className="rounded-full bg-[#edf1e9] px-3 py-1.5 text-[10px] font-semibold text-[#52634b]">{item.visibility === 'private' ? 'Private' : 'Shared with family'}</span><time className="text-xs text-[#92948a]">{new Date(item.occurred_on + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</time></div>
            {item.kind === 'milestone' && item.milestone_type && <h4 className="mt-4 font-serif text-2xl text-[#343b32]">{item.milestone_type}</h4>}
            {item.caption && <p className="mt-4 whitespace-pre-wrap break-words font-serif text-base leading-7 text-[#555d50]">{item.caption}</p>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#eee8df] pt-4"><span className="text-[11px] text-[#9a9b91]">A moment worth keeping</span><div className="flex flex-wrap items-center gap-4">{(timeline?.owner_id === currentUser || (item.created_by === currentUser && item.visibility === 'private')) && <button type="button" onClick={() => beginEditMemory(item)} className="text-xs font-semibold text-[#52634b] underline">Edit</button>}{timeline?.owner_id === currentUser && <button type="button" disabled={saving} onClick={() => void changeMemoryVisibility(item)} className="text-xs font-semibold text-[#52634b] underline disabled:opacity-50">{item.visibility === 'shared' ? 'Make private' : 'Share with family'}</button>}{(timeline?.owner_id === currentUser || item.created_by === currentUser) && <button type="button" onClick={() => void deleteMemory(item)} className="text-xs font-semibold text-[#a45f55] hover:text-[#813e36]">{t('deleteMemory')}</button>}</div></div>

            {editingMemoryId === item.id && <div className="mt-4 rounded-xl border border-[#e5e8df] bg-[#f7f8f3] p-4"><label className="block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]" htmlFor={'edit-caption-' + item.id}>Caption or story</label><textarea id={'edit-caption-' + item.id} value={editCaption} onChange={e => setEditCaption(e.target.value)} maxLength={5000} rows={3} className="mt-2 w-full rounded-lg border border-[#e4ddd2] bg-white p-3 text-sm"/><label className="mt-3 block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]" htmlFor={'edit-date-' + item.id}>Date</label><input id={'edit-date-' + item.id} type="date" value={editOccurredOn} onChange={e => setEditOccurredOn(e.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-[#e4ddd2] bg-white px-3 text-sm"/>{item.kind === 'milestone' && <><label className="mt-3 block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]" htmlFor={'edit-milestone-' + item.id}>Milestone</label><input id={'edit-milestone-' + item.id} value={editMilestone} onChange={e => setEditMilestone(e.target.value)} maxLength={80} className="mt-2 min-h-11 w-full rounded-lg border border-[#e4ddd2] bg-white px-3 text-sm"/></>}<div className="mt-3 flex justify-end gap-3"><button type="button" onClick={() => setEditingMemoryId('')} className="text-xs font-semibold text-[#777b70]">Cancel</button><button type="button" disabled={editSaving || !editOccurredOn} onClick={() => void saveMemoryEdits(item)} className="rounded-full bg-[#424c3e] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{editSaving ? 'Saving…' : 'Save changes'}</button></div></div>}
            {timeline?.owner_id === currentUser && <details className="mt-4 rounded-xl border border-[#e5e8df] bg-[#f7f8f3] p-3"><summary className="cursor-pointer list-none text-xs font-bold text-[#626c5a]">Share this one memory <span className="float-right">＋</span></summary><p className="mt-2 text-xs leading-5 text-[#7d8476]">{t('shareNote')}</p>{shareLinks[item.id] ? <>{shareLinks[item.id].url ? <><input aria-label="Private guest link" readOnly value={shareLinks[item.id].url} onFocus={e => e.currentTarget.select()} className="mt-3 w-full rounded-lg border border-[#dfe5d9] bg-white px-3 py-2.5 text-xs"/><button type="button" onClick={() => void copyMemoryShare(item.id)} className="mt-2 mr-4 text-xs font-bold text-[#52634b] underline">{t('copyGuestLink')}</button></> : <p className="mt-2 text-xs text-[#69705f]">An active guest link exists. Its URL was shown only when it was created.</p>}<button type="button" onClick={() => void revokeMemoryShare(item.id)} className="mt-2 text-xs font-bold text-[#a45f55] underline">{t('revokeAccess')}</button></> : <button type="button" disabled={sharingMemory === item.id} onClick={() => void createMemoryShare(item)} className="mt-3 rounded-full bg-[#424c3e] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{sharingMemory === item.id ? t('creatingGuestLink') : t('createGuestLink')}</button>}</details>}
          </div>
        </article>)}</div></div>)}</div>}
      </section>
      <p className="mt-12 border-t border-[#e7e0d6] pt-6 text-center text-xs leading-6 text-[#8a8d82]">{t('privateFooter')}</p>
    </div>

    <button type="button" onClick={() => setShowComposer(true)} aria-label={t('addMemory')} className="fixed bottom-5 right-5 z-30 flex h-14 items-center gap-2 rounded-full bg-[#424c3e] px-5 text-sm font-semibold text-white shadow-[0_12px_35px_rgba(39,50,35,.28)] hover:bg-[#303a2e] sm:bottom-8 sm:right-8"><span className="text-xl">＋</span><span>{t('addMemory')}</span></button>

    {showComposer && <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#273027]/50 p-0 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowComposer(false); }}>
      <form onSubmit={addMemory} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[2rem] border border-white/70 bg-[#fffdf9] p-6 shadow-2xl sm:rounded-[2rem] sm:p-8">
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a17d6e]">Save a little moment</p><h2 className="mt-2 font-serif text-3xl text-[#343b32]">{t('addMemory')}</h2><p className="mt-2 text-sm leading-6 text-[#777b70]">{t('addMemoryDescription')}</p></div><button type="button" aria-label="Close" onClick={() => setShowComposer(false)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1eee7] text-lg text-[#62685c]">×</button></div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2"><div><label htmlFor="memory-kind" className="block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">{t('memoryType')}</label><select id="memory-kind" value={kind} onChange={e => { setKind(e.target.value); setFiles([]); setError(''); const input = document.getElementById('memory-file') as HTMLInputElement | null; if (input) input.value = ''; }} className="mt-2 min-h-12 w-full rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base text-[#343b32]"><option value="story">{t('writtenStory')}</option><option value="milestone">{t('milestone')}</option><option value="photo">{t('photo')}</option><option value="video">{t('video')}</option></select></div><div><label htmlFor="memory-date" className="block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">{t('dateHappened')}</label><input id="memory-date" type="date" value={occurredOn} onChange={e => setOccurredOn(e.target.value)} required className="mt-2 min-h-12 w-full rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base text-[#343b32]"/></div>
        {kind === 'milestone' && <div className="sm:col-span-2"><label htmlFor="memory-milestone" className="block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">{t('milestoneName')}</label><input id="memory-milestone" value={milestone} onChange={e => setMilestone(e.target.value)} maxLength={80} placeholder="First smile, first steps…" className="mt-2 min-h-12 w-full rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base text-[#343b32]"/></div>}
        {(kind === 'photo' || kind === 'video') && <div className="sm:col-span-2"><label htmlFor="memory-file" className="block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">{kind === 'photo' ? t('choosePhoto') : t('chooseVideo')}</label><input id="memory-file" type="file" multiple={kind === 'photo'} accept={kind === 'photo' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/quicktime'} onChange={onFileChange} className="mt-2 block min-h-12 w-full rounded-xl border border-[#e4ddd2] bg-white p-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#edf1e9] file:px-4 file:py-2 file:font-semibold file:text-[#52634b]"/><p className="mt-2 text-xs text-[#8a8d82]">{kind === 'photo' ? 'Choose up to 10 photos · 50 MB each · 200 MB total.' : 'Choose one MP4 or MOV video · up to 50 MB.'}</p>{files.length > 0 && <ul className="mt-3 space-y-1 text-xs text-[#62685c]">{files.map((file, index) => <li key={file.name + file.lastModified + index} className="truncate">{file.name} · {(file.size / (1024 * 1024)).toFixed(1)} MB</li>)}</ul>}</div>}
        <div className="sm:col-span-2 rounded-2xl border border-[#e5e8df] bg-[#f7f8f3] p-4"><p className="text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">Who can see this memory?</p><div className="mt-3 flex flex-col gap-3 sm:flex-row"><label className="flex flex-1 cursor-pointer items-start gap-3 rounded-xl bg-white p-3"><input type="radio" name="memory-visibility" value="shared" checked={visibility === 'shared'} onChange={() => setVisibility('shared')} className="mt-1"/><span><span className="block text-sm font-semibold text-[#343b32]">Share with family</span><span className="mt-1 block text-xs leading-5 text-[#777b70]">All accepted timeline members can see this memory.</span></span></label><label className="flex flex-1 cursor-pointer items-start gap-3 rounded-xl bg-white p-3"><input type="radio" name="memory-visibility" value="private" checked={visibility === 'private'} onChange={() => setVisibility('private')} className="mt-1"/><span><span className="block text-sm font-semibold text-[#343b32]">Keep private</span><span className="mt-1 block text-xs leading-5 text-[#777b70]">Only you and the timeline owner can see it.</span></span></label></div></div><div className="sm:col-span-2"><label htmlFor="memory-caption" className="block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">{t('captionStory')}</label><textarea id="memory-caption" value={caption} onChange={e => setCaption(e.target.value)} maxLength={5000} rows={4} placeholder={t('captionPlaceholder')} className="mt-2 w-full resize-y rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base leading-6 text-[#343b32]"/></div></div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowComposer(false)} className="min-h-12 rounded-full border border-[#e4ddd2] px-6 py-3 text-sm font-semibold text-[#62685c]">Cancel</button><button disabled={saving || loading || !timeline} className="min-h-12 rounded-full bg-[#424c3e] px-7 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? t('saving') : visibility === 'shared' ? 'Save to family journal' : 'Save privately'}</button></div>
      </form>
    </div>}
  </main>;
}
