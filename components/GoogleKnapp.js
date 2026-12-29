'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Inloggning med Googles egen knapp (Google Identity Services).
// Inloggningen sker på Rekbankens adress, och Google visar "rekbanken.vercel.app" i stället för Supabase adress.
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export default function GoogleKnapp({ onFel, onKlar }) {
  const ruta = useRef(null);
  const [redo, setRedo] = useState(false);
  const cb = useRef({});
  cb.current = { onFel, onKlar };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let avbruten = false;
    const starta = async () => {
      if (avbruten || !window.google?.accounts?.id || !ruta.current) return;
      const nonce = crypto.randomUUID();
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: await sha256(nonce),
        use_fedcm_for_prompt: true,
        auto_select: false,
        callback: async ({ credential }) => {
          const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: credential, nonce });
          if (error) cb.current.onFel?.('Google-inloggningen misslyckades: ' + error.message);
          else cb.current.onKlar?.();
        }
      });
      window.google.accounts.id.renderButton(ruta.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', locale: 'sv', width: Math.min(ruta.current.offsetWidth || 360, 400) });
      setRedo(true);
    };
    if (window.google?.accounts?.id) starta();
    else {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = starta;
      s.onerror = () => cb.current.onFel?.('Googles inloggning gick inte att ladda. Kontrollera nätet eller blockerare.');
      document.head.appendChild(s);
    }
    return () => { avbruten = true; };
  }, []);

  if (!GOOGLE_CLIENT_ID) return null;
  return <div ref={ruta} className="google-ruta" style={{ minHeight: 44, display: 'flex', justifyContent: 'center', opacity: redo ? 1 : 0.4 }} />;
}
