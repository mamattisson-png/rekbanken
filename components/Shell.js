'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { autoResultat } from '@/lib/results';
import { gaTillbaka } from '@/components/Tillbaka';
import { FORSLAG } from '@/lib/forslag';
import { senastSett, nyaSedan, markeraSett } from '@/lib/nyheter';

export default function Shell({ children }) {
  const path = usePathname();
  const router = useRouter();
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === null && path !== '/login' && path !== '/nytt-losenord') router.replace('/login');
  }, [session, path, router]);

  useEffect(() => {
    if (session) autoResultat().catch(() => {});
  }, [session]);

  // Länken Omgång tar dig tillbaka till den omgång och avdelning du senast tittade på
  const [omgangUrl, setOmgangUrl] = useState('/');
  // Sparades adressen en tidigare dag gäller den inte längre: då öppnas dagens omgång.
  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem('senaste-omgang') || 'null');
      setOmgangUrl(v?.url && v.dag === new Date().toLocaleDateString('sv-SE') ? v.url : '/');
    } catch { setOmgangUrl('/'); }
  }, [path]);

  // Räknar sidbyten i appen, så att tillbakapilen vet om det finns en föregående sida
  useEffect(() => {
    try { sessionStorage.setItem('rekbanken-djup', String(Number(sessionStorage.getItem('rekbanken-djup') || 0) + 1)); } catch {}
  }, [path]);

  // Vad är nytt: antal ändringar sedan man senast tittade på listan
  const [nytt, setNytt] = useState(0);
  useEffect(() => {
    const raknaOm = () => setNytt(nyaSedan(senastSett()).length);
    raknaOm();
    window.addEventListener('nytt-sett', raknaOm);
    return () => window.removeEventListener('nytt-sett', raknaOm);
  }, [path]);

  // Orange prick på glödlampan när det finns förslag som ingen har svarat på
  const [nyaForslag, setNyaForslag] = useState(false);
  useEffect(() => {
    if (!session) return;
    supabase.from('forslag_beslut').select('forslag_id').then(({ data, error }) => {
      if (error) return setNyaForslag(false);
      const svarade = new Set((data || []).map((b) => b.forslag_id));
      setNyaForslag(FORSLAG.some((f) => f.status !== 'klart' && !svarade.has(f.id)));
    });
  }, [session, path]);

  if (path === '/login' || path === '/nytt-losenord') return children;
  if (!session) return <main className="muted">Laddar…</main>;
  if (path === '/stream' || path === '/lordag') return children;

  const on = (p) => (path === p || (p !== '/' && path.startsWith(p + '/')) ? 'on' : '');
  return (
    <>
      <header className="top">
        {path !== '/' && (
          <button type="button" className="tillbaka" onClick={() => gaTillbaka(router)} aria-label="Tillbaka till föregående sida" title="Tillbaka">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
        )}
        <Link href="/" className="logo" onClick={() => { if (path === '/') window.dispatchEvent(new Event('omgang-idag')); }}>Rekbanken</Link>
        <nav>
          <Link href={omgangUrl} className={path === '/' ? 'on' : ''} onClick={() => { if (path === '/' && omgangUrl === '/') window.dispatchEvent(new Event('omgang-idag')); }}>Omgång</Link>
          <Link href="/ny" className={on('/ny')}>Ny rek</Link>
          <Link href="/sok" className={on('/sok')}>Sök</Link>
          <Link href="/varde" className={on('/varde')}>Värde</Link>
          <Link href="/tips" className={on('/tips')}>Tips</Link>
          <Link href="/uppfoljning" className={on('/uppfoljning')}>Uppföljning</Link>
          <Link href="/statistik" className={on('/statistik')}>Statistik</Link>
        </nav>
        <div className="ikoner">
          <Link href="/resultat" className={on('/resultat') + ' bara-dator'} title="Resultat och travdatabasen" aria-label="Resultat och travdatabasen"><svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6M4.5 11.5v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6"/></svg></Link>
          <Link href="/importera" className={on('/importera') + ' bara-dator'} title="Importera" aria-label="Importera"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3"/></svg></Link>
          <Link href="/bevakning" className={on('/bevakning')} title="Bevakning" aria-label="Bevakning"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg></Link>
          <Link href="/forslag" className={on('/forslag')} title="Förslag" aria-label={nyaForslag ? 'Förslag, nya att svara på' : 'Förslag'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>{nyaForslag && <i className="prick" />}</Link>
          <Link href="/installningar" className={on('/installningar')} title="Inställningar" aria-label="Inställningar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></Link>
          <button type="button" className="ikon" onClick={() => supabase.auth.signOut()} title="Logga ut" aria-label="Logga ut"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg></button>
        </div>
      </header>
      {nytt > 0 && path !== '/nytt' && (
        <div className="nytt-rad">
          <Link href="/nytt"><b>Nytt sedan sist:</b> {nytt === 1 ? '1 ändring' : `${nytt} ändringar`} <span>Visa ›</span></Link>
          <button type="button" onClick={markeraSett} aria-label="Dölj" title="Dölj">×</button>
        </div>
      )}
      {children}
    </>
  );
}
