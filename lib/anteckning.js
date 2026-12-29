import { horseKey, bokstav, betygFor } from './rek';

const RE_RUBRIK = /^\s*(V\d{1,2}|GS75|DD|LD)\s*-\s*(\d+)\b/i;
const RE_HAST = /^\s*(\d{1,2})\s*[.)]\s*(.*)$/;
export const BETYG = ['Stark', 'Intressant', 'Neutral', 'Varning'];
const RE_TOKEN = new RegExp('^\\s*(?:\\[(' + BETYG.join('|') + '|A|B|C)\\]|\\[rank\\s*(\\d{1,2})\\]|(' + BETYG.join('|') + ')\\s*:)\\s*', 'i');
const ord = (b) => betygFor(bokstav(b)); // [A] -> Stark, [Neutral] -> Intressant

// Läser [Betyg] och [Rank N] i början av kommentaren
export function lasTokens(kommentar) {
  let betyg = null, rank = null, m;
  while ((m = kommentar.match(RE_TOKEN))) {
    const b = m[1] || m[3];
    if (b) betyg = ord(b);
    if (m[2]) rank = Number(m[2]);
    kommentar = kommentar.slice(m[0].length);
  }
  return { betyg, rank, kommentar: kommentar.trim() };
}

// Lägger in/byter [Betyg] eller [Rank N] direkt efter " - " på en hästrad
export function sattToken(rad, typ, varde) {
  const m = rad.match(/^(\s*\d{1,2}\s*[.)]\s*.*?\s[-–])(\s?)(.*)$/);
  if (!m) return null;
  const t = lasTokens(m[3]);
  if (typ === 'betyg') t.betyg = varde; else t.rank = varde || null;
  const tokens = [t.betyg && `[${bokstav(t.betyg)}]`, t.rank && `[Rank ${t.rank}]`].filter(Boolean).join(' ');
  return `${m[1]} ${tokens}${tokens ? ' ' : ''}${t.kommentar}`;
}

const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

// Färdig mall: alla avdelningar och hästar i ordning
const UNDERLAG = { light: 'Lätt bana', 'very light': 'Mycket lätt bana', good: 'God bana', normal: 'Normal bana', heavy: 'Tung bana', 'very heavy': 'Mycket tung bana', winter: 'Vinterbana', soft: 'Mjuk bana' };
const underlagText = (u) => (!u ? null : UNDERLAG[String(u).toLowerCase()] || String(u));

// Förstapriset ur pristexten, t.ex. "20000-10000-5000 DKK" -> "20 000 DKK"
function forstapris(pris) {
  const t = String(pris || '');
  const m = t.match(/^\s*(\d[\d.\s]*\d|\d)/);
  if (!m) return null;
  const tal = Number(m[1].replace(/[.\s]/g, ''));
  const valuta = (t.match(/\b(kr|SEK|DKK|NOK|EUR)\b/i) || [])[1] || 'kr';
  return tal ? `${tal.toLocaleString('sv-SE')} ${valuta}` : null;
}

// Det viktigaste ur villkoren, likadant för varje lopp: vilka som får starta, tillägg och spårtrappa.
// Körsvenskrav, hederspris, distans, startmetod och antal startande tas bort (hela texten finns under i på Omgång).
export function kortVillkor(text) {
  const meningar = String(text || '').replace(/\s+/g, ' ').trim().split(/(?<=\.)\s+(?=[A-ZÅÄÖ0-9])/);
  const ut = [];
  meningar.forEach((m, i) => {
    const t = m.trim();
    if (!t) return;
    if (/körsven|heders|prisplacerade|^\d+\s*m\.?$|^(auto|volt)start\.?$|startande\.?$/i.test(t)) return;
    if (/^spår efter/i.test(t)) { ut.push(t.split(/\s+där\s+|,/)[0].replace(/\.$/, '') + '.'); return; }
    if (i === 0 || /tillägg/i.test(t)) ut.push(t.replace(/\s+vunna\s+/gi, ' '));
  });
  return ut.join(' ');
}

// Loppets proposition under avdelningens rubrik: namn, förstapris, villkor och underlag
export function loppInfoRader(l) {
  const rader = [];
  const namn = l.namn && String(l.namn).trim();
  if (namn && namn !== l.titel) rader.push(namn);
  const fp = forstapris(l.pris);
  if (fp) rader.push('Pris: ' + fp);
  const kv = kortVillkor(l.villkor);
  if (kv) rader.push(kv);
  const u = underlagText(l.underlag);
  if (u) rader.push(u);
  return rader;
}
// Rader som propositionen har skrivit, nu eller i en tidigare form
const AR_INFO = (r, egna) => egna.includes(r) || /^(Loppet|Pris|Villkor): /.test(r) || /^\d+ startande( · .*)?$/.test(r);

