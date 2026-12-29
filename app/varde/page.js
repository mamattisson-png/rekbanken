'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { bedomOmgang } from '@/lib/bedomningLogg';
import { sparaOdds } from '@/lib/oddshistorik';
import VardeNotis from '@/components/VardeNotis';

const DAGAR = 4;
const datumFor = (d) => new Date(Date.now() + d * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
const dagNamn = (datum, d) => (d === 0 ? 'Idag' : d === 1 ? 'Imorgon' : new Date(datum + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'short' }).replace(/^./, (c) => c.toUpperCase()));
const tid = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' }) : '');
const hamtaJson = (u) => fetch(u).then((r) => r.json());
// Störst spel först, så att lopp som finns i flera spel räknas i det största
const ORDNING = ['V86', 'V85', 'V75', 'GS75', 'V65', 'V64', 'V5', 'V4', 'V3', 'DD', 'LD'];
const rang = (typ) => { const i = ORDNING.indexOf(typ); return i < 0 ? 99 : i; };

// Värdespel idag och de kommande dagarna, samlade på ett ställe
export default function Vardespel() {
  const [dagar, setDagar] = useState([]);
  const [steg, setSteg] = useState('Hämtar omgångarna …');
  const [klar, setKlar] = useState(false);

  useEffect(() => {
    let avbruten = false;
    (async () => {
      const ut = [];
      for (let d = 0; d < DAGAR; d++) {
        const datum = datumFor(d);
        const dag = { datum, namn: dagNamn(datum, d), spel: [], utanOdds: 0, lopp: 0 };
        ut.push(dag);
        setSteg(`${dag.namn}: hämtar omgångarna …`);
        let lista = [];
        try { lista = (await hamtaJson('/api/atg/omgang?date=' + datum)).spel || []; } catch (e) { /* ingen omgång */ }
        lista = lista.filter((s) => s.id).sort((a, b) => rang(a.typ) - rang(b.typ));
        const sett = new Map(); // bana|start -> spelets avdelning där loppet räknades
        for (const s of lista) {
          if (avbruten) return;
          setSteg(`${dag.namn}: räknar på ${s.typ} ${s.bana || ''} …`);
          let spel;
          try { spel = await hamtaJson('/api/atg/omgang?game=' + encodeURIComponent(s.id)); } catch (e) { continue; }
          if (!spel?.lopp?.length) continue;
          // Spara en ögonblicksbild av oddsen (högst var tionde minut per spel), så att oddsrörelser kan testas i analysen senare
          sparaOdds(spel).catch(() => {});
          const nu = Date.now();
          const nyaLopp = spel.lopp.filter((l) => !sett.has(l.bana + '|' + l.start));
          // Lopp som redan räknats i ett större spel: notera bara att de också finns här
          for (const l of spel.lopp) { const k = l.bana + '|' + l.start; if (sett.has(k)) sett.get(k).ocksa.push(l.titel); }
          if (!nyaLopp.length) continue;
          let bed = {};
          try { bed = await bedomOmgang({ ...spel, lopp: nyaLopp }, datum); } catch (e) { continue; }
          for (const l of nyaLopp) {
            const k = l.bana + '|' + l.start;
            const rad = { tidigt: !!l.start && new Date(l.start).getTime() - nu > 3600e3, titel: l.titel, ocksa: [], spelId: spel.id, avd: l.avd, bana: l.bana, start: l.start, hastar: [] };
            sett.set(k, rad);
            if (l.start && new Date(l.start).getTime() <= nu) continue;
            dag.lopp++;
            const kvar = l.hastar.filter((h) => !h.struken);
            // ATG visar 99,99 på alla hästar innan spelet har fått några insatser. Det är inget riktigt odds.
            const platshallare = kvar.filter((h) => Number(h.odds) >= 99.99).length;
            if (!kvar.length || kvar.some((h) => !(Number(h.odds) > 1)) || platshallare * 2 >= kvar.length) { dag.utanOdds++; continue; }
            for (const h of kvar) {
              const b = bed[l.avd + ':' + h.nr];
              if (b?.vardespel) rad.hastar.push({ nr: h.nr, namn: h.name, odds: Number(h.odds), chans: b.chans, kort: b.kort });
            }
            if (rad.hastar.length) dag.spel.push(rad);
          }
          dag.spel.sort((a, b) => String(a.start).localeCompare(String(b.start)));
          if (!avbruten) setDagar(ut.map((x) => ({ ...x, spel: [...x.spel] })));
        }
        if (!avbruten) setDagar(ut.map((x) => ({ ...x, spel: [...x.spel] })));
      }
      if (!avbruten) { setKlar(true); setSteg(''); }
    })();
    return () => { avbruten = true; };
  }, []);

  const antal = dagar.reduce((t, d) => t + d.spel.reduce((s, l) => s + l.hastar.length, 0), 0);
  return (
    <main style={{ maxWidth: 820 }}>
      <h1>Värdespel</h1>
      <p className="muted" style={{ maxWidth: 640, fontSize: 15, margin: '6px 0 14px' }}>
        Hästar där analysen ger minst 20 % högre vinstchans än oddset. <b>Tidigt odds</b> betyder mer än en timme kvar till start, då oddset ofta ändras mycket. <Link href="/uppfoljning/analys">Så fungerar analysen ›</Link>
      </p>
      <VardeNotis />
      {!klar && <div className="muted" style={{ fontSize: 14, marginBottom: 12 }}>{steg}</div>}
      {klar && antal === 0 && <div className="card pad muted">Inga värdespel just nu. Titta igen närmare start, när oddsen har satt sig.</div>}
      {dagar.map((d) => (
        <section key={d.datum} className="vs-dag">
          <h2>{d.namn}{d.spel.length > 0 && <span className="muted"> · {d.spel.reduce((s, l) => s + l.hastar.length, 0)} st</span>}</h2>
          {d.spel.length === 0 && (klar || dagar.indexOf(d) < dagar.length - 1) && (
            <div className="vs-tom muted">{d.lopp === 0 ? 'Inga lopp kvar att spela.' : d.utanOdds === d.lopp ? 'Oddsen är inte ute än. Värdespelen syns när ATG har öppnat spelet.' : 'Inga värdespel.'}</div>
          )}
          {d.spel.map((l) => (
            <Link key={l.spelId + l.avd} href={`/?date=${d.datum}&game=${encodeURIComponent(l.spelId)}&avd=${l.avd}`} className="card vs-lopp">
              <div className="vs-huvud">
                <b>{tid(l.start)}</b><span>{l.bana}</span><span className="muted">{[l.titel, ...l.ocksa].join(' · ')}</span>{l.tidigt && <span className="vs-tidigt">Tidigt odds</span>}<span className="vs-pil">›</span>
              </div>
              {l.hastar.map((h) => (
                <div key={h.nr} className="vs-hast">
                  <span className="vs-nr">{h.nr}</span>
                  <span className="vs-namn">{h.namn}</span>
                  <span className="vs-chans">Vinstchans <b>{Math.round(h.chans * 100)} %</b> · oddset {Math.round(100 / h.odds)} %</span>
                  <span className="vs-odds">{h.odds.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              ))}
            </Link>
          ))}
          {d.utanOdds > 0 && d.utanOdds < d.lopp && <div className="vs-not muted">{d.utanOdds} lopp saknar odds än och är inte med.</div>}
        </section>
      ))}
      {klar && antal > 0 && <p className="muted" style={{ fontSize: 13, marginTop: 18 }}>Lopp som redan har startat visas inte. Så har värdespelen gått hittills: se <Link href="/uppfoljning">Uppföljning</Link>.</p>}
    </main>
  );
}
