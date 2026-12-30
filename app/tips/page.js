'use client';
import { sparaTips } from '@/lib/tipsLogg';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useMemo, useState } from 'react';
import { FLER_SAJTER } from '@/lib/tipskallor';

// Tips: länkar till gratis tips från andra sajter, samlade per omgång. Själva tipsen läses hos källan.
// Travpuls först, sedan övriga i den ordning de kom
const forst = (a, b) => (b.kalla === 'Travpuls') - (a.kalla === 'Travpuls');
const idag = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
const dagText = (d) => {
  if (d === idag()) return 'Idag';
  if (d === new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' })) return 'Imorgon';
  return new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'short' });
};
const nar = (iso) => {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 60) return `${Math.max(1, min)} min sedan`;
  if (min < 24 * 60) return `${Math.round(min / 60)} tim sedan`;
  return new Date(iso).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });
};

const MAN = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
// Sajter som inte kan hämtas in: länkar direkt till tipssidan, i två grupper
function FlerSajter() {
  return [
    ['fragat', 'Vi har frågat om att få visa tipsen', 'Väntar på svar.'],
    ['ingetflode', 'Kan inte hämtas hit', 'Inget öppet flöde, tipsen finns bara hos dem.']
  ].map(([g, rubrik, under]) => (
    <section key={g} className="ts-grupp">
      <h2>{rubrik}</h2>
      <p>{under}</p>
      <div className="card ts-lista">
        {FLER_SAJTER.filter((x) => x.grupp === g).map((x) => (
          <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer" className="ts-rad">
            <span><b>{x.namn}</b><small>{x.text}{x.fragat ? ` · frågade ${+x.fragat.slice(8)} ${MAN[+x.fragat.slice(5, 7) - 1]}` : ''}</small></span>
            <span className="ts-pil">↗</span>
          </a>
        ))}
      </div>
    </section>
  ));
}