export function mall(spel) {
  return spel.lopp.map((l) => {
    const info = [l.bana, l.loppNr && `Lopp ${l.loppNr}`, l.distans && `${l.distans} m`, l.startmetod, klock(l.start)].filter(Boolean).join(' · ');
    const hastar = l.hastar.map((h) => `${h.nr}. ${h.name}${h.struken ? ' (struken)' : ''} - `).join('\n');
    const extra = loppInfoRader(l);
    return `${l.titel} · ${info}\n${extra.length ? extra.join('\n') + '\n' : ''}\n${hastar}\n`;
  }).join('\n');
}

// Äldre dokument saknar propositionen: lägg in den under varje avdelningsrubrik, eller uppdatera den
export function medLoppInfo(text, spel) {
  const rader = String(text || '').split('\n');
  for (const l of [...(spel?.lopp || [])].reverse()) {
    const extra = loppInfoRader(l);
    const i = rader.findIndex((r) => r.startsWith(l.titel + ' ·') || r === l.titel);
    if (i < 0) continue;
    const tidigare = l.villkor ? [l.villkor, String(l.villkor).replace(/\s+vunna\s+/gi, ' ')] : [];
    let n = 0; while (i + 1 + n < rader.length && AR_INFO(rader[i + 1 + n], [...extra, ...tidigare])) n++;
    rader.splice(i + 1, n, ...extra);
  }
  return rader.join('\n');
}

