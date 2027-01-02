import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { spelForDatum, hamtaSpel } from '@/lib/atg';
import { chanserILoppet, arVardespel } from '@/lib/modell';
import { horseKey } from '@/lib/rek';
import { VAPID_PUBLIK } from '@/lib/pushNyckel';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/cron/notiser  (körs var femte minut av Supabase pg_cron, se supabase/notiser.sql)
// Sparar också odds och V-procent före start i odds_logg (se supabase/oddslogg.sql).
// Räknar om analysen med dagens odds för lopp som startar om ungefär 10, 15, 30 eller 60 minuter (det användaren valt),
// och skickar en notis för varje lopp där ett värdespel fortfarande håller. Samma lopp skickas bara en gång per enhet.
const ORDNING = ['V86', 'V85', 'V75', 'GS75', 'V65', 'V64', 'V5', 'V4', 'V3', 'DD', 'LD'];
const rang = (typ) => { const i = ORDNING.indexOf(typ); return i < 0 ? 99 : i; };
const kr = (x) => Number(x).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const idagFor = (spel, l, h, datum) => ({ datum, spel: spel.typ, avd: l.titel, bana: l.bana, start: l.start, distans: h.distans || l.distans, startmetod: l.startmetod, nr: h.nr, spar: h.spar, sparLottat: h.sparLottat ?? null,
  tillagg: h.tillagg || null, kusk: h.kusk, tranare: h.tranare, skor: h.skor, vagn: h.vagn, underlag: l.underlag, klass_max: l.klass_max, odds: h.odds, spelprocent: h.spelprocent, alder: h.info?.alder ?? null });

