'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { autoResultat } from '@/lib/results';
import { senastSett, nyaSedan } from '@/lib/nyheter';
import StodRuta, { arMobil, swishLank, Valkommen } from '@/components/Stod';
import { arMedlem, anvandKod, lasKod, glomKod, sparaKod } from '@/lib/inbjudan';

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
    if (session === null && path !== '/login' && path !== '/nytt-losenord' && path !== '/om' && path !== '/integritet' && path !== '/inbjudan') router.replace('/om');
  }, [session, path, router]);

  useEffect(() => {
    if (session) autoResultat().catch(() => {});
  }, [session]);

  // Bara för inbjudna: kontot måste vara medlem. En sparad kod från inbjudningslänken används först.
  const [medlem, setMedlem] = useState(undefined);
  const uid = session?.user?.id;
  useEffect(() => {
    if (!uid) return;
    let av = false;
    (async () => {
      try { if (localStorage.getItem('rekbanken-medlem') === uid) { setMedlem(true); return; } } catch {}
      let ok = await arMedlem();
      if (!ok && lasKod()) { ok = await anvandKod(lasKod()).catch(() => false); if (ok) { glomKod(); try { localStorage.removeItem('valkommen-sett'); } catch {} } }
      if (ok) try { localStorage.setItem('rekbanken-medlem', uid); } catch {}
      if (!av) setMedlem(ok);
    })();
    return () => { av = true; };
  }, [uid]);
  const [grindKod, setGrindKod] = useState('');
  const [grindFel, setGrindFel] = useState('');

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


  // Sökfältet i menyn, kontomenyn och vem som är inloggad
  const [sokText, setSokText] = useState('');
  const sokRef = useRef(null);
  const [konto, setKonto] = useState(false);
  const [kaffe, setKaffe] = useState(false);
  const [valk, setValk] = useState(false);
  useEffect(() => { if (!session) return; try { if (!localStorage.getItem('valkommen-sett')) setValk(true); } catch {} }, [session]);
  const stangValk = () => { setValk(false); try { localStorage.setItem('valkommen-sett', '1'); } catch {} };
  useEffect(() => { setKonto(false); }, [path]);
  useEffect(() => {
    if (!konto) return;
    const stang = (e) => { if (!e.target.closest?.('.hm-konto')) setKonto(false); };
    const esc = (e) => { if (e.key === 'Escape') setKonto(false); };
    document.addEventListener('mousedown', stang); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', stang); document.removeEventListener('keydown', esc); };
  }, [konto]);
  // Snabbtangent: / hoppar till sökfältet (inte när man skriver i ett fält)
  useEffect(() => {
    const tangent = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (sokRef.current && sokRef.current.offsetParent) { e.preventDefault(); sokRef.current.focus(); }
    };
    window.addEventListener('keydown', tangent);
    return () => window.removeEventListener('keydown', tangent);
  }, []);

  // Vad är nytt: antal ändringar sedan man senast tittade på listan
  const [nytt, setNytt] = useState(0);
  useEffect(() => {
    const raknaOm = () => setNytt(nyaSedan(senastSett()).length);
    raknaOm();
    window.addEventListener('nytt-sett', raknaOm);
    return () => window.removeEventListener('nytt-sett', raknaOm);
  }, [path]);


  if (path === '/login' || path === '/nytt-losenord' || path === '/om' || path === '/integritet' || path === '/inbjudan') return children;
  if (!session) return <main className="muted">Laddar…</main>;
  if (medlem === undefined) return <main className="muted">Laddar…</main>;
  if (medlem === false) return (
    <main className="inb-grind">
      <div className="login-logga"><img src="/logga-r-gron.svg" alt="" /><span className="logo-streck" aria-hidden="true" /><h1>Rekbanken</h1></div>
      <div className="card pad" style={{ display: 'grid', gap: 14 }}>
        <b style={{ fontSize: 20 }}>Rekbanken är bara för inbjudna</b>
        <p className="muted" style={{ margin: 0 }}>Du är inloggad som {session.user.email}, men kontot har ingen inbjudan. Skriv in koden från din inbjudningslänk, eller be någon som redan använder Rekbanken att bjuda in dig.</p>
        <form onSubmit={async (e) => { e.preventDefault(); setGrindFel(''); try { const ok = await anvandKod(grindKod); if (ok) { try { localStorage.setItem('rekbanken-medlem', uid); localStorage.removeItem('valkommen-sett'); } catch {} setMedlem(true); } else setGrindFel('Koden gäller inte. Den kan redan vara använd.'); } catch (er) { setGrindFel(er.message); } }} style={{ display: 'grid', gap: 10 }}>
          <label>Inbjudningskod<input value={grindKod} onChange={(e) => setGrindKod(e.target.value.toUpperCase())} placeholder="Till exempel K7MQ2XPA" autoCapitalize="characters" required /></label>
          {grindFel && <div className="msg err">{grindFel}</div>}
          <button className="btn">Gå med</button>
        </form>
        <button type="button" onClick={() => supabase.auth.signOut()} style={{ background: 'none', border: 0, textDecoration: 'underline', cursor: 'pointer', font: 'inherit', color: 'inherit', fontSize: 14 }}>Logga ut</button>
      </div>
    </main>
  );
  if (path === '/stream' || path === '/lordag') return children;

  const epost = session?.user?.email || '';
  const namn = session?.user?.user_metadata?.namn || session?.user?.user_metadata?.name || (epost.split('@')[0] || 'Konto');
  const initial = (namn[0] || 'R').toUpperCase();
  const arAnalys = path.startsWith('/uppfoljning') || path.startsWith('/statistik');
  const on = (p) => (path === p || (p !== '/' && path.startsWith(p + '/')) ? 'on' : '');
  return (
    <>
      <header className="top hm">
        <Link href="/" className="logo" onClick={() => { if (path === '/') window.dispatchEvent(new Event('omgang-idag')); }}><img src="/logga-r-ljus.svg" alt="" className="logo-r" /><span className="logo-streck" aria-hidden="true" />Rekbanken</Link>
        <nav className="hm-nav">
          <Link href={omgangUrl} className={path === '/' || path === '/ny' ? 'on' : ''} onClick={() => { if (path === '/' && omgangUrl === '/') window.dispatchEvent(new Event('omgang-idag')); }}>Omgång</Link>
          <Link href="/tips" className={on('/tips')}>Tips</Link>
          <span className="hm-sep" aria-hidden="true" />
          <Link href="/resultat" className={on('/resultat')}>Resultat</Link>
          <Link href="/uppfoljning" className={arAnalys ? 'on' : ''}>Analys</Link>
        </nav>
        <div className="hm-hoger">
          <form className="hm-sok" role="search" onSubmit={(e) => { e.preventDefault(); const q = sokText.trim(); router.push(q ? `/sok?q=${encodeURIComponent(q)}` : '/sok'); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
            <input ref={sokRef} value={sokText} onChange={(e) => setSokText(e.target.value)} placeholder="Sök häst, kusk eller rek" aria-label="Sök" />
            <kbd>/</kbd>
          </form>
          <Link href="/sok" className={'hm-ikon hm-sokikon ' + on('/sok')} aria-label="Sök"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg></Link>
          <Link href="/bevakning" className={'hm-knapp hm-bev ' + on('/bevakning')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg><span>Bevakade</span></Link>
          <Link href="/nytt" className={'hm-knapp hm-nytt' + (nytt ? ' har' : '') + (on('/nytt') ? ' on' : '')} title="Vad är nytt i Rekbanken?">Nytt{nytt > 0 && <i>{nytt > 9 ? '9+' : nytt}</i>}</Link>
          <div className="hm-konto">
            <button type="button" className={'hm-avatar' + (konto ? ' oppen' : '')} onClick={() => setKonto((v) => !v)} aria-label="Konto och inställningar" aria-expanded={konto}>{initial}</button>
            {konto && (
              <div className="hm-drop" role="menu">
                <div className="hm-vem"><b>{namn}</b><span>Inloggad</span></div>
                <Link href="/resultat" className="hm-bara-mobil" role="menuitem"><svg viewBox="0 0 24 24"><path d="M5 19V9M12 19V5M19 19v-7"/></svg>Resultat</Link>
                <Link href="/varde" role="menuitem"><svg viewBox="0 0 24 24"><path d="M5 17l4-4 3 3 7-7"/><path d="M15 9h4v4"/></svg>Värdespel</Link>
                <Link href="/importera" role="menuitem"><svg viewBox="0 0 24 24"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3"/></svg>Importera rekar</Link>
                <Link href="/resultat#travdatabasen" role="menuitem"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6M4.5 11.5v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6"/></svg>Travdatabasen</Link>
                <Link href="/installningar" role="menuitem"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/></svg>Inställningar</Link>
                <button type="button" role="menuitem" onClick={() => { setKonto(false); if (arMobil()) window.location.href = swishLank(); else setKaffe(true); }}><svg viewBox="0 0 24 24"><path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M11 3.5v2.5"/></svg>Stötta projektet</button>
                <hr />
                <button type="button" role="menuitem" onClick={() => supabase.auth.signOut()}><svg viewBox="0 0 24 24"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg>Logga ut</button>
              </div>
            )}
          </div>
        </div>
      </header>
      {kaffe && <StodRuta onStang={() => setKaffe(false)} />}
      {valk && !kaffe && <Valkommen onStang={stangValk} />}
      <nav className="hm-tabbar" aria-label="Huvudmeny">
        <Link href={omgangUrl} className={path === '/' ? 'on' : ''}><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>Omgång</Link>
        <Link href="/bevakning" className={on('/bevakning')}><svg viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>Bevakade</Link>
        <Link href={'/ny' + (omgangUrl.includes('?') ? omgangUrl.slice(omgangUrl.indexOf('?')) : '')} className="hm-tab-ny" onClick={(e) => { if (path === '/') { e.preventDefault(); window.dispatchEvent(new Event('omgang-skriv')); } }}><svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>Skriv</Link>
        <Link href="/tips" className={on('/tips')}><svg viewBox="0 0 24 24"><path d="M5 5h14v10H9l-4 4z"/></svg>Tips</Link>
        <Link href="/uppfoljning" className={arAnalys ? 'on' : ''}><svg viewBox="0 0 24 24"><path d="M5 19V9M12 19V5M19 19v-7"/></svg>Analys</Link>
      </nav>
      {children}
    </>
  );
}
