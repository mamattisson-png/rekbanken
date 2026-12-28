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
      const { error } = await supabase.from('tips_logg').upsert(rader.slice(i, i + 200), { onConflict: 'user_id,lank', ignoreDuplicates: true });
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
      const { error } = await supabase.from('tips_hastar').upsert(rader.slice(i, i + 300), { onConflict: 'user_id,lank,hast_kort' });
      if (error) return;
    }
  } catch (e) {}
}
