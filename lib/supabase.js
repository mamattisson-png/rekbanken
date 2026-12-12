import { createClient } from '@supabase/supabase-js';

// "Kom ihåg mig": ikryssad = inloggningen sparas tills man loggar ut,
// annars bara tills webbläsaren/appen stängs.
const KEY = 'rekbanken-kom-ihag';
const minne = () => {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(KEY) === 'nej' ? sessionStorage : localStorage; } catch { return null; }
};
const lagring = {
  getItem: (k) => minne()?.getItem(k) ?? null,
  setItem: (k, v) => minne()?.setItem(k, v),
  removeItem: (k) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch {} }
};

export function sattKomIhag(ja) {
  try { localStorage.setItem(KEY, ja ? 'ja' : 'nej'); } catch {}
}
export function komIhag() {
  try { return localStorage.getItem(KEY) !== 'nej'; } catch { return true; }
}

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'saknas',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: lagring } }
);
