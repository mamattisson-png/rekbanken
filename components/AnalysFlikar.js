'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

// Flikarna under Analys: Uppföljning, analysen och statistiken samlade på ett ställe
const FLIKAR = [
  { href: '/uppfoljning', titel: 'Dina rekar' },
  { href: '/uppfoljning/analys', titel: 'Analysen' },
  { href: '/statistik', titel: 'Statistik' },
];

export default function AnalysFlikar() {
  const path = usePathname();
  return (
    <nav className="analys-flikar" aria-label="Analys">
      {FLIKAR.map((f) => <Link key={f.href} href={f.href} className={path === f.href ? 'on' : ''}>{f.titel}</Link>)}
    </nav>
  );
}
