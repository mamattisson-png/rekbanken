'use client';
import Link from 'next/link';
import GoogleKnapp, { GOOGLE_CLIENT_ID } from '@/components/GoogleKnapp';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase, sattKomIhag, komIhag } from '@/lib/supabase';
import { lasKod, sparaKod } from '@/lib/inbjudan';

export default function Login() {
  const router = useRouter();
  const [lage, setLage] = useState('in'); // 'in' | 'skapa'
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [minns, setMinns] = useState(true);

  useEffect(() => {
    setMinns(komIhag());
    try { const e = localStorage.getItem('rekbanken-epost'); if (e) setEmail(e); } catch {}
    const q = new URLSearchParams(window.location.search);
    if (q.get('kod')) sparaKod(q.get('kod'));
    setKod(lasKod());
    if (q.get('skapa')) setLage('skapa');
  }, []);
  const [kod, setKod] = useState('');
  const [kodIn, setKodIn] = useState('');

  async function submit(e) {
    e.preventDefault();
    setErr(''); setInfo('');
    if (lage === 'glomt') {
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/nytt-losenord' });
      setBusy(false);
      if (error) setErr('Kunde inte skicka mejlet: ' + error.message);
      else setInfo('Om det finns ett konto med den adressen har vi skickat en länk för att välja nytt lösenord. Kolla inkorgen och skräpposten.');
      return;
    }
    if (lage === 'skapa') {
      if (pw.length < 8) { setErr('Lösenordet måste vara minst 8 tecken.'); return; }
      if (pw !== pw2) { setErr('Lösenorden är inte lika.'); return; }
      setBusy(true);
      const { data, error } = await supabase.auth.signUp({
        email, password: pw, options: { emailRedirectTo: window.location.origin }
      });
      setBusy(false);
      if (error) { setErr(error.message.includes('registered') ? 'Det finns redan ett konto med den e-posten. Logga in i stället.' : 'Kunde inte skapa kontot: ' + error.message); return; }
      if (data.session) { window.location.assign('/'); return; }
      setInfo('Kontot är skapat. Kolla din e-post och klicka på länken för att bekräfta, logga sedan in här.');
      setLage('in'); setPw(''); setPw2('');
      return;
    }
    setBusy(true);
    sattKomIhag(minns);
    try { if (minns) localStorage.setItem('rekbanken-epost', email); else localStorage.removeItem('rekbanken-epost'); } catch {}
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) setErr(error.message.toLowerCase().includes('confirm') ? 'Du behöver bekräfta din e-post först. Kolla inkorgen.' : 'Fel e-post eller lösenord.');
    else window.location.assign('/'); // hel sidladdning gör att webbläsaren erbjuder att spara lösenordet
  }

  // Google: samma konto om e-postadressen är densamma, så rekarna följer med
  async function google() {
    setErr(''); setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/', queryParams: { prompt: 'select_account' } } });
    if (error) { setBusy(false); setErr('Google-inloggningen fungerar inte än: ' + error.message); }
  }

  const flik = (v, t) => (
    <button type="button" onClick={() => { setLage(v); setErr(''); setInfo(''); }}
      style={{ flex: 1, font: 'inherit', fontWeight: 600, fontSize: 15, minHeight: 46, border: 0, cursor: 'pointer',
        background: lage === v ? '#fff' : 'transparent', color: lage === v ? '#16352a' : '#5b6b63',
        borderBottom: lage === v ? '2px solid #e8833a' : '2px solid transparent' }}>{t}</button>
  );

  return (
    <main style={{ maxWidth: 440, paddingTop: 72 }}>
      <div className="login-logga"><img src="/logga-r-gron.svg" alt="" /><span className="logo-streck" aria-hidden="true" /><h1>Rekbanken</h1></div>
      <p className="muted">Bygg bättre travsystem. Bara för inbjudna.</p>
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ display: 'flex', background: '#faf9f6', borderBottom: '1px solid #ebe8df' }}>
          {flik('in', 'Logga in')}
          {flik('skapa', 'Skapa konto')}
        </div>
        {lage === 'skapa' && !kod ? (
          <div className="pad" style={{ display: 'grid', gap: 12 }}>
            <b>Rekbanken är bara för inbjudna</b>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>För att skapa ett konto behöver du en inbjudan från någon som redan använder Rekbanken. Öppna länken du fått, eller skriv in koden här.</p>
            <form onSubmit={(e) => { e.preventDefault(); if (kodIn.trim().length >= 6) { sparaKod(kodIn); setKod(kodIn.trim().toUpperCase()); } }} style={{ display: 'grid', gap: 10 }}>
              <label>Inbjudningskod<input value={kodIn} onChange={(e) => setKodIn(e.target.value.toUpperCase())} placeholder="Till exempel K7MQ2XPA" autoCapitalize="characters" required /></label>
              <button className="btn">Fortsätt</button>
            </form>
          </div>
        ) : <>
        {lage !== 'glomt' && (
          <div className="pad" style={{ paddingBottom: 0 }}>
            {GOOGLE_CLIENT_ID ? (
              <>
                <GoogleKnapp onFel={setErr} onKlar={() => router.replace('/')} />
                {/* Reserv om Googles knapp inte reagerar (till exempel när webbläsaren blockerar Googles ruta eller popup) */}
                <button type="button" className="google-reserv" disabled={busy} onClick={google}>Händer inget? Logga in med Google här</button>
              </>
            ) : (
              <button type="button" className="google-knapp" disabled={busy} onClick={google}><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Fortsätt med Google</button>
            )}
            <div className="eller"><span>eller med e-post</span></div>
          </div>
        )}
        <form onSubmit={submit} method="post" action="#" className="pad" style={{ display: 'grid', gap: 16 }}>
          <label>E-post<input type="email" id="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
          {lage !== 'glomt' && (
            <label>Lösenord<input type="password" id="password" name="password" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete={lage === 'skapa' ? 'new-password' : 'current-password'} /></label>
          )}
          {lage === 'skapa' && (
            <label>Upprepa lösenord<input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required autoComplete="new-password" /></label>
          )}
          {lage === 'in' && (
            <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10, fontWeight: 500, fontSize: 15, cursor: 'pointer' }}>
              <input type="checkbox" checked={minns} onChange={(e) => setMinns(e.target.checked)} style={{ width: 20, height: 20, flex: 'none' }} />
              Kom ihåg mig
            </label>
          )}
          {err && <div className="msg err">{err}</div>}
          {info && <div className="msg">{info}</div>}
          <button className="btn" disabled={busy}>
            {busy ? 'Vänta…' : lage === 'skapa' ? 'Skapa konto' : lage === 'glomt' ? 'Skicka återställningslänk' : 'Logga in'}
          </button>
          {lage === 'in' && <button type="button" onClick={() => { setLage('glomt'); setErr(''); setInfo(''); }} style={{ background: 'none', border: 0, color: '#16352a', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 14 }}>Glömt lösenord?</button>}
          {lage === 'glomt' && <button type="button" onClick={() => { setLage('in'); setErr(''); setInfo(''); }} style={{ background: 'none', border: 0, color: '#16352a', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 14 }}>Tillbaka till inloggning</button>}
          {lage === 'skapa' && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Du har en inbjudan. Varje konto har sina egna rekar, och ingen annan kan se dem.</p>}
        </form>
        </>}
      </div>
      <p className="login-om"><Link href="/om">Vad är Rekbanken?</Link></p>
    </main>
  );
}
