'use client';
import Link from 'next/link';
import { useState } from 'react';
import Tillbaka from '@/components/Tillbaka';
import { exporteraTestdata, testaNyaLopp } from '@/lib/analysTest';
import { MODELL } from '@/lib/modell';

const datumText = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });

// Så fungerar analysen: hur modellen är tränad, hur bra den var i testet, och nedladdning av data för att träna om den
export default function OmAnalysen() {
  const [dagar, setDagar] = useState(365);
  const [steg, setSteg] = useState('');
  const [kor, setKor] = useState(false);
  const [fel, setFel] = useState('');
  const [klart, setKlart] = useState('');
  const [test, setTest] = useState(null);
  const [testar, setTestar] = useState(false);
  const [testSteg, setTestSteg] = useState('');
  const [testFel, setTestFel] = useState('');

  async function testa() {
    setTestar(true); setTestFel(''); setTest(null);
    try { setTest(await testaNyaLopp(setTestSteg)); } catch (e) { setTestFel(e.message || 'Något gick fel'); }
    setTestar(false); setTestSteg('');
  }
  const pct = (g) => (g.antal ? (Math.round((g.vinst / g.antal) * 1000) / 10).toLocaleString('sv-SE', { minimumFractionDigits: 1 }) + ' %' : '–');
  const kr = (g) => (g.antal ? (g.tillbaka / g.antal).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr' : '–');

  async function laddaNer() {
    setKor(true); setFel(''); setKlart('');
    try {
      const { csv, rader } = await exporteraTestdata(dagar, setSteg);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `rekbanken-testdata-${dagar}d-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setKlart(`Filen är nedladdad med ${rader.toLocaleString('sv-SE')} rader.`);
    } catch (e) { setFel(e.message || 'Något gick fel'); }
    setKor(false); setSteg('');
  }

  return (
    <main style={{ maxWidth: 820 }}>
      <Tillbaka />
      <div className="muted" style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Uppföljning</div>
      <h1 style={{ marginTop: 4 }}>Så fungerar analysen</h1>
      <p style={{ maxWidth: 640, fontSize: 16, margin: '6px 0 14px' }}>
        Analysen räknar fram varje hästs vinstchans i loppet. Chanserna i ett lopp blir tillsammans 100 %. Dina egna rekar påverkar aldrig analysen.
      </p>

      <section className="card pad">
        <div className="hk2-kh"><h3>Vad den tittar på</h3></div>
        <ol className="muted" style={{ paddingLeft: 20, margin: 0, lineHeight: 1.6 }}>
          <li><b style={{ color: '#16352a' }}>Oddset</b> väger tyngst. Spelarnas samlade bild är svår att slå. Analysen justerar för att storfavoriter och långskott ofta värderas lite fel.</li>
          <li><b style={{ color: '#16352a' }}>V-spelarnas streck mot vinnaroddset.</b> När hästen är mer eller mindre streckad på V75 än vinnaroddset säger, tycker de två spelarkollektiven olika. Det säger mest av allt utöver oddset.</li>
          <li>Sedan det som säger något <i>utöver</i> oddset: barfota idag, ålder, tillägg, dagar sedan senaste start, km-tid jämfört med de andra i loppet, prispengar per start, klassbyte och formen.</li>
          <li>Vikterna är inte gissade. De är framräknade på {MODELL.lopp.toLocaleString('sv-SE')} körda lopp ({datumText(MODELL.fran)} – {datumText(MODELL.till)}).</li>
        </ol>
      </section>

      <section className="card pad" style={{ marginTop: 16 }}>
        <div className="hk2-kh"><h3>Så bra var den i testet</h3><span>7 021 lopp den inte tränats på</span></div>
        <div className="at-tab v" style={{ gridTemplateColumns: 'minmax(0,1.6fr) repeat(2,minmax(0,1fr))', maxWidth: 'none' }}>
          <div className="h" /><div className="h r">Hittade vinnaren</div><div className="h r">1 kr gav</div>
          <div className="at-rad"><div>Spela favoriten (lägst odds)</div><div className="r">38,6 %</div><div className="r">0,87 kr</div></div>
          <div className="at-rad ny"><div>Statistisk vinnare</div><div className="r">39,2 %</div><div className="r">0,90 kr</div></div>
          <div className="at-rad ny"><div>Värdespel (cirka 14 i veckan)</div><div className="r">–</div><div className="r">1,32 kr</div></div>
        </div>
        <div className="at-not">
          <b>Värdespel</b> är hästar där analysens chans är minst 20 % större än oddset säger. I testet gav 1 kr på varje värdespel 1,32 kr tillbaka på 429 spel. Med 90 % säkerhet ligger det sanna värdet mellan 1,04 och 1,62 kr,
          alltså troligen över 1 kr. Testet använder slutoddset; oddset före start ger troligen lite sämre utfall. Facit på Uppföljning räknar värdespelen från och med nu, så efter några månader vet vi mer.
        </div>
      </section>

      <section className="card pad" style={{ marginTop: 16 }}>
        <div className="hk2-kh"><h3>Testa på nya lopp</h3>{test?.lopp > 0 && <span>{test.lopp.toLocaleString('sv-SE')} lopp, {datumText(test.fran)} – {datumText(test.till)}</span>}</div>
        <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>Kör analysen på alla lopp i travdatabasen som körts efter att den tränades. Den har aldrig sett de loppen, så det visar hur bra den är på riktigt.</p>
        {!test && <button className="btn alt" onClick={testa} disabled={testar}>{testar ? 'Testar …' : 'Testa på nya lopp'}</button>}
        {testar && <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>{testSteg || 'Startar …'}</div>}
        {testFel && <div style={{ color: '#8b1d1d', fontSize: 14, marginTop: 8 }}>{testFel}</div>}
        {test && test.lopp === 0 && <div className="muted" style={{ fontSize: 14 }}>Inga körda lopp sedan {datumText(test.fran)} ännu. Prova igen om några dagar.</div>}
        {test?.lopp > 0 && (<>
          <div className="at-tab v" style={{ gridTemplateColumns: 'minmax(0,1.6fr) repeat(3,minmax(0,1fr))', maxWidth: 'none' }}>
            <div className="h" /><div className="h r">Spel</div><div className="h r">Hittade vinnaren</div><div className="h r">1 kr gav</div>
            <div className="at-rad"><div>Spela favoriten (lägst odds)</div><div className="r">{test.fav.antal}</div><div className="r">{pct(test.fav)}</div><div className="r">{kr(test.fav)}</div></div>
            <div className="at-rad ny"><div>Statistisk vinnare</div><div className="r">{test.stat.antal}</div><div className="r">{pct(test.stat)}</div><div className="r">{kr(test.stat)}</div></div>
            <div className="at-rad ny"><div>Värdespel</div><div className="r">{test.varde.antal}</div><div className="r">{pct(test.varde)}</div><div className="r">{kr(test.varde)}</div></div>
          </div>
          <div className="at-not">{test.varde.antal < 200
            ? <>Med {test.varde.antal} värdespel är siffran för värdespelen mycket osäker: några enstaka långskott som vinner eller förlorar flyttar den mycket. Först runt 300–400 spel börjar den säga något. Testet använder slutoddset.</>
            : <>Testet använder slutoddset; oddset före start ger troligen lite sämre utfall.</>}</div>
          <button className="btn alt" onClick={testa} disabled={testar} style={{ marginTop: 10 }}>{testar ? 'Testar …' : 'Testa igen'}</button>
        </>)}
      </section>

      <section className="card pad" style={{ marginTop: 16 }}>
        <div className="hk2-kh"><h3>Träna om analysen</h3></div>
        <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>När travdatabasen har fått fler lopp kan analysen tränas om. Ladda ner testdata och skicka filen vidare för träning. För 2 år måste travdatabasen först ha hämtat de äldre dagarna: <Link href="/resultat#travdatabasen">Fyll på travdatabasen ›</Link></p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }}>Lopp från de senaste</span>
          {[120, 365, 730].map((d) => <button key={d} className={'chip' + (dagar === d ? ' on' : '')} onClick={() => setDagar(d)} disabled={kor}>{d === 730 ? '2 år' : d + ' dagarna'}</button>)}
          <button className="btn alt" onClick={laddaNer} disabled={kor} style={{ marginLeft: 'auto' }}>{kor ? 'Arbetar …' : 'Ladda ner testdata'}</button>
        </div>
        {kor && <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>{steg || 'Startar …'} Det kan ta någon minut.</div>}
        {fel && <div style={{ color: '#8b1d1d', fontSize: 14, marginTop: 8 }}>{fel}</div>}
        {klart && <div style={{ color: '#14532d', fontSize: 14, marginTop: 8 }}>{klart}</div>}
      </section>
    </main>
  );
}
