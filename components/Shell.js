'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { autoResultat } from '@/lib/results';
import { gaTillbaka } from '@/components/Tillbaka';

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
  useEffect(() => { try { setOmgangUrl(sessionStorage.getItem('senaste-omgang') || '/'); } catch {} }, [path]);

  // Räknar sidbyten i appen, så att tillbakapilen vet om det finns en föregående sida
  useEffect(() => {
    try { sessionStorage.setItem('rekbanken-djup', String(Number(sessionStorage.getItem('rekbanken-djup') || 0) + 1)); } catch {}
  }, [path]);

  if (path === '/login' || path === '/nytt-losenord') return children;
  if (!session) return <main className="muted">Laddar…</main>;
  if (path === '/stream') return children;

  const on = (p) => (path === p || (p !== '/' && path.startsWith(p)) ? 'on' : '');
  return (
    <>
      <header className="top">
        {path !== '/' && (
          <button type="button" onClick={() => gaTillbaka(router)} aria-label="Tillbaka till föregående sida" title="Tillbaka"
            style={{ background: 'none', border: '1px solid #4a6b5e', color: '#f4f2ec', borderRadius: 8, width: 40, height: 36, fontSize: 20, lineHeight: 1, cursor: 'pointer', flex: 'none' }}>←</button>
        )}
        <Link href="/" className="logo">Rekbanken</Link>
        <nav>
          <Link href={omgangUrl} className={path === '/' ? 'on' : ''}>Omgång</Link>
          <Link href="/ny" className={on('/ny')}>Ny rek</Link>
          <Link href="/sok" className={on('/sok') || on('/hast')}>Sök</Link>
          <Link href="/importera" className={on('/importera')}>Importera</Link>
          <Link href="/uppfoljning" className={on('/uppfoljning')}>Uppföljning</Link>
          <Link href="/statistik" className={on('/statistik')}>Statistik</Link>
          <Link href="/resultat" className={on('/resultat')}>Resultat</Link>
          <Link href="/installningar" className={on('/installningar')}>Inställningar</Link>
        </nav>
        <button className="out" onClick={() => supabase.auth.signOut()}>Logga ut</button>
      </header>
      {children}
    </>
  );
}
