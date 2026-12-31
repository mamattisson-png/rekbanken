// Sparar tipsrubrikerna i tips_logg, en gång per session. Flödena visar bara de senaste tipsen,
// så utan sparandet går det inte att i efterhand mäta om experternas spikar träffar.
// Bara rubrik, källa, länk och datum sparas, aldrig tipstexten.
import { supabase } from './supabase';

export async function sparaTips(tips) {
  try {
    if (sessionStorage.getItem('tips-sparade')) return;
    const rader = (tips || []).filter((x) => x.lank && x.titel).map((x) => ({ lank: x.lank, titel: x.titel, kalla: x.kalla || null, typ: x.typ || null, spel: x.spel || null, datum: x.datum || null, pub: x.pub || null }));
    if (!rader.length) return;
    for (let i = 0; i < rader.length; i += 200) {
      const { error } = await supabase.from('tips_logg').upsert(rader.slice(i, i + 200), { onConflict: 'lank', ignoreDuplicates: true });
      if (error) return; // tabellen finns inte än: försök igen nästa session
    }
    sessionStorage.setItem('tips-sparade', '1');
    sparaHastar();
  } catch (e) {}
}

// Från Omgång: hämtar tipsen i bakgrunden och sparar dem, så att det sker även om Tips inte öppnas
export function sparaTipsIBakgrunden() {
  try { if (sessionStorage.getItem('tips-sparade')) return; } catch (e) { return; }
  setTimeout(() => { fetch('/api/tips').then((r) => r.json()).then((d) => sparaTips(d.tips)).catch(() => {}); }, 8000);
}

// Vilka hästar tipsen nämner och i vilken roll (spik, skräll, drag, emot), till tips_hastar.
// Bara häst, avdelning, roll och källa sparas, aldrig texten.
async function sparaHastar() {
  try {
    const d = await fetch('/api/tips/hastar').then((r) => r.json());
    const rader = d.rader || [];
    for (let i = 0; i < rader.length; i += 300) {
      const { error } = await supabase.from('tips_hastar').upsert(rader.slice(i, i + 300), { onConflict: 'lank,hast_kort', ignoreDuplicates: true });
      if (error) return;
    }
  } catch (e) {}
}

// Hämtar källornas arkiv sida för sida bakåt i tiden och sparar vilka hästar tipsen nämnde.
// steg(text) visar hur långt det har kommit. Slutar när arkivet tar slut eller är äldre än dagar.
export async function hamtaArkiv(steg, dagar = 240) {
  const grans = new Date(Date.now() - dagar * 864e5).toISOString();
  let totalt = 0;
  for (const [kalla, namn] of [['hurbra', 'Hurbra'], ['travpuls', 'Travpuls'], ['travcash', 'Travcash'], ['travtillsammans', 'TravTillsammans'], ['veckanstravsport', 'Veckans Travsport'], ['travnet', 'Travnet'], ['rekatochklart', 'Rekat & Klart'], ['minandel', 'Minandel']]) {
    for (let sida = 1; sida <= 150; sida++) {
      steg(`${namn}: sida ${sida} · ${totalt.toLocaleString('sv-SE')} tippade hästar hittills`);
      let d;
      try { d = await fetch(`/api/tips/historik?kalla=${kalla}&sida=${sida}`).then((r) => r.json()); } catch (e) { break; }
      if (d.fel || d.slut) break;
      if (d.tips?.length) await supabase.from('tips_logg').upsert(d.tips, { onConflict: 'lank', ignoreDuplicates: true });
      for (let i = 0; i < (d.rader || []).length; i += 300) {
        const { error } = await supabase.from('tips_hastar').upsert(d.rader.slice(i, i + 300), { onConflict: 'lank,hast_kort', ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      }
      totalt += (d.rader || []).length;
      if (d.aldsta && d.aldsta < grans) break;
    }
  }
  return totalt;
}
