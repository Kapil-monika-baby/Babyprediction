'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../../lib/supabase-browser';
import { MEMORY_LANGUAGES, useMemoryLanguage } from '../memory-language';

type SharedMemory = { kind: string; caption: string; occurredOn: string; milestone: string | null; media: Array<{ url: string; type: string }> };

export default function SharedMemoryPage() {
  const { language, setLanguage, t } = useMemoryLanguage();
  const [memory, setMemory] = useState<SharedMemory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const token = new URLSearchParams(window.location.search).get('token') ?? '';
    window.history.replaceState({}, '', '/memories/share');
    if (!/^[0-9a-f]{64}$/i.test(token)) {
      setError(t('invalidShared'));
      setLoading(false);
      return () => { active = false; };
    }
    void supabase.functions.invoke('resolve-memory-share', { body: { token } }).then(({ data, error: invokeError }) => {
      if (!active) return;
      if (invokeError || !data?.memory) setError(data?.error || t('invalidShared'));
      else setMemory(data.memory as SharedMemory);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError('We could not open this memory. Please try again.');
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return <main className="flex min-h-screen items-center justify-center overflow-hidden bg-[#f8f5ef] px-4 py-10 text-[#343b32]">
    <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_12%_0%,rgba(224,190,177,.4),transparent_45%),radial-gradient(ellipse_at_90%_100%,rgba(207,220,202,.55),transparent_45%)]"/>
    <section className="relative w-full max-w-2xl overflow-hidden rounded-[2rem] border border-white/80 bg-[#fffdf9] shadow-[0_24px_70px_rgba(72,67,54,.12)] sm:rounded-[2.5rem]">
      <div className="relative overflow-hidden bg-[linear-gradient(125deg,#f2e5dc,#e8d8cc_58%,#dce4d5)] p-7 sm:p-9"><div className="absolute -right-10 -top-16 h-64 w-64 rounded-full border border-white/60"/><div className="relative flex items-center justify-between gap-3"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#80685a]">GOODNEWS BABY · A FAMILY MOMENT</p><label className="flex items-center gap-2 rounded-full border border-white/70 bg-white/50 px-3 py-2 text-xs font-semibold text-[#62685c]"><span>{t('language')}</span><select aria-label={t('language')} value={language} onChange={e => setLanguage(e.target.value as (typeof MEMORY_LANGUAGES)[number]['code'])} className="max-w-[6rem] bg-transparent">{MEMORY_LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName}</option>)}</select></label></div><h1 className="relative mt-7 max-w-xl font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{t('sharePageTitle')}</h1><p className="relative mt-3 max-w-xl text-sm leading-7 text-[#62685c]">{t('sharePageIntro')}</p></div>
      <div className="p-6 sm:p-9">
        {loading ? <div className="animate-pulse space-y-4"><div className="h-72 rounded-[1.5rem] bg-[#eee9e1]"/><div className="h-4 w-1/3 rounded bg-[#eee9e1]"/><div className="h-4 w-2/3 rounded bg-[#eee9e1]"/></div> : error ? <div role="alert" className="rounded-2xl border border-[#e8c5bd] bg-[#fff4ef] p-5 text-sm leading-7 text-[#8b4037]"><span className="mb-3 block font-serif text-2xl">This moment is unavailable</span>{error}</div> : memory ? <>
          {memory.media.map((media, index) => media.type.startsWith('video/')
            ? <video key={media.url} controls preload="metadata" src={media.url} aria-label={'Shared family memory video ' + (index + 1)} className="mt-3 max-h-[36rem] w-full rounded-[1.5rem] bg-[#eee9e1] object-contain first:mt-0"/>
            : <img key={media.url} src={media.url} alt={'Shared family memory photo ' + (index + 1)} loading="lazy" className="mt-3 max-h-[36rem] w-full rounded-[1.5rem] bg-[#eee9e1] object-contain first:mt-0"/>)}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><span className="rounded-full bg-[#edf1e9] px-4 py-2 text-[10px] font-bold uppercase tracking-[.13em] text-[#62715b]">{memory.milestone || memory.kind}</span><time className="text-xs text-[#92948a]">{new Date(memory.occurredOn + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</time></div>
          {memory.caption && <p className="mt-6 whitespace-pre-wrap break-words font-serif text-lg leading-8 text-[#555d50]">{memory.caption}</p>}
        </> : null}
        <div className="mt-8 border-t border-[#eee8df] pt-5"><p className="text-xs leading-6 text-[#8a8d82]">{t('shareExpired')}</p><Link href="/" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#424c3e] px-5 py-3 text-xs font-semibold text-white hover:bg-[#303a2e]">Discover GoodNews Baby ↗</Link></div>
      </div>
    </section>
  </main>;
}
