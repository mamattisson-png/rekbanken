// Sparar en omgångs anteckning (text, rank, procent) och skapar om rekarna från texten.
// Används av Ny rek och av rankningspanelen på Omgång.
import { supabase } from './supabase';
import { tolka, medRank } from './anteckning';

export async function sparaAnteckning({ spel, spelId, date, bana, text, rank, procent }) {
  const source = 'app:' + spelId;
  const { data: fore } = await supabase.from('anteckningar').select('meta').eq('game_id', spelId).maybeSingle();
  const { error: e1 } = await supabase.from('anteckningar').upsert(
    { game_id: spelId, race_date: date, track: bana || null, text, meta: { ...(fore?.meta || {}), rank, procent }, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,game_id' }
  );
  if (e1) return { error: 'Kunde inte spara: ' + e1.message };
  const rader = medRank(tolka(text, spel), rank, spel);
  const { data: gamla } = await supabase.from('reks').select('horse_kort, result').eq('source', source);
  const res = Object.fromEntries((gamla || []).filter((g) => g.result).map((g) => [g.horse_kort, g.result]));
  await supabase.from('reks').delete().eq('source', source);
  const nya = rader.map(({ avd: _a, ...r }) => ({ ...r, race_date: date, source, result: null }));
  if (nya.length) {
    const { data: ins, error } = await supabase.from('reks').insert(nya).select('id, horse_kort');
    if (error) return { error: 'Anteckningen sparades men inte rekarna: ' + error.message };
    for (const x of ins || []) if (res[x.horse_kort]) await supabase.from('reks').update({ result: res[x.horse_kort] }).eq('id', x.id);
  }
  return { antal: nya.length };
}
