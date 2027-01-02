// Bedömningar för en hel omgång: räknas fram för varje häst och sparas före start,
// och resultatet fylls i efter loppet. Bygger bara på travdatabasen och ATG, aldrig på egna rekar.
import { supabase } from './supabase';
import { analysera } from './forutsattningar';
import { bedom, iLoppet, sparaILoppet } from './bedomning';
import { horseKey } from './rek';
import { chanserILoppet, forklaringILoppet, nivaFranChans, arVardespel, TIDIGT_MS, benterBlendLopp, edge, kellyInsats } from './modell';
import { LAGEN } from './bedomning';

const KOLUMNER = 'race_id, hast_kort, datum, bana, kusk, tranare, startmetod, distans, spar, tillagg, underlag, skor, vagn, plats, res, galopp, klass_max, odds, struken, km_tid, prispengar';
const arSedan = () => new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
const minne = new Map();
async function starterFor(kort) {
  const nyckel = kort.slice().sort().join('|');
  if (minne.has(nyckel)) return minne.get(nyckel);
  const ut = new Map();
  for (let i = 0; i < kort.length; i += 20) {
    // Bara kolumnerna som bedömningen behöver, och bara senaste året: mycket mindre att hämta
    let { data, error } = await supabase.from('trav_starter').select(KOLUMNER).in('hast_kort', kort.slice(i, i + 20)).eq('struken', false).gte('datum', arSedan()).order('datum', { ascending: false }).limit(1000);
    if (error) ({ data } = await supabase.from('trav_starter').select('*').in('hast_kort', kort.slice(i, i + 20)).eq('struken', false).order('datum', { ascending: false }).limit(1000));
    for (const r of data || []) { if (!r.res) continue; if (!ut.has(r.hast_kort)) ut.set(r.hast_kort, []); ut.get(r.hast_kort).push(r); }
  }
  minne.set(nyckel, ut);
  return ut;
}

export function idagFor(spel, l, h, datum) {
  return { datum, spel: spel.typ, avd: l.titel, bana: l.bana, start: l.start, distans: h.distans || l.distans, startmetod: l.startmetod, nr: h.nr, spar: h.spar, sparLottat: h.sparLottat ?? null,
    tillagg: h.tillagg || null, kusk: h.kusk, tranare: h.tranare, skor: h.skor, vagn: h.vagn, underlag: l.underlag, klass_max: l.klass_max, odds: h.odds, spelprocent: h.spelprocent, alder: h.info?.alder ?? null };
}

// { 'avd:nr': bedömning } för alla hästar som inte är strukna
export async function bedomOmgang(spel, datum) {
  const hastar = spel.lopp.flatMap((l) => l.hastar.filter((h) => !h.struken).map((h) => ({ l, h, kort: horseKey(h.name) })));
  const starter = await starterFor([...new Set(hastar.map((x) => x.kort))]);
  const ut = {};
  for (const { l, h, kort } of hastar) {
    const idag = idagFor(spel, l, h, datum);
    const a = analysera(starter.get(kort) || [], idag);
    const b = a ? bedom({ a, idag, namn: h.name }) : null;
    const sen = (starter.get(kort) || []).filter((x) => x.datum < datum).sort((x, y) => String(y.datum).localeCompare(String(x.datum))).slice(0, 5)
      .map((x) => ({ datum: x.datum, bana: x.bana, plats: x.plats, res: x.res, galopp: x.galopp, odds: x.odds, kusk: x.kusk, distans: x.distans, startmetod: x.startmetod, spar: x.spar, tillagg: x.tillagg }));
    if (b) ut[l.avd + ':' + h.nr] = { ...b, spelprocent: h.spelprocent ?? b.spelprocent, hast: h.name, kort, senaste: sen };
    else if (sen.length) ut[l.avd + ':' + h.nr] = { hast: h.name, kort, senaste: sen };
  }
  // Modellen: varje hästs vinstchans i loppet, från hästens egna starter och oddset.
  // Poängen och läget kommer från modellen; texten och för/emot från genomgången ovan.
  for (const l of spel.lopp) {
    const kvar = hastar.filter((x) => x.l === l);
    const indata = kvar.map(({ h, kort }) => ({
      hist: (starter.get(kort) || []).filter((x) => x.datum < datum).sort((a, b) => String(b.datum).localeCompare(String(a.datum))),
      idag: idagFor(spel, l, h, datum), odds: h.odds
    }));
    const ch = chanserILoppet(indata);
    const fk = ch ? forklaringILoppet(indata) : null;
    if (!ch) continue;
    // Benter-blend: 65 % modell, 35 % marknad
    const oddsLista = kvar.map(({ h }) => Number(h.odds) || 0);
    const blandade = benterBlendLopp(ch.map(c => c.chans), oddsLista, 0.65);
    kvar.forEach(({ h, kort }, i) => {
      const k = l.avd + ':' + h.nr;
      const poang = ch[i].poang;
      const chans = blandade[i];
      const niva = nivaFranChans(chans);
      const e = edge(chans, Number(h.odds));
      const kelly = kellyInsats(chans, Number(h.odds));
      const m = { poang: Math.round(poang * 1000) / 1000, chans, edge: e != null ? Math.round(e * 1000) / 1000 : null, kelly: kelly > 0 ? Math.round(kelly * 10000) / 10000 : null, skal: fk?.[i] || null, nivaFri: niva, niva, ord: LAGEN[niva], vardespel: arVardespel(chans, h.odds), tidigt: !!l.start && new Date(l.start).getTime() - Date.now() > TIDIGT_MS, odds: h.odds, spelprocent: h.spelprocent ?? null };
      if (ut[k]?.text) Object.assign(ut[k], m);
      else ut[k] = { ...(ut[k] || { hast: h.name, kort, senaste: [] }), ...m, delar: {}, forL: [], emotL: [], neutral: [],
        text: `${h.name} har för få starter i travdatabasen för en egen genomgång. Chansen bygger främst på oddset.` };
    });
  }
  // Hästarna i varje lopp jämförs med varandra
  for (const l of spel.lopp) {
    const res = iLoppet(l.hastar.map((h) => ut[l.avd + ':' + h.nr]).filter((b) => b?.poang != null));
    for (const [b, r] of res) { Object.assign(b, r); sparaILoppet(b.kort, datum, { ...r, chans: b.chans ?? null, vardespel: !!b.vardespel, tidigt: !!b.tidigt, skal: b.skal || null }); }
  }
  return ut;
}

