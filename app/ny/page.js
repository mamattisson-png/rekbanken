'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Skriv rekar ligger nu på Omgång. Gamla länkar till /ny skickas dit, i skrivläget.
export default function Ny() {
  const router = useRouter();
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    q.set('lage', 'skriv');
    router.replace('/?' + q.toString());
  }, [router]);
  return null;
}
