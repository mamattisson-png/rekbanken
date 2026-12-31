'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { raknaSystem, taBortSpelat } from '@/lib/spelade';
import Info from '@/components/Info';

const kr = (n) => Math.round(n).toLocaleString('sv-SE') + ' kr';
const dag = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });

// Vinstgraf: systemen du laddat ner till ATG, räknade mot resultaten
export default function MinaSystem() {
  const [lista, setLista] = useState(null);
  const ladda = async () => {
    const { data } = await supabase.from('anteckningar').select('game_id, race_date, track, meta').not('meta->spelade', 'is', null).order('race_date', { ascending: true }).limit(200);
    const rader = [];
    for (const a of data || []) {
      const sys = a.meta?.spelade || [];
      if (!sys.length) continue;
      let spel = null;
      try { spel = await fetch('/api/atg/omgang?game=' + encodeURIComponent(a.game_id)).then((r) => r.json()); } catch {}
      for (const s of sys) rader.push({ id: a.game_id, datum: a.race_date, bana: a.track, s, res: raknaSystem(s, spel) });
    }
    setLista(rader);
  };
  useEffect(() => { ladda(); }, []);
  if (!lista || !lista.length) return lista ? (
    <section className="card pad ms"><h2 className="ms-h">Dina spelade system<Info t="Här samlas systemen du laddar ner till ATG från Bygg system. När omgången är avgjord räknar Rekbanken ut hur många rätt systemet fick och vad det gav, och visar insats mot vinst över tid." /></h2>
      <p className="muted">Inga system än. När du laddar ner ett system till ATG från <Link href="/system">Bygg system</Link> hamnar det här, och när omgången är avgjord ser du hur det gick.</p></section>
  ) : null;

  const klara = lista.filter((x) => x.res.avgjort);
  // Netto räknas bara på avgjorda system; insatsen visar alla, så att dagens spel syns direkt
  const insatsAlla = lista.reduce((t, x) => t + (x.s.kostnad || 0), 0);
  const insats = klara.reduce((t, x) => t + (x.s.kostnad || 0), 0), vinst = klara.reduce((t, x) => t + x.res.vinst, 0);
  const vantar = lista.length - klara.length;
  // Kurva: ackumulerad insats och vinst över avgjorda system
  let ai = 0, av = 0;
  const pts = klara.map((x) => { ai += x.s.kostnad || 0; av += x.res.vinst; return { ai, av }; });
  const max = Math.max(1, ...pts.map((p) => Math.max(p.ai, p.av)));
  const W = 600, H = 140, P = 8, X = (i) => P + (pts.length < 2 ? 0 : (i / (pts.length - 1)) * (W - 2 * P)), Y = (v) => H - P - (v / max) * (H - 2 * P);
  const linje = (f) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(f(p)).toFixed(1)}`).join(' ');
  return (
    <section className="card pad ms">
      <h2 className="ms-h">Dina spelade system<Info t="Systemen du laddat ner till ATG från Bygg system, räknade mot resultaten. Vinsten räknas från ATG:s utdelning för varje antal rätt. Insatsen är systemets kostnad, så en nedladdning som du inte spelade räknas ändå: ta bort den med ×." /></h2>
      <div className="ms-summa">
        <div><small>Insats</small><b>{kr(insatsAlla)}</b></div>
        <div><small>Vinst</small><b>{kr(vinst)}</b></div>
        <div className={!klara.length ? '' : vinst - insats >= 0 ? 'plus' : 'minus'}><small>Netto, avgjorda</small><b>{!klara.length ? '–' : (vinst - insats >= 0 ? '+' : '−') + kr(Math.abs(vinst - insats))}</b></div>
        <div><small>Väntar på resultat</small><b>{vantar} {vantar === 1 ? 'system' : 'system'}</b></div>
      </div>
      {pts.length >= 2 && (
        <div className="ms-graf">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label="Insats och vinst över tid">
            <path d={linje((p) => p.ai)} fill="none" stroke="#a64a4a" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <path d={linje((p) => p.av)} fill="none" stroke="#1f6b45" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="ms-leg"><span><i style={{ background: '#a64a4a' }} />Insats, sammanlagt</span><span><i style={{ background: '#1f6b45' }} />Vinst, sammanlagt</span></div>
        </div>
      )}
      <div className="ms-lista">
        {[...lista].reverse().map((x) => (
          <div key={x.id + x.s.tid} className="ms-rad">
            <div><b>{x.s.typ} {x.bana || ''}</b><small>{dag(x.datum)} · {x.s.rader.toLocaleString('sv-SE')} rader · {kr(x.s.kostnad || 0)}</small></div>
            <div className="ms-res">{!x.res.avgjort ? <span className="muted">Inte avgjort</span> : <><b className={x.res.vinst > 0 ? 'plus' : ''}>{x.res.vinst > 0 ? kr(x.res.vinst) : '0 kr'}</b><small>{x.res.basta} rätt{x.res.perRatt[x.res.basta] > 1 ? ` · ${x.res.perRatt[x.res.basta]} rader` : ''}</small></>}</div>
            <button type="button" className="ms-bort" aria-label="Ta bort systemet" onClick={async () => { await taBortSpelat(x.id, x.s.tid); ladda(); }}>×</button>
          </div>
        ))}
      </div>
    </section>
  );
}
