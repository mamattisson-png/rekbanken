'use client';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useMemo, useState } from 'react';
import { hamtaEgnaRekar, rakna, pct } from '@/lib/statistik';
import AnalysFlikar from '@/components/AnalysFlikar';
import SpelprocentStatistik from '@/components/SpelprocentStatistik';

function Rad({ r, bas }) {
  const svag = r.n < 10;
  return (
    <div className="row" style={{ alignItems: 'center', opacity: r.n ? 1 : 0.45 }}>
      <div style={{ width: 130, fontWeight: 700 }}>{r.rubrik}</div>
      <div style={{ width: 90 }} className="muted">{r.n} lopp</div>
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, height: 12, background: '#ebe8df', borderRadius: 6, overflow: 'hidden', position: 'relative' }}>
            <div style={{ width: `${Math.min(100, r.topp3Pct)}%`, height: '100%', background: '#a7d3b5' }} />
            <div className="stapel" style={{ width: `${Math.min(100, r.vinstPct)}%`, height: '100%', background: '#16352a', position: 'absolute', top: 0, left: 0 }} />
            {bas && <div title="Alla hästar du rekat" style={{ position: 'absolute', top: -3, bottom: -3, left: `${bas}%`, width: 2, background: '#e8833a' }} />}
          </div>
        </div>
      </div>
      <div style={{ width: 110, textAlign: 'right' }}><b>{pct(r.vinstPct)}</b> <span className="muted" style={{ fontSize: 13 }}>vinst</span></div>
      <div style={{ width: 110, textAlign: 'right' }}><b>{pct(r.topp3Pct)}</b> <span className="muted" style={{ fontSize: 13 }}>topp 3</span></div>
      <div style={{ width: 100, textAlign: 'right' }} className="muted">{r.roi != null ? `Åter ${pct(r.roi)}` : ''}</div>
      {svag && r.n > 0 && <div className="muted" style={{ fontSize: 12, width: '100%', paddingLeft: 130 }}>För få lopp för att säga så mycket än.</div>}
    </div>
  );
}

export default function Statistik() {
  const [rader, setRader] = useState(null);
  const [period, setPeriod] = useState('allt');
  const [bana, setBana] = useState('');
  const [spel, setSpel] = useState('');

  useEffect(() => { hamtaEgnaRekar().then(setRader); }, []);
  const s = useMemo(() => (rader ? rakna(rader, { period, bana, spel }) : null), [rader, period, bana, spel]);

  return (
    <main><AnalysFlikar />
      <h1>Träffsäkerhet</h1>
      <p className="muted" style={{ maxWidth: 700 }}>
        Hur det gick för hästarna du rekat, per rank och bedömning. Bara dina egna rekar som har ett resultat räknas.
        Mörk stapel = vinst, ljus = topp 3, orange streck = snittet för alla hästar du rekat.
        ”Åter” är vad 10 kr på vinnare på varje häst hade gett tillbaka, där slutoddset finns.
      </p>

      {!s ? <div className="muted" style={{ marginTop: 20 }}>Räknar…</div> : (
        <>
          <section className="card pad" style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
            <div className="flex">
              {[['3m', 'Senaste 3 mån'], ['12m', 'Senaste året'], ['allt', 'Allt']].map(([v, t]) => (
                <button key={v} className={'chip' + (period === v ? ' on' : '')} onClick={() => setPeriod(v)}>{t}</button>
              ))}
            </div>
            <label style={{ width: 180 }}>Bana<select value={bana} onChange={(e) => setBana(e.target.value)}><option value="">Alla banor</option>{s.banor.map((b) => <option key={b}>{b}</option>)}</select></label>
            <label style={{ width: 160 }}>Spelform<select value={spel} onChange={(e) => setSpel(e.target.value)}><option value="">Alla</option>{s.spelformer.map((b) => <option key={b}>{b}</option>)}</select></label>
          </section>

          <section className="card" style={{ marginTop: 16, overflow: 'hidden' }}>
            <div className="row" style={{ fontWeight: 600, background: '#faf9f6' }}>Alla hästar du rekat</div>
            <Rad r={{ rubrik: 'Totalt', ...s.alla }} />
          </section>

          <section className="card" style={{ marginTop: 16, overflow: 'hidden' }}>
            <div className="row" style={{ fontWeight: 600, background: '#faf9f6' }}>Per rank</div>
            {s.rank.map((r) => <Rad key={r.rubrik} r={r} bas={s.alla.vinstPct} />)}
          </section>

          <section className="card" style={{ marginTop: 16, overflow: 'hidden' }}>
            <div className="row" style={{ fontWeight: 600, background: '#faf9f6' }}>Per grupp (A, B, C)</div>
            {s.betyg.map((r) => <Rad key={r.rubrik} r={r} bas={s.alla.vinstPct} />)}
          </section>

          <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
            Rank finns bara på rekar skrivna i appen, så den statistiken växer för varje omgång. Visa den i sändningen: tryck <b>S</b> i stream-läget.
          </p>
        </>
      )}
      <SpelprocentStatistik />
    </main>
  );
}
