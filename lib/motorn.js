// Facit för analysen, omgång för omgång. Bygger på motor_omgang (sparas av cron-jobbet före start, se supabase/motorn.sql).
import { supabase } from './supabase';
import { skrallKorr } from './reducera';
import { arVardespel } from './modell';

export const RADPRIS = { V86: 0.25, V85: 0.5, V75: 0.5, GS75: 1, V65: 1, V64: 1, V5: 1, V4: 2 };
export const BUDGETAR = [100, 500];

// Samma urval som Bygg system "Efter budget": den häst som ökar systemets chans mest per krona läggs till tills budgeten är slut
function bygg(avd, rader, vikt) {
  const legs = avd.map((a) => {
    const w = a.nr.map((nr, i) => ({ nr, w: vikt(a, i) })).filter((x) => x.w != null).sort((p, q) => q.w - p.w);
    return { w, n: 1 };
  });
  let r = 1;
  for (;;) {
    let bast = null, g = -1;
    for (const L of legs) {
      const n = L.n; if (n >= L.w.length || (r / n) * (n + 1) > rader) continue;
      const S = L.w.slice(0, n).reduce((t, x) => t + x.w, 0);
      const v = Math.log((S + L.w[n].w) / S) / Math.log((n + 1) / n);
      if (v > g) { g = v; bast = L; }
    }
    if (!bast) break;
    r = (r / bast.n) * (bast.n + 1); bast.n++;
  }
  return { rader: r, val: legs.map((L) => L.w.slice(0, L.n).map((x) => x.nr)) };
}

const ANALYS = (a, i) => Math.max(0.001, a.chans[i]);
const VARDE = (a, i) => {
  const c = a.chans[i] * 100, v = Number(a.vp[i]);
  if (!v) return c;
  if (v > 1.5 * c) return null;
  return c * Math.pow(skrallKorr(c) / v, 0.35);
};

// Hur ett system hade gått: antal rätt för bästa raden, rader per vinstnivå och utdelningen
function utfall(avd, vinnare, sys, utd, pris) {
  let poly = [1];
  avd.forEach((a, i) => {
    const val = sys.val[i], hit = val.includes(vinnare[a.avd]);
    const rat = hit ? 1 : 0, fel = val.length - rat;
    const ny = new Array(poly.length + 1).fill(0);
    poly.forEach((c, j) => { ny[j] += c * rat; ny[j + 1] += c * fel; });
    poly = ny;
  });
  const n = avd.length;
  const basta = n - poly.findIndex((c) => c > 0);
  let tillbaka = 0;
  poly.forEach((antal, fel) => { const u = utd?.[String(n - fel)]; if (antal && u?.kr) tillbaka += antal * u.kr; });
  return { basta, n, kostnad: Math.round(sys.rader * pris * 100) / 100, tillbaka: Math.round(tillbaka * 100) / 100, form: sys.val.map((v) => v.length).join('×') };
}

export function raknaOmgang(o) {
  const avd = Object.entries(o.avdelningar || {}).map(([k, v]) => ({ avd: Number(k), ...v })).sort((a, b) => a.avd - b.avd);
  const antal = Number(o.game_id.match(/^V(\d)/)?.[1]) || null;
  const komplett = o.klar && o.vinnare && (!antal || avd.length === Object.keys(o.vinnare).length);
  const perAvd = avd.map((a) => {
    const v = o.vinnare?.[a.avd];
    const ord = (arr) => [...arr.keys()].sort((x, y) => (Number(arr[y]) || 0) - (Number(arr[x]) || 0));
    const i = a.nr.indexOf(v);
    return { avd: a.avd, vinnare: v ?? null, rankA: i >= 0 ? ord(a.chans).indexOf(i) + 1 : null, rankV: i >= 0 ? ord(a.vp).indexOf(i) + 1 : null, chans: i >= 0 ? a.chans[i] : null, vp: i >= 0 ? a.vp[i] : null };
  });
  const vard = [];
  for (const a of avd) a.nr.forEach((nr, i) => { if (arVardespel(a.chans[i], a.odds[i])) vard.push({ avd: a.avd, nr, odds: a.odds[i], vann: o.vinnare?.[a.avd] === nr }); });
  const pris = RADPRIS[o.spel] || 1;
  const system = komplett && avd.length === Object.keys(o.vinnare).length ? BUDGETAR.map((kr) => ({
    kr,
    analys: utfall(avd, o.vinnare, bygg(avd, Math.floor(kr / pris), ANALYS), o.utdelning, pris),
    varde: utfall(avd, o.vinnare, bygg(avd, Math.floor(kr / pris), VARDE), o.utdelning, pris),
  })) : null;
  return { ...o, avd, komplett, perAvd, vard, system };
}

export async function hamtaMotorn() {
  const { data, error } = await supabase.from('motor_omgang').select('*').order('datum', { ascending: false }).limit(400);
  if (error) return { fel: error.message };
  return { omgangar: (data || []).map(raknaOmgang) };
}
