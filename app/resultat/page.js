'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function Resultat() {
  const router = useRouter();
  useEffect(() => { router.replace('/uppfoljning'); }, [router]);
  return <main className="muted">Omdirigerar...</main>;
}