// Tolkar rutan till rekar. Varje häst med text efter " - " blir en rek.
// Rader direkt under en häst (utan tom rad emellan) hör till hästen.
// Fri text i avdelningen läggs till hos de hästar den nämner.
export function tolka(text, spel) {
  const rekar = new Map();
  let lopp = null, senast = null;
  const loppText = new Map();

  const hastFor = (l, nr, rad) => {
    const h = l?.hastar.find((x) => x.nr === nr);
    if (h) return h;
    const namn = rad.split(/\s[-–]\s?/)[0].replace(/\(struken\)/i, '').trim();
    return namn ? { nr, name: namn, key: horseKey(namn) } : null;
  };

  for (const raw of text.split('\n')) {
    const rad = raw.trimEnd();
    const m = rad.match(RE_RUBRIK);
    if (m) {
      lopp = spel?.lopp.find((l) => l.avd === Number(m[2])) || { avd: Number(m[2]), titel: `${m[1].toUpperCase()}-${m[2]}`, hastar: [] };
      senast = null;
      continue;
    }
    if (!rad.trim()) { senast = null; continue; }
    const hm = rad.match(RE_HAST);
    if (hm && lopp) {
      const h = hastFor(lopp, Number(hm[1]), hm[2]);
      if (!h) continue;
      const delar = hm[2].split(/\s[-–](?:\s|$)/);
      const { betyg, rank, kommentar } = lasTokens(delar.slice(1).join(' - '));
      const k = lopp.avd + ':' + h.key;
      if (!rekar.has(k)) rekar.set(k, { lopp, h, delar: [] });
      if (betyg) rekar.get(k).betyg = betyg;
      if (rank) rekar.get(k).rank = rank;
      if (kommentar) rekar.get(k).delar.push(kommentar);
      senast = k;
      continue;
    }
    if (senast) { rekar.get(senast).delar.push(rad.trim()); continue; }
    if (lopp) loppText.set(lopp.avd, [...(loppText.get(lopp.avd) || []), rad.trim()]);
  }

  // Fri text i loppet -> hästar som nämns
  for (const [avd, rader] of loppText) {
    const l = spel?.lopp.find((x) => x.avd === avd);
    for (const h of l?.hastar || []) {
      const namnRx = new RegExp('\\b' + h.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      const nämnd = rader.filter((r) => namnRx.test(r));
      if (!nämnd.length) continue;
      const k = avd + ':' + h.key;
      if (!rekar.has(k)) rekar.set(k, { lopp: l, h, delar: [] });
      rekar.get(k).delar.unshift(...nämnd);
    }
  }

  const ut = [];
  for (const { lopp: l, h, delar, betyg, rank } of rekar.values()) {
    const comment = delar.join(' | ').trim();
    if (!comment && !betyg && !rank) continue;
    ut.push({
      avd: l.avd, horse: h.name, race: l.titel, comment, rating: betyg || null, rank: rank || null, tags: [],
      track: l.bana || null, start_nr: h.nr || null, spar: h.spar || null,
      distans: h.distans || l.distans || null, startmetod: l.startmetod || null
    });
  }
  return ut;
}

// Strukturerat läge: { [avd]: { not: '', hastar: { [nr]: { kommentar, betyg, rank } } } }
export function tillState(text, spel) {
  const st = {};
  for (const l of spel.lopp) st[l.avd] = { not: '', hastar: Object.fromEntries(l.hastar.map((h) => [h.nr, { kommentar: '', betyg: null, rank: null }])) };
  let avd = null, senast = null;
  for (const raw of (text || '').split('\n')) {
    const rad = raw.trimEnd();
    const m = rad.match(RE_RUBRIK);
    if (m) { avd = Number(m[2]); senast = null; continue; }
    if (!avd || !st[avd]) continue;
    if (!rad.trim()) { senast = null; continue; }
    const hm = rad.match(RE_HAST);
    if (hm && st[avd].hastar[Number(hm[1])]) {
      const nr = Number(hm[1]);
      const delar = hm[2].split(/\s[-–](?:\s|$)/);
      const t = lasTokens(delar.slice(1).join(' - '));
      st[avd].hastar[nr] = { kommentar: t.kommentar, betyg: t.betyg, rank: t.rank };
      senast = nr;
      continue;
    }
    if (senast) { const h = st[avd].hastar[senast]; h.kommentar = h.kommentar ? h.kommentar + '\n' + rad.trim() : rad.trim(); continue; }
    st[avd].not = st[avd].not ? st[avd].not + '\n' + rad.trim() : rad.trim();
  }
  return st;
}

export function tillText(st, spel) {
  return spel.lopp.map((l) => {
    const info = [l.bana, l.loppNr && `Lopp ${l.loppNr}`, l.distans && `${l.distans} m`, l.startmetod, klock(l.start)].filter(Boolean).join(' · ');
    const s = st[l.avd] || { not: '', hastar: {} };
    const hastar = l.hastar.map((h) => {
      const v = s.hastar[h.nr] || {};
      const tokens = [v.betyg && `[${bokstav(v.betyg)}]`, v.rank && `[Rank ${v.rank}]`].filter(Boolean).join(' ');
      const [forsta, ...resten] = (v.kommentar || '').split('\n');
      return `${h.nr}. ${h.name}${h.struken ? ' (struken)' : ''} - ${tokens}${tokens && forsta ? ' ' : ''}${forsta}` + (resten.length ? '\n' + resten.join('\n') : '');
    }).join('\n');
    return `${l.titel} · ${info}\n\n${hastar}\n` + (s.not.trim() ? `\n${s.not.trim()}\n` : '');
  }).join('\n');
}

// Byter bedömning/rank på hästraden nr i avdelning avd, i hela texten
export function andraIText(text, avd, nr, typ, varde) {
  const rader = text.split('\n');
  let aktuell = null;
  for (let i = 0; i < rader.length; i++) {
    const m = rader[i].match(RE_RUBRIK);
    if (m) { aktuell = Number(m[2]); continue; }
    if (aktuell !== avd) continue;
    const hm = rader[i].match(RE_HAST);
    if (hm && Number(hm[1]) === nr) {
      const ny = sattToken(/\s[-–](\s|$)/.test(rader[i]) ? rader[i] : rader[i] + ' - ', typ, varde);
      if (ny !== null) rader[i] = ny;
      return rader.join('\n');
    }
  }
  return text;
}

// Vilken avdelning markören står i
export function avdVid(text, pos) {
  const fore = text.slice(0, pos).split('\n');
  for (let i = fore.length - 1; i >= 0; i--) {
    const m = fore[i].match(RE_RUBRIK);
    if (m) return Number(m[2]);
  }
  return 1;
}

// Märker "(struken)" på hästraderna enligt ATG:s senaste startlista (och tar bort märket om strykningen ångrats)
export function markeraStrukna(text, spel) {
  const rader = text.split('\n');
  let avd = null;
  for (let i = 0; i < rader.length; i++) {
    const m = rader[i].match(RE_RUBRIK);
    if (m) { avd = Number(m[2]); continue; }
    const hm = rader[i].match(RE_HAST);
    if (!hm || !avd) continue;
    const h = spel.lopp.find((l) => l.avd === avd)?.hastar.find((x) => x.nr === Number(hm[1]));
    if (!h) continue;
    const har = /\(struken\)/i.test(rader[i]);
    if (h.struken && !har) {
      rader[i] = rader[i].replace(/^(\s*\d{1,2}\s*[.)]\s*)(.*?)(\s[-–](?:\s|$)|$)/, (_, a, b, c) => `${a}${b.trimEnd()} (struken)${c}`);
    } else if (!h.struken && har) {
      rader[i] = rader[i].replace(/\s*\(struken\)/i, '');
    }
  }
  return rader.join('\n');
}

