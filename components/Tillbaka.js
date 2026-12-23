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
    <button type="button" className="tillbaka-lank" onClick={() => gaTillbaka(router)} aria-label="Tillbaka till föregående sida" style={stil}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      {text}
    </button>
  );
}
