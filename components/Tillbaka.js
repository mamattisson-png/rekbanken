'use client';
import { useRouter } from 'next/navigation';

// Går till föregående sida i appen. Finns ingen (sidan öppnades direkt), går den till startsidan.
export function gaTillbaka(router) {
  let djup = 0;
  try { djup = Number(sessionStorage.getItem('rekbanken-djup') || 0); } catch {}
  if (djup > 1 && window.history.length > 1) router.back();
  else router.push('/');
}

export default function Tillbaka({ text = 'Tillbaka', stil }) {
  const router = useRouter();
  return (
    <button type="button" onClick={() => gaTillbaka(router)} aria-label="Tillbaka till föregående sida"
      style={{ background: 'none', border: 0, padding: '6px 0', cursor: 'pointer', font: 'inherit', fontSize: 14, color: '#16352a', textDecoration: 'underline', ...stil }}>
      ← {text}
    </button>
  );
}
