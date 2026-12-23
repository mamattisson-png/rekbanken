// Sparar en omgångs anteckning (text, rank, procent) och uppdaterar rekarna från texten.
// Används av Ny rek och av rankningspanelen på Omgång.
//
// Rekarna skrivs inte om från början vid varje sparning. Bara det som faktiskt ändrats i texten
// sedan förra sparningen förs över. Det betyder att:
// - ändringar som gjorts direkt på hästkortet (kommentar, betyg, rank, resultat) ligger kvar,
// - en rek som tagits bort på hästkortet inte kommer tillbaka så länge texten om hästen är densamma,
// - resultat, spår och odds som fyllts i efteråt ligger kvar,
// - papperskorgen bara får det som verkligen tas bort.
import { supabase } from './supabase';
import { tolka, medRank } from './anteckning';
import { horseKey } from './rek';

const FALT = ['horse', 'race', 'comment', 'rating', 'rank', 'track', 'start_nr', 'spar', 'distans', 'startmetod'];
const TEXTFALT = ['comment', 'rating', 'rank']; // det han själv skriver om hästen
const norm = (v) => (v === '' || v === undefined ? null : v);
const lika = (a, b) => norm(a) === norm(b);

// En sparning i taget. Sparar man igen medan en sparning pågår väntar den nya på sin tur,
// så att två sparningar aldrig skriver rekar samtidigt (det kunde ge dubbla rekar).
let ko = Promise.resolve();
export function sparaAnteckning(args) {
  const p = ko.then(() => spara(args));
  ko = p.catch(() => {});
  return p;
}

async function spara({ spel, spelId, date, bana, text, rank, procent }) {
  const source = 'app:' + spelId;
  const { data: fore } = await supabase.from('anteckningar').select('text, meta').eq('game_id', spelId).maybeSingle();
  const { error: e1 } = await supabase.from('anteckningar').upsert(
    { game_id: spelId, race_date: date, track: bana || null, text, meta: { ...(fore?.meta || {}), rank, procent }, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,game_id' }
  );
  if (e1) return { error: 'Kunde inte spara: ' + e1.message };

  const per = (rader) => new Map(rader.map((r) => [horseKey(r.horse), r]));
  const nya = per(medRank(tolka(text, spel), rank, spel));
  const forra = fore ? per(medRank(tolka(fore.text || '', spel), fore.meta?.rank || {}, spel)) : null;

  const { data: rader, error: e2 } = await supabase.from('reks').select('id, horse_kort, ' + FALT.join(', ')).eq('source', source);
  if (e2) return { error: 'Anteckningen sparades men inte rekarna: ' + e2.message };
  const gamla = new Map(), dubbletter = [];
  for (const g of rader || []) (gamla.has(g.horse_kort) ? dubbletter.push(g.id) : gamla.set(g.horse_kort, g));

  const nyaRader = [], uppdateringar = [], bort = [...dubbletter];
  for (const [k, ny] of nya) {
    const g = gamla.get(k), f = forra?.get(k);
    if (g) {
      // Ett fält ändras bara om texten ändrats för just det fältet sedan förra sparningen.
      // Annars får värdet i databasen stå kvar (t.ex. en ändring från hästkortet).
      const u = {};
      for (const falt of FALT) {
        const andradIText = !f || !lika(f[falt], ny[falt]);
        if (andradIText && !lika(g[falt], ny[falt])) u[falt] = norm(ny[falt]);
      }
      if (Object.keys(u).length) uppdateringar.push({ id: g.id, u });
    } else {
      // Fanns hästen redan i förra sparningen men inte i databasen har reken tagits bort på hästkortet.
      // Den kommer bara tillbaka om han skriver något nytt om hästen.
      const borttagen = f && TEXTFALT.every((falt) => lika(f[falt], ny[falt]));
      if (!borttagen) {
        const { avd: _a, ...r } = ny;
        nyaRader.push({ ...r, race_date: date, source, result: null });
      }
    }
  }
  // Hästar som inte längre står i texten tas bort (till papperskorgen)
  for (const [k, g] of gamla) if (!nya.has(k) && (!forra || forra.has(k))) bort.push(g.id);

  if (bort.length) await supabase.from('reks').delete().in('id', bort);
  for (const { id, u } of uppdateringar) {
    const { error } = await supabase.from('reks').update(u).eq('id', id);
    if (error) return { error: 'Anteckningen sparades men inte alla rekar: ' + error.message };
  }
  if (nyaRader.length) {
    const { error } = await supabase.from('reks').insert(nyaRader);
    if (error) return { error: 'Anteckningen sparades men inte rekarna: ' + error.message };
  }
  return { antal: nya.size };
}
