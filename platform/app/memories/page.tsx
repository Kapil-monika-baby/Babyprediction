'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase-browser';
import { MEMORY_LANGUAGES, useMemoryLanguage } from './memory-language';

type Timeline = { id: string; title: string; created_at: string; baby_id: string | null };
type Baby = { id: string; nickname: string | null; parent_one_name: string | null; parent_two_name: string | null };

export default function MemoriesPage() {
  const router = useRouter();
  const { language, setLanguage, t } = useMemoryLanguage();
  const [timelines, setTimelines] = useState<Timeline[]>([]);
  const [babies, setBabies] = useState<Baby[]>([]);
  const [title, setTitle] = useState('Family Memories');
  const [babyId, setBabyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !user) { window.location.replace('/login?next=%2Fmemories'); return; }
      setUserEmail(user.email ?? '');
      const [timelineResult, babyResult] = await Promise.all([
        supabase.from('memory_timelines').select('id,title,created_at,baby_id').order('created_at', { ascending: false }),
        supabase.from('babies').select('id,nickname,parent_one_name,parent_two_name').eq('owner_id', user.id).order('created_at', { ascending: false })
      ]);
      if (!active) return;
      if (timelineResult.error) setError('Could not load your timelines. Please refresh; if the issue continues, contact support.');
      else setTimelines(timelineResult.data ?? []);
      if (!babyResult.error) setBabies(babyResult.data ?? []);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  async function createTimeline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError('');
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setSaving(false);
      window.location.replace('/login?next=%2Fmemories');
      return;
    }
    const { data, error: insertError } = await supabase.rpc('create_memory_timeline', {
      p_title: title.trim() || 'Family Memories',
      p_baby_id: babyId || null
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message.includes('duplicate')
        ? 'A timeline already exists for this child.'
        : insertError.message);
      return;
    }
    const timeline = Array.isArray(data) ? data[0] : data;
    if (!timeline?.id) {
      setError('Timeline creation returned no ID. Please refresh and try again.');
      return;
    }
    router.push('/memories/' + timeline.id);
  }

  return <main className="min-h-screen overflow-hidden bg-[#f8f5ef] text-[#343b32]">
    <div className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[30rem] bg-[radial-gradient(ellipse_at_12%_0%,rgba(224,190,177,.45),transparent_48%),radial-gradient(ellipse_at_90%_8%,rgba(207,220,202,.7),transparent_42%)]" />
    <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-5 sm:px-6 sm:pt-8">
      <nav className="flex items-center justify-between">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-[#777b70] transition hover:text-[#343b32]"><span aria-hidden="true">←</span> {t('parentDashboard')}</Link>
        <div className="flex items-center gap-2 rounded-full border border-white/80 bg-white/70 px-3 py-2 shadow-sm backdrop-blur">
          <span className="text-[10px] font-bold uppercase tracking-[.14em] text-[#777b70]">{t('language')}</span>
          <select aria-label={t('language')} value={language} onChange={e => setLanguage(e.target.value as (typeof MEMORY_LANGUAGES)[number]['code'])} className="max-w-[7rem] bg-transparent text-xs font-semibold text-[#343b32]">{MEMORY_LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName}</option>)}</select>
        </div>
      </nav>

      <section className="relative mt-7 overflow-hidden rounded-[2rem] border border-white/70 bg-[#e9ded2] shadow-[0_24px_70px_rgba(72,67,54,.09)] sm:rounded-[2.5rem]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_30%,rgba(255,255,255,.75),transparent_28%),linear-gradient(115deg,rgba(248,241,231,.97),rgba(230,216,204,.78)_58%,rgba(205,218,199,.72))]" />
        <div className="absolute -right-10 -top-16 h-64 w-64 rounded-full border border-white/50 sm:right-10 sm:top-[-5rem] sm:h-[28rem] sm:w-[28rem]" />
        <div className="absolute right-8 top-14 hidden h-52 w-40 rotate-[8deg] rounded-[1.4rem] border-[7px] border-white/80 bg-[linear-gradient(145deg,#c5b19f,#f5e9dc_48%,#9da98e)] shadow-2xl sm:block">
          <div className="absolute inset-3 rounded-[.9rem] border border-white/50" />
          <div className="absolute bottom-5 left-0 right-0 text-center font-serif text-3xl text-white/90">♡</div>
        </div>
        <div className="relative max-w-3xl px-6 py-9 sm:px-12 sm:py-14">
          <p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#8a6c5e]">GOODNEWS BABY · YOUR FAMILY JOURNAL</p>
          <h1 className="mt-5 max-w-2xl font-serif text-[2.65rem] leading-[1.04] tracking-[-.045em] text-[#343b32] sm:text-6xl">{t('memoriesHeadline')}</h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-[#62685c] sm:text-base">{t('memoriesIntro')}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setShowCreate(true)} className="inline-flex min-h-12 items-center gap-3 rounded-full bg-[#424c3e] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#424c3e]/15 hover:bg-[#303a2e]"><span className="text-lg">＋</span> {t('startTimeline')}</button>
            <span className="rounded-full border border-white/70 bg-white/45 px-4 py-3 text-xs font-medium text-[#62685c] backdrop-blur">Private by nature · Made for family</span>
          </div>
        </div>
        <div className="absolute bottom-5 right-7 hidden font-serif text-5xl italic text-[#8a7868]/60 lg:block">little things, forever</div>
      </section>

      {error && <div role="alert" className="mt-5 rounded-2xl border border-[#d9a49a] bg-[#fff4ef] p-4 text-sm text-[#8b4037]">{error}</div>}

      <section className="mt-10 sm:mt-14">
        <div className="mb-5 flex items-end justify-between gap-3">
          <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a17d6e]">A place to come back to</p><h2 className="mt-2 font-serif text-3xl tracking-tight text-[#343b32] sm:text-4xl">{t('yourTimelines')}</h2></div>
          <span className="rounded-full border border-[#e5ded3] bg-white/70 px-4 py-2 text-xs font-semibold text-[#777b70]">{loading ? '…' : timelines.length + (timelines.length === 1 ? ' journal' : ' journals')}</span>
        </div>

        {loading ? <div className="grid gap-5 md:grid-cols-2"><div className="h-64 animate-pulse rounded-[1.8rem] bg-white/70"/><div className="h-64 animate-pulse rounded-[1.8rem] bg-white/70"/></div>
        : timelines.length === 0 ? <div className="overflow-hidden rounded-[2rem] border border-[#e9e1d6] bg-[#fffdf9]">
          <div className="grid md:grid-cols-[1.1fr_.9fr]">
            <div className="px-7 py-9 sm:px-10 sm:py-12"><span className="text-xs font-bold uppercase tracking-[.18em] text-[#a17d6e]">The beginning of everything</span><h3 className="mt-4 max-w-md font-serif text-3xl leading-tight text-[#343b32] sm:text-4xl">{t('firstStory')}</h3><p className="mt-4 max-w-md text-sm leading-7 text-[#777b70]">{t('firstStoryDescription')}</p><button type="button" onClick={() => setShowCreate(true)} className="mt-7 rounded-full bg-[#424c3e] px-6 py-3 text-sm font-semibold text-white hover:bg-[#303a2e]">Create your first journal <span aria-hidden="true">↗</span></button></div>
            <div className="relative min-h-56 overflow-hidden bg-[linear-gradient(145deg,#e7d6c9,#f3e9dc_52%,#d6dfd0)]"><div className="absolute left-[18%] top-[15%] h-44 w-36 rotate-[-8deg] rounded-lg border-[8px] border-white/90 bg-[linear-gradient(150deg,#c6a995,#f1dfce_55%,#aab59e)] shadow-xl"/><div className="absolute left-[43%] top-[24%] h-44 w-36 rotate-[8deg] rounded-lg border-[8px] border-white/90 bg-[linear-gradient(145deg,#e7c7b6,#c6d0bb_60%,#a18b7c)] shadow-xl"/><span className="absolute bottom-5 right-6 font-serif text-3xl italic text-[#69705f]">your story starts here</span></div>
          </div>
        </div> : <div className="grid gap-5 md:grid-cols-2">{timelines.map((timeline, index) => {
          const baby = babies.find(item => item.id === timeline.baby_id);
          const childName = baby?.nickname || [baby?.parent_one_name, baby?.parent_two_name].filter(Boolean).join(' & ');
          return <Link key={timeline.id} href={'/memories/' + timeline.id} className="group relative overflow-hidden rounded-[1.8rem] border border-[#e8e1d7] bg-[#fffdf9] p-6 shadow-[0_12px_35px_rgba(60,60,45,.045)] transition hover:-translate-y-1 hover:shadow-[0_20px_45px_rgba(60,60,45,.1)] sm:p-7">
            <div className={`absolute inset-x-0 top-0 h-2 ${index % 2 === 0 ? 'bg-[#c99d8d]' : 'bg-[#aebca4]'}`}/>
            <div className="flex items-start justify-between gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f1e9df] text-2xl">♡</div><span className="rounded-full bg-[#f2f0e9] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-[#777b70]">Private journal</span></div>
            <h3 className="mt-7 font-serif text-2xl text-[#343b32] group-hover:text-[#8d6659]">{timeline.title}</h3>
            <p className="mt-2 text-sm text-[#777b70]">{childName || 'A little collection of family moments'}</p>
            <div className="mt-7 flex items-center justify-between border-t border-[#eee8df] pt-4"><span className="text-xs text-[#8a8d82]">Started {new Date(timeline.created_at).toLocaleDateString()}</span><span className="text-sm font-semibold text-[#8b7668]">Open journal <span aria-hidden="true">↗</span></span></div>
          </Link>;
        })}</div>}
      </section>

      <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#e7e0d6] pt-6 text-center sm:flex-row sm:text-left"><p className="text-xs leading-6 text-[#8a8d82]">{t('privateByDefault')}</p>{userEmail && <p className="text-xs text-[#8a8d82]">Signed in as {userEmail}</p>}</div>
    </div>

    {showCreate && <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#273027]/45 p-0 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setShowCreate(false); }}>
      <form onSubmit={createTimeline} className="w-full max-w-lg rounded-t-[2rem] border border-white/70 bg-[#fffdf9] p-6 shadow-2xl sm:rounded-[2rem] sm:p-8">
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a17d6e]">A new chapter</p><h2 className="mt-2 font-serif text-3xl text-[#343b32]">{t('startTimeline')}</h2></div><button type="button" aria-label="Close" onClick={() => setShowCreate(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f1eee7] text-lg text-[#62685c]">×</button></div>
        <p className="mt-3 text-sm leading-6 text-[#777b70]">{t('startTimelineDescription')}</p>
        <label htmlFor="timeline-title" className="mt-6 block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">{t('timelineName')}</label>
        <input id="timeline-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} required className="mt-2 w-full rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base text-[#343b32]"/>
        {babies.length > 0 && <><label htmlFor="timeline-baby" className="mt-4 block text-xs font-bold uppercase tracking-[.12em] text-[#62685c]">For a child (optional)</label><select id="timeline-baby" value={babyId} onChange={e => setBabyId(e.target.value)} className="mt-2 w-full rounded-xl border border-[#e4ddd2] bg-white px-4 py-3 text-base text-[#343b32]"><option value="">No child linked yet</option>{babies.map(b => <option key={b.id} value={b.id}>{b.nickname || [b.parent_one_name, b.parent_two_name].filter(Boolean).join(' & ') || 'My child'}</option>)}</select></>}
        <div className="mt-6 flex gap-3"><button type="button" onClick={() => setShowCreate(false)} className="flex-1 rounded-full border border-[#e4ddd2] px-5 py-3 text-sm font-semibold text-[#62685c]">Cancel</button><button disabled={saving || loading} className="flex-1 rounded-full bg-[#424c3e] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? t('creating') : t('createPrivateTimeline')}</button></div>
        <p className="mt-4 text-[11px] leading-5 text-[#8a8d82]">Family invitations are created from an individual timeline. Invitees must verify their email and sign in with the invited address before joining.</p>
      </form>
    </div>}
  </main>;
}
