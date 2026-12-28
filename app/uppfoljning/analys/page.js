'use client';
import { useState } from 'react';
import Tillbaka from '@/components/Tillbaka';
import { koraTest, DELAR, exporteraTestdata } from '@/lib/analysTest';
import { vikter, VIKTER_STANDARD } from '@/lib/bedomning';

const NAMN = { form: 'Formen', villkor: 'Villkoren idag', klass: 'Klassen', facit: 'Årets facit', odds: 'Oddset' };
const kr = (x) => x.toFixed(2).replace('.', ',') + ' kr';
const pr = (x) => String(x).replace('.', ',') + ' %';
const tal = (x) => String(x).replace('.', ',');
const datumText = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });

// Testar analysen bakåt på körda lopp och föreslår nya vikter
export default function AnalysTest() {
  const [dagar, setDagar] = useState(120);
  const [steg, setSteg] = useState('');
  const [res, setRes] = useState(null);
  const [fel, setFel] = useState('');
  const [kor, setKor] = useState(false);
  const [sparad, setSparad] = useState('');
  const [nu, setNu] = useState(() => (typeof window === 'undefined' ? VIKTER_STANDARD : vikter()));

  async function starta() {
    setKor(true); setFel(''); setRes(null); setSparad('');
    try { setRes(await koraTest(dagar, nu, setSteg)); } catch (e) { setFel(e.message || 'Något gick fel'); }
    setKor(false); setSteg('');
  }
  async function laddaNer() {
    setKor(true); setFel('');
    try {
      const { csv, rader } = await exporteraTestdata(dagar, setSteg);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `rekbanken-testdata-${dagar}d-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setSparad(`Filen är nedladdad med ${rader.toLocaleString('sv-SE')} rader. Skicka den i chatten så tränar jag modellen.`);
    } catch (e) { setFel(e.message || 'Något gick fel'); }
    setKor(false); setSteg('');
  }
  function anvand(v) {
    try { localStorage.setItem('bed-vikter', JSON.stringify(v)); } catch (e) {}
    setNu(v); setSparad('De nya vikterna används nu på Omgång och hästkortet i den här webbläsaren.');
  }
  function aterstall() {
    try { localStorage.removeItem('bed-vikter'); } catch (e) {}
    setNu(VIKTER_STANDARD); setSparad('Standardvikterna används igen.');
  }

  return (
    <main style={{ maxWidth: 880 }}>
      <Tillbaka />
      <div className="muted" style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Uppföljning</div>
      <h1 style={{ marginTop: 4 }}>Testa analysen</h1>
      <p style={{ maxWidth: 640, fontSize: 16, margin: '6px 0 10px' }}>Hur bra är analysen egentligen? Här testar vi den på lopp som redan är körda.</p>
      <ol className="muted" style={{ maxWidth: 640, paddingLeft: 20, margin: '0 0 18px', lineHeight: 1.55 }}>
        <li>Vi tar gamla lopp och låtsas att de inte har gått än. Analysen får bara se hästarnas starter fram till dagen före loppet.</li>
        <li>Sedan jämför vi analysens tips med hur det faktiskt gick.</li>
        <li>Till sist prövar appen om formen, villkoren, klassen, årets facit och oddset borde väga olika mycket, och om det hade gett fler rätt.</li>
      </ol>
      <p className="muted" style={{ maxWidth: 640, fontSize: 13, marginTop: -8 }}>Dina egna rekar påverkar aldrig testet.</p>

      <section className="card pad" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <span style={{ fontWeight: 600 }}>Lopp från de senaste</span>
        {[60, 120, 240].map((d) => <button key={d} className={'chip' + (dagar === d ? ' on' : '')} onClick={() => setDagar(d)} disabled={kor}>{d} dagarna</button>)}
        <button className="btn" onClick={starta} disabled={kor} style={{ marginLeft: 'auto' }}>{kor ? 'Arbetar …' : 'Starta testet'}</button>
        <button className="btn alt" onClick={laddaNer} disabled={kor}>Ladda ner testdata</button>
        {kor && <div className="muted" style={{ flexBasis: '100%', fontSize: 14 }}>{steg || 'Startar …'} Det kan ta någon minut.</div>}
        {fel && <div style={{ flexBasis: '100%', color: '#8b1d1d', fontSize: 14 }}>{fel}</div>}
        {!res && sparad && <div style={{ flexBasis: '100%', color: '#14532d', fontSize: 14 }}>{sparad}</div>}
      </section>

      {res?.forFa && (
        <section className="card pad" style={{ marginTop: 16 }}>
          Bara {res.lopp} lopp gick att testa ({res.antalStarter.toLocaleString('sv-SE')} starter i travdatabasen). Det behövs minst 30. Välj en längre period eller fyll på travdatabasen.
        </section>
      )}

      {res && !res.forFa && (
        <>
          <section className="card pad" style={{ marginTop: 16 }}>
            <div className="hk2-kh"><h3>Så hade det gått</h3><span>{res.lopp} lopp {datumText(res.fran)} – {datumText(res.till)}</span></div>
            <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Jämförelsen gäller de senaste 30 % av loppen, från {datumText(res.kontrollFran)}, som vikterna inte tränades på.</p>
            <div className="at-tab">
              <div className="h" /><div className="h r">Statistisk vinnare vann</div><div className="h r">Vinnaren i topp 3</div><div className="h r">1 kr på vinnaren gav</div>
              <div className="at-rad"><div>Favoriten (lägst odds)</div><div className="r">{pr(res.nu.favorit)}</div><div className="r">–</div><div className="r">{kr(res.nu.favoritAter)}</div></div>
              <div className="at-rad"><div>Analysen i dag</div><div className="r">{pr(res.nu.ratt)}</div><div className="r">{pr(res.nu.topp3)}</div><div className="r">{kr(res.nu.aterbetalning)}</div></div>
              <div className="at-rad ny"><div>Med de nya vikterna</div><div className="r">{pr(res.ny.ratt)}</div><div className="r">{pr(res.ny.topp3)}</div><div className="r">{kr(res.ny.aterbetalning)}</div></div>
            </div>
            <div className="at-not">
              <b>När analysen och spelarna är oense</b> (statistisk vinnare är inte favoriten): i dag {res.nu.annan} lopp, {pr(res.nu.annanRatt)} rätt, 1 kr gav {kr(res.nu.annanAter)}. Med de nya vikterna {res.ny.annan} lopp, {pr(res.ny.annanRatt)} rätt, 1 kr gav {kr(res.ny.annanAter)}.
            </div>
          </section>

          <section className="card pad" style={{ marginTop: 16 }}>
            <div className="hk2-kh"><h3>Vikterna</h3><span>hur mycket varje del väger</span></div>
            <div className="at-tab v">
              <div className="h" /><div className="h r">I dag</div><div className="h r">Föreslagna</div>
              {DELAR.map((k) => (
                <div key={k} className="at-rad"><div>{NAMN[k]}</div><div className="r">{tal(res.nuvarande[k])}</div><div className="r"><b>{tal(res.forslag[k])}</b></div></div>
              ))}
            </div>
            <p className="muted" style={{ fontSize: 12.5 }}>{res.skalad
              ? 'Oddset är satt till 1 och de andra delarna visas i förhållande till det. En vikt nära 0 betyder att delen nästan inte säger något mer än oddset redan gör.'
              : 'Oddset fick ingen eller negativ vikt i testet. Det tyder på att travdatabasen har för få eller ofullständiga lopp för den här perioden. Pröva en längre period innan du ändrar något.'}</p>
            {res.battre
              ? <div style={{ fontSize: 14, color: '#14532d', marginTop: 6 }}>De nya vikterna träffade bättre än dagens på kontrollloppen.</div>
              : <div style={{ fontSize: 14, color: '#8a3b0a', marginTop: 6 }}>De nya vikterna träffade inte bättre än dagens på kontrollloppen. Behåll dagens vikter.</div>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
              {res.battre && res.skalad && <button className="btn" onClick={() => anvand(res.forslag)}>Använd de nya vikterna</button>}
              <button className="chip" onClick={aterstall}>Återställ standard</button>
            </div>
            {sparad && <div style={{ marginTop: 10, fontSize: 14, color: '#14532d' }}>{sparad}</div>}
          </section>
        </>
      )}
    </main>
  );
}
