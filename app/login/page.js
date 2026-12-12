'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) setErr('Fel e-post eller lösenord.');
    else router.replace('/');
  }

  return (
    <main style={{ maxWidth: 420, paddingTop: 80 }}>
      <h1>Rekbanken</h1>
      <p className="muted">Logga in för att se dina rekar.</p>
      <form onSubmit={submit} className="card pad" style={{ display: 'grid', gap: 16 }}>
        <label>E-post<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
        <label>Lösenord<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete="current-password" /></label>
        {err && <div className="msg err">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Loggar in…' : 'Logga in'}</button>
      </form>
    </main>
  );
}
