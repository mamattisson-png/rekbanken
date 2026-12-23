// Bara för serverns API-routes. Importera aldrig från en sida eller komponent.
// Med SUPABASE_SERVICE_ROLE_KEY (hemlig inställning i Vercel) skriver servern själv ATG-data
// till de gemensamma tabellerna, så att inga konton behöver få skriva där.
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;

export function adminDb() {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k || !URL_) return null;
  return createClient(URL_, k, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Den inloggade användaren bakom anropet, eller null
export async function inloggad(req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!token || !URL_) return null;
  const c = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.getUser(token);
  return error ? null : data?.user || null;
}

export const idagSverige = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

// Sparar en hämtad dag i travdatabasen. Dagen markeras som klar bara om inget lopp saknades
// och dagen är passerad (idag och framåt kommer resultat och strykningar senare).
export async function sparaDag(db, r) {
  for (let i = 0; i < r.starter.length; i += 500) {
    const { error } = await db.from('trav_starter').upsert(r.starter.slice(i, i + 500), { onConflict: 'race_id,hast_id' });
    if (error) throw new Error(error.message);
  }
  if (!r.saknade && r.datum < idagSverige()) {
    const { error } = await db.from('trav_dagar').upsert({ datum: r.datum, lopp: r.lopp, starter: r.starter.length, hamtad: new Date().toISOString() });
    if (error) throw new Error(error.message);
  }
}