export async function GET(req) {
  const hemlig = process.env.CRON_SECRET, privat = process.env.VAPID_PRIVATE_KEY;
  if (!hemlig || req.headers.get('authorization') !== `Bearer ${hemlig}`) return Response.json({ error: 'ej behörig' }, { status: 401 });
  if (!privat) return Response.json({ error: 'VAPID_PRIVATE_KEY saknas i Vercel' }, { status: 500 });
  webpush.setVapidDetails('mailto:ma.mattisson@gmail.com', VAPID_PUBLIK, privat);
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const ut = { lopp: 0, notiser: 0, fel: [] };

  const nu = Date.now();
  const kvarMin = (start) => (new Date(start).getTime() - nu) / 60000;
  const datum = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  let lista = [];
  try { lista = (await spelForDatum(datum)).filter((s) => s.id).sort((a, b) => rang(a.typ) - rang(b.typ)); } catch (e) { return Response.json({ error: 'ATG: ' + e.message }, { status: 502 }); }
  const spelen = [];
  for (const s of lista) { try { spelen.push(await hamtaSpel(s.id)); } catch (e) { ut.fel.push(s.id + ': ' + e.message); } }

  // Oddslogg: vinnarodds och V-procent 60, 30, 15 och 5 minuter före start (svenska lopp, varje lopp en gång, i det största spelet)
  const loggSett = new Set(), logg = [];
  for (const spel of spelen) for (const l of spel.lopp || []) {
    const k = l.bana + '|' + l.start;
    if (!l.start || loggSett.has(k) || l.land !== 'SE') continue;
    loggSett.add(k);
    const kvar = kvarMin(l.start);
    const m = [60, 30, 15, 5].find((x) => kvar <= x && kvar > x - 5);
    if (!m) continue;
    const h = l.hastar.filter((x) => !x.struken);
    logg.push({ lopp: `${datum}_${l.bana}_${l.loppNr}`, minuter: m, datum, bana: l.bana, lopp_nr: l.loppNr, spel: spel.typ, nr: h.map((x) => x.nr),
      odds: h.map((x) => (Number(x.odds) > 0 ? Math.round(Number(x.odds) * 100) : null)), vp: h.map((x) => (Number(x.spelprocent) >= 0 && x.spelprocent != null ? Math.round(Number(x.spelprocent) * 100) : null)) });
  }
  if (logg.length) { const { data: n, error } = await db.rpc('cron_odds_spara', { p_nyckel: hemlig, p_rader: logg }); if (error) ut.fel.push('oddslogg: ' + error.message); else ut.oddslogg = n; }

  // Facit för analysen: i V-spelen sparas varje avdelnings chans, odds och V-procent cirka 5 minuter före start,
  // och vinnare och utdelning när omgången är avgjord (supabase/motorn.sql). Läses av Analys → Facit.
  try {
    const V_SPEL = ['V86', 'V85', 'V75', 'GS75', 'V65', 'V64', 'V5', 'V4'];
    const vspel = spelen.filter((s) => V_SPEL.includes(s.typ) && (s.lopp || []).every((l) => l.land === 'SE'));
    const nara = [];
    for (const spel of vspel) for (const l of spel.lopp) { const k = l.start ? kvarMin(l.start) : null; if (k != null && k <= 7 && k > 0) nara.push({ spel, l }); }
    if (nara.length) {
      const kortM = [...new Set(nara.flatMap(({ l }) => l.hastar.filter((h) => !h.struken).map((h) => horseKey(h.name))))];
      const franM = new Date(nu - 400 * 864e5).toISOString().slice(0, 10);
      const st = new Map();
      for (let i = 0; i < kortM.length; i += 150) {
        const { data } = await db.rpc('cron_starter', { p_nyckel: hemlig, p_kort: kortM.slice(i, i + 150), p_fran: franM });
        for (const r of data || []) { if (!st.has(r.hast_kort)) st.set(r.hast_kort, []); st.get(r.hast_kort).push(r); }
      }
      for (const { spel, l } of nara) {
        const kvar = l.hastar.filter((h) => !h.struken);
        const ch = chanserILoppet(kvar.map((h) => ({ hist: (st.get(horseKey(h.name)) || []).filter((x) => x.datum < datum).sort((a, b) => String(b.datum).localeCompare(String(a.datum))), idag: idagFor(spel, l, h, datum), odds: h.odds })));
        if (!ch) continue;
        const data = { nr: kvar.map((h) => h.nr), chans: ch.map((c) => Math.round(c.chans * 10000) / 10000), odds: kvar.map((h) => Number(h.odds) || null), vp: kvar.map((h) => (h.spelprocent != null ? Number(h.spelprocent) : null)) };
        const { error } = await db.rpc('cron_motor_avd', { p_nyckel: hemlig, p_game: spel.id, p_spel: spel.typ, p_datum: datum, p_bana: l.bana, p_avd: l.avd, p_data: data });
        if (error) { ut.fel.push('motor: ' + error.message); break; }
        ut.motor = (ut.motor || 0) + 1;
      }
    }
    for (const spel of vspel) {
      if (!spel.utdelning || !spel.lopp.length) continue;
      const vinnare = {};
      for (const l of spel.lopp) { const v = l.hastar.find((h) => String(h.resultat) === '1'); if (v) vinnare[l.avd] = v.nr; }
      if (Object.keys(vinnare).length !== spel.lopp.length) continue;
      await db.rpc('cron_motor_klar', { p_nyckel: hemlig, p_game: spel.id, p_vinnare: vinnare, p_utdelning: spel.utdelning });
    }
  } catch (e) { ut.fel.push('motor: ' + e.message); }

  // Värm upp tipsen för idag och i morgon i Vercels cache, så att Experter laddar direkt för användarna
  try {
    const bas = new URL(req.url).origin;
    const imorgon = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
    if (new Date().getMinutes() % 15 < 5) await Promise.all([datum, imorgon].map((d) => fetch(`${bas}/api/tips/hastar?date=${d}`, { signal: AbortSignal.timeout(25000) }).catch(() => {})));
  } catch {}
  const { data: enheter, error: e1 } = await db.rpc('cron_push_lista', { p_nyckel: hemlig });
  if (e1) return Response.json({ error: e1.message }, { status: 500 });
  if (!enheter?.length) return Response.json({ ...ut, enheter: 0 });
  const grupper = [...new Set(enheter.map((x) => x.minuter))];
  // Ett lopp är aktuellt för en enhet när det är högst M minuter och mer än M−6 minuter kvar (kontrollen går var femte minut)
  const traff = (start) => grupper.filter((m) => { const k = kvarMin(start); return k <= m && k > m - 6; });

  // Hitta aktuella lopp, varje lopp en gång (i det största spelet)
  const sett = new Set(), aktuella = [];
  for (const spel of spelen) {
    for (const l of spel.lopp || []) {
      const k = l.bana + '|' + l.start;
      if (!l.start || sett.has(k)) continue;
      sett.add(k);
      const m = traff(l.start);
      if (m.length) aktuella.push({ spel, l, grupper: m });
    }
  }
  if (!aktuella.length) return Response.json({ ...ut, enheter: enheter.length });

  // Hästarnas starter från travdatabasen, senaste 400 dagarna
  const kort = [...new Set(aktuella.flatMap(({ l }) => l.hastar.filter((h) => !h.struken).map((h) => horseKey(h.name))))];
  const fran = new Date(nu - 400 * 864e5).toISOString().slice(0, 10);
  const starter = new Map();
  for (let i = 0; i < kort.length; i += 150) {
    const { data, error } = await db.rpc('cron_starter', { p_nyckel: hemlig, p_kort: kort.slice(i, i + 150), p_fran: fran });
    if (error) { ut.fel.push('starter: ' + error.message); continue; }
    for (const r of data || []) { if (!starter.has(r.hast_kort)) starter.set(r.hast_kort, []); starter.get(r.hast_kort).push(r); }
  }

  for (const { spel, l, grupper: g } of aktuella) {
    ut.lopp++;
    const kvar = l.hastar.filter((h) => !h.struken);
    const indata = kvar.map((h) => ({
      hist: (starter.get(horseKey(h.name)) || []).filter((x) => x.datum < datum).sort((a, b) => String(b.datum).localeCompare(String(a.datum))),
      idag: idagFor(spel, l, h, datum), odds: h.odds
    }));
    const ch = chanserILoppet(indata); // null om oddsen saknas eller bara är 99,99
    if (!ch) continue;
    const varde = kvar.map((h, i) => ({ h, chans: ch[i].chans })).filter((x) => arVardespel(x.chans, x.h.odds));
    if (!varde.length) continue;
    for (const m of g) {
      const titel = `🐎 Värdespel om ${m} min · ${l.bana} ${l.titel}`;
      const text = varde.map(({ h, chans }) => `${h.nr} ${h.name} ${kr(h.odds)} · analysen ${Math.round(chans * 100)} %, oddset ${Math.round(100 / h.odds)} %`).join('\n');
      const nyckel = `${l.bana}|${l.start}|${m}`;
      const url = `/?date=${datum}&game=${encodeURIComponent(spel.id)}&avd=${l.avd}&hast=${varde.map(({ h }) => h.nr).join(',')}`;
      for (const enh of enheter.filter((x) => x.minuter === m)) {
        const { data: ny } = await db.rpc('cron_push_markera', { p_nyckel: hemlig, p_endpoint: enh.endpoint, p_lopp: nyckel });
        if (!ny) continue;
        try {
          await webpush.sendNotification({ endpoint: enh.endpoint, keys: { p256dh: enh.p256dh, auth: enh.auth } }, JSON.stringify({ titel, text, url, tag: nyckel }), { TTL: 1800 });
          ut.notiser++;
        } catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) await db.rpc('cron_push_ta_bort', { p_nyckel: hemlig, p_endpoint: enh.endpoint });
          else ut.fel.push('push: ' + (e.statusCode || e.message));
        }
      }
    }
  }
  return Response.json({ ...ut, enheter: enheter.length });
}