// Plockar ut [Rank N] ur texten -> { text, rank: { 'avd:nr': N } }
export function plockaRank(text) {
  const rader = text.split('\n');
  const rank = {};
  let avd = null;
  for (let i = 0; i < rader.length; i++) {
    const m = rader[i].match(RE_RUBRIK);
    if (m) { avd = Number(m[2]); continue; }
    const hm = rader[i].match(RE_HAST);
    if (!hm || !avd) continue;
    const rm = rader[i].match(/\s*\[rank\s*(\d{1,2})\]/i);
    if (rm) { rank[avd + ':' + Number(hm[1])] = Number(rm[1]); rader[i] = rader[i].replace(rm[0], ''); }
  }
  return { text: rader.join('\n'), rank };
}

// Lägger på rank från panelen; hästar med bara rank blir också rekar
export function medRank(rows, rank, spel) {
  const ut = rows.map((r) => ({ ...r, rank: rank[r.avd + ':' + r.start_nr] || r.rank || null }));
  for (const [k, v] of Object.entries(rank || {})) {
    if (!v) continue;
    const [avd, nr] = k.split(':').map(Number);
    if (ut.some((r) => r.avd === avd && r.start_nr === nr)) continue;
    const l = spel.lopp.find((x) => x.avd === avd);
    const h = l?.hastar.find((x) => x.nr === nr);
    if (!h) continue;
    ut.push({ avd, horse: h.name, race: l.titel, comment: '', rating: null, rank: v, tags: [],
      track: l.bana || null, start_nr: h.nr, spar: h.spar || null, distans: h.distans || l.distans || null, startmetod: l.startmetod || null });
  }
  return ut;
}

// Rank är en ordning inom avdelningen: varje rank finns en gång.
// Ny rank på en häst knuffar de andra ett steg (en ny Rank 1 gör förra 1:an till 2:a osv.),
// och tas en rank bort flyttar de under upp ett steg. Över 15 faller ranken bort.
export function flyttaRank(rank, avd, nr, ny) {
  const pre = avd + ':';
  const ut = { ...rank };
  const egen = pre + nr;
  const gammal = ut[egen] || null;
  ny = ny || null;
  if (gammal === ny) return ut;
  for (const [k, v] of Object.entries(ut)) {
    if (!k.startsWith(pre) || k === egen || !v) continue;
    let r = v;
    if (gammal && ny) {
      if (ny < gammal && v >= ny && v < gammal) r = v + 1;
      if (ny > gammal && v > gammal && v <= ny) r = v - 1;
    } else if (ny) {
      if (v >= ny) r = v + 1;
    } else if (gammal) {
      if (v > gammal) r = v - 1;
    }
    if (r > 15) delete ut[k]; else ut[k] = r;
  }
  if (ny) ut[egen] = ny; else delete ut[egen];
  return ut;
}

// Rankningen i en avdelning: hästar i grupp A först, sedan B, sedan C. Inom gruppen efter rank, sedan nummer.
// Platsen i listan är hästens rank.
const GI = { A: 0, B: 1, C: 2 };
export function rankOrdning(lopp, st, rank) {
  if (!lopp || !st) return [];
  const s = st[lopp.avd]?.hastar || {};
  return lopp.hastar
    .map((h) => ({ h, g: bokstav(s[h.nr]?.betyg), r: rank[lopp.avd + ':' + h.nr] }))
    .filter((o) => o.g)
    .sort((a, b) => (GI[a.g] - GI[b.g]) || ((a.r ?? 99) - (b.r ?? 99)) || (a.h.nr - b.h.nr));
}

// Flyttar häst nr till grupp g (null = ej rankad), före häst foreNr eller sist i gruppen.
// Ger den nya ordningen [{ nr, g }].
export function placeraIOrdning(ordning, nr, g, foreNr) {
  const lista = ordning.filter((o) => o.h.nr !== nr).map((o) => ({ nr: o.h.nr, g: o.g }));
  if (!g) return lista;
  let i = foreNr != null ? lista.findIndex((o) => o.nr === foreNr && o.g === g) : -1;
  if (i < 0) { i = lista.findIndex((o) => GI[o.g] > GI[g]); if (i < 0) i = lista.length; }
  lista.splice(i, 0, { nr, g });
  return lista;
}
