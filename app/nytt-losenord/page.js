'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function NyttLosenord() {
  const router = useRouter();
  const [klar, setKlar] = useState(false); // har vi en återställningssession?
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setKlar(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (s) setKlar(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  async function spara(e) {
    e.preventDefault();
    setErr('');
    if (pw.length < 8) { setErr('Lösenordet måste vara minst 8 tecken.'); return; }
    if (pw !== pw2) { setErr('Lösenorden är inte lika.'); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setErr('Kunde inte byta lösenord: ' + error.message);
    else router.replace('/');
  }

  return (
    <main style={{ maxWidth: 440, paddingTop: 72 }}>
      <h1>Nytt lösenord</h1>
      {!klar ? (
        <p className="muted">Öppna länken i mejlet du fick för att välja ett nytt lösenord. Har länken gått ut kan du be om en ny på inloggningssidan.</p>
      ) : (
        <form onSubmit={spara} className="card pad" style={{ display: 'grid', gap: 16, marginTop: 16 }}>
          <label>Nytt lösenord<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete="new-password" /></label>
          <label>Upprepa lösenord<input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required autoComplete="new-password" /></label>
          {err && <div className="msg err">{err}</div>}
          <button className="btn" disabled={busy}>{busy ? 'Sparar…' : 'Spara lösenord'}</button>
        </form>
      )}
    </main>
  );
}