export default function Tips() {
  const [data, setData] = useState(null);
  const [spel, setSpel] = useState('alla');
  const [vy, setVy] = useState('tips'); // bara mobil: tips eller fler sajter
  const [tick, setTick] = useState(0); // räknar om varje minut så att omgångar som tar slut flyttar ner
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { fetch('/api/tips').then((r) => r.json()).then((d) => { setData(d); sparaTips(d.tips); }).catch(() => setData({ tips: [], kallor: [] })); }, []);

  // En grupp per dag de kommande sju dagarna: dagens omgångar från ATG och tipsen för dem
  const { grupper, spelformer, ovrigt, videor, harVideor } = useMemo(() => {
    const allaTips = data?.tips || [];
    const passar = (x) => spel === 'alla' || (spel === 'video' ? x.typ === 'video' : x.spel === spel);
    // En omgång som är över flyttar ner direkt, utan att vänta på att dygnet slår över.
    // Ett tips är klart när alla dagens omgångar med dess spelform är över.
    const nu = Date.now();
    const over = (o) => o.slut && new Date(o.slut).getTime() < nu;
    const klar = (x) => {
      if (!x.datum || !x.spel) return false;
      const m = (data?.omgangar || []).filter((o) => o.datum === x.datum && o.typ === x.spel);
      return m.length > 0 && m.every(over);
    };
    const datumSet = new Set([...(data?.omgangar || []).map((o) => o.datum), ...allaTips.filter((x) => x.datum && x.datum >= idag()).map((x) => x.datum)]);
    const g = [...datumSet].sort().map((d) => ({
      datum: d,
      rubrik: dagText(d),
      omg: (data?.omgangar || []).filter((o) => o.datum === d && !over(o) && passar({ spel: o.typ })),
      lista: allaTips.filter((x) => x.datum === d && !klar(x) && passar(x)).sort(forst)
    })).filter((x) => x.omg.length || x.lista.length);
    const ov = allaTips.filter((x) => (!x.datum || x.datum < idag() || klar(x)) && passar(x)).sort((a, b) => (b.datum || '').localeCompare(a.datum || '') || forst(a, b)).slice(0, 40);
    const former = [...new Set([...(data?.omgangar || []).filter((o) => !over(o)).map((o) => o.typ), ...allaTips.filter((x) => x.datum && x.datum >= idag() && !klar(x)).map((x) => x.spel)].filter(Boolean))]
      .sort((a, b) => ['V75', 'V86', 'V85', 'V65', 'V64', 'GS75', 'V5', 'V4', 'DD'].indexOf(a) - ['V75', 'V86', 'V85', 'V65', 'V64', 'GS75', 'V5', 'V4', 'DD'].indexOf(b));
    // Videor: alla, även till körda omgångar, nyast först
    const videor = allaTips.filter((x) => x.typ === 'video').sort((a, b) => (b.pub || '').localeCompare(a.pub || ''));
    const vid = spel === 'video';
    return { grupper: vid ? [] : g, spelformer: former, ovrigt: vid ? [] : ov, videor: vid ? videor : [], harVideor: videor.length > 0 };
  }, [data, spel, tick]);
  const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' }) : '');

  return (
    <main style={{ maxWidth: 1180 }}><Tillbaka />
      <div className="eyebrow">Gratis tips</div>
      <h1>Tips från nätet</h1>
      <p className="muted" style={{ marginTop: 6 }}>Veckans omgångar med länkar till gratis tips från andra sajter. Tryck på ett tips för att läsa det hos källan.</p>

      <section className="card pad atg-lag">
        <div><div className="atg-lag-etikett">Spela i lag på ATG</div><b>Instagib</b><span className="muted">Köp en andel i lagets spel. Du loggar in och betalar hos ATG.</span></div>
        <a className="btn" href="https://www.atg.se/tillsammans/lagsida/230364" target="_blank" rel="noopener noreferrer">Köp andel <span aria-hidden>↗</span></a>
      </section>

      <div className="tips-vaxel">
        {[['tips', 'Tips'], ['sajter', 'Fler sajter']].map(([k, t]) => (
          <button key={k} className={vy === k ? 'on' : ''} onClick={() => setVy(k)}>{t}</button>
        ))}
      </div>

      <div className="tips-yta">
      <div className={'tips-hu' + (vy === 'sajter' ? ' dold-mob' : '')}>

      {(spelformer.length > 1 || harVideor) && (
        <div className="omg-knappar" style={{ display: 'flex', gap: 8, margin: '16px 0 4px', overflowX: 'auto' }}>
          {['alla', ...spelformer, ...(harVideor ? ['video'] : [])].map((s) => (
            <button key={s} onClick={() => setSpel(s)} className={'chip' + (spel === s ? ' on' : '')} style={{ border: 0, borderRadius: 999, padding: '7px 14px', fontWeight: 700, cursor: 'pointer', background: spel === s ? '#16352a' : '#fff', color: spel === s ? '#fff' : '#16352a' }}>{s === 'alla' ? 'Alla' : s === 'video' ? '▶ Videor' : s}</button>
          ))}
        </div>
      )}

      {!data && <section className="card pad" style={{ marginTop: 16 }}><span className="muted">Hämtar tips…</span></section>}
      {data && !grupper.length && spel !== 'video' && <section className="card pad" style={{ marginTop: 16 }}><span className="muted">Inga tips hittades just nu.</span></section>}

      {grupper.map((g) => (
        <section key={g.datum} style={{ marginTop: 22 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', margin: '0 0 8px' }}>
            <h2 style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 20, color: '#16352a', margin: 0, textTransform: 'capitalize' }}>{g.rubrik}</h2>
            <span className="muted" style={{ fontSize: 13 }}>{g.omg.slice(0, 6).map((o) => `${o.typ} ${o.bana} ${klock(o.start)}`).join(' · ')}</span>
          </div>
          <div className="card" style={{ padding: '4px 0' }}>
            {g.lista.length ? g.lista.map((x) => (
              <a key={x.lank} href={x.lank} target="_blank" rel="noopener noreferrer" className={'tips-rad' + (x.kalla === 'Travpuls' ? ' tips-tp' : '')}>
                <span className={'tips-spel' + (x.spel ? '' : ' tom')}>{x.typ === 'podd' ? '🎧' : x.typ === 'video' ? '▶' : x.spel || '·'}</span>
                <span style={{ minWidth: 0 }}>
                  <span className="tips-titel">{x.titel}</span>
                  <span className="tips-meta">{x.kalla} · {nar(x.pub)}</span>
                </span>
                <span className="tips-pil">↗</span>
              </a>
            )) : <div className="muted" style={{ padding: '12px 16px', fontSize: 14 }}>Inga tips ännu. Sajterna brukar lägga ut dem en till tre dagar före.</div>}
          </div>
        </section>
      ))}

      {videor.length > 0 && (
        <section style={{ marginTop: 22 }}>
          <h2 style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 20, color: '#16352a', margin: '0 0 8px' }}>Videor från YouTube ({videor.length})</h2>
          <div className="card" style={{ padding: '4px 0' }}>
            {videor.map((x) => (
              <a key={x.lank} href={x.lank} target="_blank" rel="noopener noreferrer" className="tips-rad">
                <span className="tips-spel">▶</span>
                <span style={{ minWidth: 0 }}><span className="tips-titel">{x.titel}</span><span className="tips-meta">{x.kalla.replace(' (YouTube)', '')} · {nar(x.pub)}</span></span>
                <span className="tips-pil">↗</span>
              </a>
            ))}
          </div>
        </section>
      )}

      {ovrigt.length > 0 && (
        <details style={{ marginTop: 22 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, color: '#5b6b63' }}>Körda omgångar och tips utan datum ({ovrigt.length})</summary>
          <div className="card" style={{ padding: '4px 0', marginTop: 8 }}>
            {ovrigt.map((x) => (
              <a key={x.lank} href={x.lank} target="_blank" rel="noopener noreferrer" className="tips-rad">
                <span className={'tips-spel' + (x.spel ? '' : ' tom')}>{x.typ === 'podd' ? '🎧' : x.typ === 'video' ? '▶' : x.spel || '·'}</span>
                <span style={{ minWidth: 0 }}><span className="tips-titel">{x.titel}</span><span className="tips-meta">{x.kalla} · {nar(x.pub)}</span></span>
                <span className="tips-pil">↗</span>
              </a>
            ))}
          </div>
        </details>
      )}


      </div>
      <aside className={'tips-sida' + (vy === 'tips' ? ' dold-mob' : '')}><FlerSajter /></aside>
      </div>

      {data?.kallor?.length > 0 && (
        <p className="muted" style={{ fontSize: 12.5, marginTop: 24 }}>
          Källor: {data.kallor.map((k) => `${k.namn}${k.fel ? ' (gick inte att hämta)' : ''}`).join(' · ')}. Rubrikerna kommer från sajternas öppna flöden och uppdateras var 15:e minut. Tipsen ägs av respektive sajt. 18+, spela ansvarsfullt.
        </p>
      )}
    </main>
  );
}