// Sparar bedömningen för lopp som inte har startat, och resultatet för lopp som är körda
export async function sparaBedomningar(spel, datum, bed) {
  const nu = Date.now();
  const rader = [];
  for (const l of spel.lopp) {
    if (l.start && new Date(l.start).getTime() <= nu) continue;
    for (const h of l.hastar) {
      const b = bed[l.avd + ':' + h.nr];
      if (!b || h.struken) continue;
      rader.push({ game_id: spel.id, avd: l.avd, nr: h.nr, hast: h.name, hast_kort: b.kort, datum, start: l.start || null, niva: b.niva, poang: b.poang, delar: { ...(b.delar || {}), chans: b.chans ?? null, vardespel: !!b.vardespel },
        odds: h.odds ?? null, spelprocent: h.spelprocent ?? null, spel: spel.typ, uppdaterad: new Date().toISOString() });
    }
  }
  if (rader.length) await supabase.from('bedomningar').upsert(rader, { onConflict: 'user_id,game_id,avd,nr' });
  // Resultat för körda lopp, en gång per lopp och session
  for (const l of spel.lopp) {
    if (!l.hastar.some((h) => /^\d+$/.test(h.resultat || ''))) continue;
    const flagga = 'bed-res:' + spel.id + ':' + l.avd;
    try { if (sessionStorage.getItem(flagga)) continue; } catch (e) {}
    for (const h of l.hastar) {
      if (!h.resultat) continue;
      await supabase.from('bedomningar').update({ resultat: String(h.resultat) }).eq('game_id', spel.id).eq('avd', l.avd).eq('nr', h.nr).is('resultat', null);
    }
    try { sessionStorage.setItem(flagga, '1'); } catch (e) {}
  }
}

// Facit: hur ofta varje läge blev vinst och topp 3, och hur skrällarmen gick
export async function bedomningFacit() {
  const { data, error } = await supabase.from('bedomningar').select('game_id, avd, datum, niva, poang, odds, spelprocent, resultat, delar').not('resultat', 'is', null).limit(20000);
  if (error) return { fel: true };
  // Läget räknas om med jämförelsen i loppet, så även äldre sparade lopp följer samma regler
  const rader = [];
  const lopp = new Map();
  for (const r of data || []) { const k = r.game_id + ':' + r.avd; if (!lopp.has(k)) lopp.set(k, []); lopp.get(k).push(r); }
  for (const m of lopp.values()) for (const [r, x] of iLoppet(m.map((r) => ({ ...r, nivaFri: r.niva })))) rader.push({ ...r, niva: x.niva, plats: x.plats, vardespel: !!r.delar?.vardespel });
  const nivaer = [0, 1, 2, 3, 4].map((n) => {
    const m = rader.filter((r) => r.niva === n);
    const vinst = m.filter((r) => r.resultat === '1').length, t3 = m.filter((r) => ['1', '2', '3'].includes(r.resultat)).length;
    return { niva: n, antal: m.length, vinst, topp3: t3 };
  });
  // Värdespel och statistisk vinnare: hur många, hur många vann och vad 1 kr på var och en hade gett
  const grupp = (m) => {
    const v = m.filter((r) => r.resultat === '1');
    return { antal: m.length, vinst: v.length, topp3: m.filter((r) => ['1', '2', '3'].includes(r.resultat)).length,
      aterbetalning: m.length ? v.reduce((t, r) => t + (Number(r.odds) || 0), 0) / m.length : null };
  };
  const datum = (data || []).map((r) => r.datum).filter(Boolean).sort();
  return { antal: rader.length, lopp: lopp.size, fran: datum[0] || null, till: datum[datum.length - 1] || null, nivaer, vardespel: grupp(rader.filter((r) => r.vardespel)), vinnare: grupp(rader.filter((r) => r.plats === 1)) };
}
