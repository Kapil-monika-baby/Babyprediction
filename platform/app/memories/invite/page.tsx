'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabase-browser';
import { MEMORY_LANGUAGES, useMemoryLanguage } from '../memory-language';

export default function AcceptMemoryInvitationPage() {
  const router = useRouter();
  const { language, setLanguage, t } = useMemoryLanguage();
  const [token, setToken] = useState('');
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const inviteToken = new URLSearchParams(window.location.search).get('token') ?? '';
    setToken(inviteToken);
    if (!/^[0-9a-f]{64}$/i.test(inviteToken)) {
      setError('This invitation link is missing or invalid.');
      setChecking(false);
      return () => { active = false; };
    }
    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setSignedIn(Boolean(data.user));
      setChecking(false);
    }).catch(() => {
      if (!active) return;
      setSignedIn(false);
      setChecking(false);
    });
    return () => { active = false; };
  }, []);

  async function acceptInvitation() {
    if (!token || !signedIn || accepting) return;
    setAccepting(true);
    setError('');
    try {
      // Use fetch directly instead of supabase.functions.invoke: the SDK wraps
      // non-2xx responses in a generic error and hides the Edge Function JSON.
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) {
        setError('Your sign-in session has expired. Please sign in again with the invited email.');
        return;
      }
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseAnonKey) {
        setError('Invitation acceptance is temporarily unavailable. Please try again later.');
        return;
      }
      const response = await fetch(`${supabaseUrl}/functions/v1/accept-memory-invitation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseAnonKey,
          'Authorization': `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({ token }),
      });
      const payload = await response.json().catch(() => ({})) as {
        error?: unknown;
        message?: unknown;
        code?: unknown;
        timelineId?: unknown;
      };
      if (!response.ok || typeof payload.timelineId !== 'string') {
        const serverMessage = [payload.error, payload.message, payload.code]
          .filter((value): value is string => typeof value === 'string')
          .join(' ')
          .toLowerCase();
        const emailMismatch = response.status === 401 || response.status === 403
          || serverMessage.includes('42501')
          || serverMessage.includes('invited email')
          || serverMessage.includes('email address that was invited')
          || serverMessage.includes('different email')
          || serverMessage.includes('email mismatch');

        if (emailMismatch) {
          setError('This invitation is for another email address. Sign in with the verified email the family owner invited, then try again.');
        } else if (serverMessage.includes('edge function returned a non-2xx status code')
          || serverMessage.includes('non-2xx')
          || !serverMessage) {
          // Older deployed Edge Function versions may return only a generic
          // error. Give invitees useful guidance without exposing backend details.
          setError('We couldn’t accept this invitation. Make sure you’re signed in with the verified email the owner invited, and check that the link hasn’t expired or been revoked.');
        } else {
          setError(typeof payload.error === 'string' ? payload.error
            : typeof payload.message === 'string' ? payload.message
            : 'We couldn’t accept this invitation. Check your invited email and that the link is still valid, then try again.');
        }
        return;
      }
      router.replace('/memories/' + payload.timelineId);
    } catch {
      // A network interruption must leave the invite page usable for retry.
      setError('We could not accept this invitation due to a connection issue. Please try again.');
    } finally {
      setAccepting(false);
    }
  }

  const loginHref = '/login?next=' + encodeURIComponent('/memories/invite?token=' + token);

  return <main className="flex min-h-screen items-center justify-center overflow-hidden bg-[#f8f5ef] px-4 py-10 text-[#343b32]">
    <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_15%_0%,rgba(224,190,177,.42),transparent_45%),radial-gradient(ellipse_at_90%_90%,rgba(207,220,202,.55),transparent_45%)]"/>
    <section className="relative w-full max-w-xl overflow-hidden rounded-[2rem] border border-white/80 bg-[#fffdf9] shadow-[0_24px_70px_rgba(72,67,54,.12)] sm:rounded-[2.5rem]">
      <div className="relative overflow-hidden bg-[linear-gradient(125deg,#f2e5dc,#e8d8cc_58%,#dce4d5)] px-7 py-9 sm:px-10 sm:py-11"><div className="absolute -right-12 -top-16 h-64 w-64 rounded-full border border-white/60"/><div className="relative flex items-center justify-between gap-3"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#80685a]">GOODNEWS BABY · FAMILY JOURNAL</p><label className="flex items-center gap-2 rounded-full border border-white/70 bg-white/50 px-3 py-2 text-xs font-semibold text-[#62685c]"><span>{t('language')}</span><select aria-label={t('language')} value={language} onChange={e => setLanguage(e.target.value as (typeof MEMORY_LANGUAGES)[number]['code'])} className="max-w-[6rem] bg-transparent">{MEMORY_LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName}</option>)}</select></label></div><div className="relative mt-8 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/70 bg-white/55 font-serif text-3xl text-[#8d7666]">♡</div><h1 className="relative mt-5 font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{t('invitationTitle')}</h1><p className="relative mt-3 max-w-md text-sm leading-7 text-[#62685c]">{t('invitationIntro')}</p></div>
      <div className="p-7 sm:p-10">
        {error && <div role="alert" className="mb-5 rounded-2xl border border-[#e8c5bd] bg-[#fff4ef] p-4 text-sm leading-6 text-[#8b4037]">{error}</div>}
        {checking ? <div className="rounded-2xl bg-[#f3f1eb] p-5 text-sm text-[#777b70]">{t('checkingInvite')}</div> : !token || !/^[0-9a-f]{64}$/i.test(token) ? <Link href="/memories" className="inline-flex rounded-full bg-[#424c3e] px-6 py-3 text-sm font-semibold text-white">Go to Memories</Link> : !signedIn ? <><p className="text-sm leading-6 text-[#777b70]">Sign in using the same email address that received this invitation. Your access will be limited to this family timeline.</p><Link href={loginHref} className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#424c3e] px-6 py-3 text-sm font-semibold text-white hover:bg-[#303a2e]">{t('signInAccept')} ↗</Link></> : <><p className="text-sm leading-6 text-[#777b70]">You’re signed in. Accept this invitation to join the private family journal.</p><button type="button" onClick={() => void acceptInvitation()} disabled={accepting} className="mt-5 min-h-12 w-full rounded-full bg-[#424c3e] px-6 py-3 text-sm font-semibold text-white hover:bg-[#303a2e] disabled:opacity-50">{accepting ? t('acceptingInvite') : t('acceptInvite') + ' ↗'}</button></>}
        <div className="mt-7 border-t border-[#eee8df] pt-5"><p className="text-xs leading-6 text-[#8a8d82]">{t('inviteExpiry')}</p><Link href="/memories" className="mt-4 inline-flex text-xs font-semibold text-[#69705f] hover:text-[#343b32]">← Back to Memories</Link></div>
      </div>
    </section>
  </main>;
}
