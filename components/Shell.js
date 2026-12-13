'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { autoResultat } from '@/lib/results';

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

  if (path === '/login' || path === '/nytt-losenord') return children;
  if (!session) return <main className="muted">Laddar…</main>;
  if (path === '/stream') return children;

  const on = (p) => (path === p || (p !== '/' && path.startsWith(p)) ? 'on' : '');
  return (
    <>
      <header className="top">
        <Link href="/" className="logo">Rekbanken</Link>
        <nav>
          <Link href="/" className={path === '/' ? 'on' : ''}>Omgång</Link>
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
