'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSvep } from '@/lib/useSvep';

// Flikarna under Analys: Uppföljning, analysen och statistiken samlade på ett ställe
const FLIKAR = [
  { href: '/uppfoljning', titel: 'Mina system' },
  { href: '/statistik', titel: 'Mina rekar' },
  { href: '/uppfoljning/facit', titel: 'Analysens träffar' },
  { href: '/uppfoljning/analys', titel: 'Så räknar analysen' },
];

export default function AnalysFlikar() {
  const path = usePathname();
  const router = useRouter();
  const i = FLIKAR.findIndex((f) => f.href === path);
  // Dra åt vänster för nästa flik, åt höger för föregående
  useSvep('dokument', { vanster: () => i >= 0 && i < FLIKAR.length - 1 && router.push(FLIKAR[i + 1].href), hoger: () => i > 0 && router.push(FLIKAR[i - 1].href) });
  return (
    <nav className="analys-flikar" aria-label="Analys">
      {FLIKAR.map((f) => <Link key={f.href} href={f.href} className={path === f.href ? 'on' : ''}>{f.titel}</Link>)}
    </nav>
  );
}
