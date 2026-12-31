// Spelade system: sparas i omgångens anteckning (meta.spelade) när du laddar ner ATG-filen,
// och räknas mot resultaten för vinstgrafen.
import { supabase } from './supabase';

export async function sparaSpelat({ spelId, datum, bana, typ, pris, kostnad, rader, kuponger }) {
  const { data } = await supabase.from('anteckningar').select('meta').eq('game_id', spelId).maybeSingle();
  const meta = data?.meta || {};
  const nyckel = JSON.stringify(kuponger);
  // Samma system nedladdat igen ersätter det gamla, så det inte räknas två gånger
  const lista = (meta.spelade || []).filter((s) => JSON.stringify(s.kuponger) !== nyckel);
  lista.push({ tid: new Date().toISOString(), typ, pris, kostnad, rader, kuponger });
  const ny = { ...meta, spelade: lista.slice(-20) };
  if (data) return supabase.from('anteckningar').update({ meta: ny }).eq('game_id', spelId);
  return supabase.from('anteckningar').upsert({ game_id: spelId, race_date: datum, track: bana || null, text: '', meta: ny, updated_at: new Date().toISOString() }, { onConflict: 'user_id,game_id' });
}

export async function taBortSpelat(spelId, tid) {
  const { data } = await supabase.from('anteckningar').select('meta').eq('game_id', spelId).maybeSingle();
  if (!data) return;
  await supabase.from('anteckningar').update({ meta: { ...data.meta, spelade: (data.meta.spelade || []).filter((s) => s.tid !== tid) } }).eq('game_id', spelId);
}

// Antal rader med 0, 1, 2 ... fel för en kupong (en mängd hästar per avdelning) givet vinnarna
function felFordelning(kupong, vinnare) {
  let c = [1];
  kupong.forEach((m, i) => {
    const traff = m.includes(vinnare[i]) ? 1 : 0, miss = m.length - traff, ny = new Array(c.length + 1).fill(0);
    c.forEach((v, k) => { ny[k] += v * traff; ny[k + 1] += v * miss; });
    c = ny;
  });
  return c;
}

// { avgjort, basta (flest rätt), vinst (kr), perRatt: { '7': antal rader } }
export function raknaSystem(sys, spel) {
  const vinnare = (spel?.lopp || []).map((l) => l.hastar.find((h) => h.resultat === '1')?.nr ?? null);
  if (!vinnare.length || vinnare.some((v) => v == null) || !spel.utdelning) return { avgjort: false };
  const ben = vinnare.length, perRatt = {};
  for (const k of sys.kuponger) felFordelning(k, vinnare).forEach((n, fel) => { if (n) perRatt[ben - fel] = (perRatt[ben - fel] || 0) + n; });
  let vinst = 0, basta = 0;
  for (const [ratt, n] of Object.entries(perRatt)) { if (n && Number(ratt) > basta) basta = Number(ratt); vinst += n * (spel.utdelning[ratt]?.kr || 0); }
  return { avgjort: true, basta, vinst, perRatt };
}
