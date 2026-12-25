'use client';
import { useEffect, useMemo, useState } from 'react';
import { FLER_SAJTER } from '@/lib/tipskallor';

// Tips: länkar till gratis tips från andra sajter, samlade per omgång. Själva tipsen läses hos källan.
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

export default function Tips() {
  const [data, setData] = useState(null);
  const [spel, setSpel] = useState('alla');
  useEffect(() => { fetch('/api/tips').then((r) => r.json()).then(setData).catch(() => setData({ tips: [], kallor: [] })); }, []);

  // Grupper: kommande omgångar (datum i rubriken) först, sedan övrigt
  const { grupper, spelformer } = useMemo(() => {
    const t = (data?.tips || []).filter((x) => spel === 'alla' || x.spel === spel);
    const kommande = new Map();
    const ovrigt = [];
    for (const x of t) {
      if (x.datum && x.datum >= idag()) { const k = x.datum; if (!kommande.has(k)) kommande.set(k, []); kommande.get(k).push(x); }
      else ovrigt.push(x);
    }
    const g = [...kommande.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, lista]) => ({ rubrik: dagText(d), lista }));
    if (ovrigt.length) g.push({ rubrik: 'Senaste från källorna', lista: ovrigt.slice(0, 20), lugn: true });
    const former = [...new Set((data?.tips || []).filter((x) => x.datum && x.datum >= idag()).map((x) => x.spel).filter(Boolean))];
    return { grupper: g, spelformer: former };
  }, [data, spel]);

  return (
    <main style={{ maxWidth: 900 }}>
      <div className="eyebrow">Gratis tips</div>
      <h1>Tips från nätet</h1>
      <p className="muted" style={{ marginTop: 6 }}>Länkar till gratis tips från andra sajter, sorterade per omgång. Tryck på ett tips för att läsa det hos källan.</p>

      {spelformer.length > 1 && (
        <div className="omg-knappar" style={{ display: 'flex', gap: 8, margin: '16px 0 4px', overflowX: 'auto' }}>
          {['alla', ...spelformer].map((s) => (
            <button key={s} onClick={() => setSpel(s)} className={'chip' + (spel === s ? ' on' : '')} style={{ border: 0, borderRadius: 999, padding: '7px 14px', fontWeight: 700, cursor: 'pointer', background: spel === s ? '#16352a' : '#fff', color: spel === s ? '#fff' : '#16352a' }}>{s === 'alla' ? 'Alla' : s}</button>
          ))}
        </div>
      )}

      {!data && <section className="card pad" style={{ marginTop: 16 }}><span className="muted">Hämtar tips…</span></section>}
      {data && !grupper.length && <section className="card pad" style={{ marginTop: 16 }}><span className="muted">Inga tips hittades just nu.</span></section>}

      {grupper.map((g) => (
        <section key={g.rubrik} style={{ marginTop: 22 }}>
          <h2 style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 20, color: g.lugn ? '#5b6b63' : '#16352a', margin: '0 0 8px' }}>{g.rubrik}</h2>
          <div className="card" style={{ padding: '4px 0' }}>
            {g.lista.map((x) => (
              <a key={x.lank} href={x.lank} target="_blank" rel="noopener noreferrer" className="tips-rad">
                <span className={'tips-spel' + (x.spel ? '' : ' tom')}>{x.typ === 'podd' ? '🎧' : x.spel || '·'}</span>
                <span style={{ minWidth: 0 }}>
                  <span className="tips-titel">{x.titel}</span>
                  <span className="tips-meta">{x.kalla} · {nar(x.pub)}</span>
                </span>
                <span className="tips-pil">↗</span>
              </a>
            ))}
          </div>
        </section>
      ))}

      <section style={{ marginTop: 26 }}>
        <h2 style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 18, color: '#5b6b63', margin: '0 0 8px' }}>Fler sajter med gratis tips</h2>
        <div className="card" style={{ padding: '4px 0' }}>
          {FLER_SAJTER.map((x) => (
            <a key={x.url} href={x.url} target="_blank" rel="noopener noreferrer" className="tips-rad">
              <span className="tips-spel tom">↗</span>
              <span><span className="tips-titel">{x.namn}</span><span className="tips-meta">{x.text} · har inget flöde, så tipsen visas inte här</span></span>
              <span className="tips-pil">↗</span>
            </a>
          ))}
        </div>
      </section>

      {data?.kallor?.length > 0 && (
        <p className="muted" style={{ fontSize: 12.5, marginTop: 24 }}>
          Källor: {data.kallor.map((k) => `${k.namn}${k.fel ? ' (gick inte att hämta)' : ''}`).join(' · ')}. Rubrikerna kommer från sajternas öppna flöden och uppdateras var 15:e minut. Tipsen ägs av respektive sajt. 18+, spela ansvarsfullt.
        </p>
      )}
    </main>
  );
}
