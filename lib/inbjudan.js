'use client';
import { supabase } from './supabase';

// Rekbanken är bara för inbjudna. Koden från inbjudningslänken sparas i webbläsaren tills kontot är skapat.
const NYCKEL = 'rekbanken-inbjudan';
export const sparaKod = (kod) => { try { if (kod) localStorage.setItem(NYCKEL, String(kod).trim().toUpperCase()); } catch {} };
export const lasKod = () => { try { return localStorage.getItem(NYCKEL) || ''; } catch { return ''; } };
export const glomKod = () => { try { localStorage.removeItem(NYCKEL); } catch {} };

// true = medlem. Saknas funktionen i databasen (SQL inte körd än) släpps alla in, så att ingen låses ute.
export async function arMedlem() {
  try {
    // Svarar inte databasen inom 4 sekunder släpps man in, så att appen aldrig fastnar på Laddar.
    const { data, error } = await Promise.race([supabase.rpc('ar_medlem'), new Promise((r) => setTimeout(() => r({ error: 'tid' }), 4000))]);
    if (error) return true;
    return !!data;
  } catch { return true; }
}

export async function anvandKod(kod) {
  const { data, error } = await Promise.race([supabase.rpc('anvand_inbjudan', { p_kod: kod }), new Promise((r) => setTimeout(() => r({ error: { message: 'tid' } }), 8000))]);
  if (error) throw new Error('Inbjudan kunde inte kontrolleras. Försök igen om en stund.');
  return !!data;
}

// Kod utan tecken som går att blanda ihop (0/O, 1/I)
function nyKod() {
  const t = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(b, (x) => t[x % t.length]).join('');
}

export const MAX_INBJUDNINGAR = 5;
export async function minaInbjudningar() {
  const { data, error } = await supabase.from('inbjudningar').select('kod, skapad, anvand').order('skapad', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}
export async function skapaInbjudan() {
  const kod = nyKod();
  const { error } = await supabase.from('inbjudningar').insert({ kod });
  if (error) throw new Error(/row-level/i.test(error.message) ? `Du har använt alla ${MAX_INBJUDNINGAR} inbjudningar.` : 'Kunde inte skapa inbjudan: ' + error.message);
  return kod;
}
export async function taBortInbjudan(kod) {
  await supabase.from('inbjudningar').delete().eq('kod', kod);
}
export const lankFor = (kod) => `${window.location.origin}/inbjudan?kod=${kod}`;
