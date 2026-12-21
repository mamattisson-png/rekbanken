import { GRUPPER, GRUPP_NAMN, bokstav } from './rek';
// Träffsäkerhet: hur det gick för hästarna han rekat, per rank och bedömning.
import { supabase } from './supabase';

export async function hamtaEgnaRekar() {
  const rader = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from('reks')
      .select('rating, rank, result, track, race, race_date, forfattare, odds')
      .is('forfattare', null).not('result', 'is', null).range(from, from + 999);
    rader.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rader.filter((r) => r.result && r.result !== 'struken');
}

const plats = (r) => (/^\d+$/.test(r.result) ? Number(r.result) : null);
export const spelform = (race) => (race || '').match(/^(V\d{1,2}|GS75|DD|LD)/i)?.[1]?.toUpperCase() || 'Övrigt';

function summera(lista) {
  const n = lista.length;
  const vinst = lista.filter((r) => plats(r) === 1).length;
  const topp3 = lista.filter((r) => plats(r) && plats(r) <= 3).length;
  // Vad 10 kr på vinnare på varje häst hade gett tillbaka (kräver slutodds)
  const medOdds = lista.filter((r) => r.odds);
  const ater = medOdds.reduce((s, r) => s + (plats(r) === 1 ? r.odds * 10 : 0), 0);
  return {
    n, vinst, topp3,
    vinstPct: n ? (vinst / n) * 100 : 0,
    topp3Pct: n ? (topp3 / n) * 100 : 0,
    roi: medOdds.length >= 10 ? (ater / (medOdds.length * 10)) * 100 : null
  };
}

export function rakna(rader, { period = 'allt', bana = '', spel = '' } = {}) {
  const gräns = { '3m': 92, '12m': 365 }[period];
  const fran = gräns ? new Date(Date.now() - gräns * 864e5).toISOString().slice(0, 10) : null;
  const urval = rader.filter((r) => (!fran || (r.race_date && r.race_date >= fran)) && (!bana || r.track === bana) && (!spel || spelform(r.race) === spel));
  return {
    alla: summera(urval),
    rank: [1, 2, 3, 4, 5].map((k) => ({ rubrik: `Rank ${k}`, ...summera(urval.filter((r) => r.rank === k)) })),
    betyg: GRUPPER.map((g) => ({ rubrik: `${g} · ${GRUPP_NAMN[g]}`, ...summera(urval.filter((r) => bokstav(r.rating) === g)) })),
    banor: [...new Set(rader.map((r) => r.track).filter(Boolean))].sort(),
    spelformer: [...new Set(rader.map((r) => spelform(r.race)))].sort()
  };
}

export const pct = (x) => Math.round(x) + ' %';
