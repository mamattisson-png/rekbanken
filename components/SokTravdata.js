'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { sokNamn, siffror, senasteStarter, databasFinns, formLista } from '@/lib/travsok';
import { fmtDate, fmtOdds } from '@/lib/rek';
import Spaningar from '@/components/Spaningar';

const TYPER = [['alla', 'Alla'], ['hast', 'Hästar'], ['kusk', 'Kuskar'], ['tranare', 'Tränare'], ['spaningar', '⚡ Spaningar']];
const ETIKETT = { hast: ['Häst', '#ecebe6', '#1c1f1d'], kusk: ['Kusk', '#dcefe3', '#14532d'], tranare: ['Tränare', '#e3e9f6', '#1e3a8a'] };
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function Rad({ t }) {
  const [s, setS] = useState(null);
  const [oppen, setOppen] = useState(false);
  const [starter, setStarter] = useState(null);
  useEffect(() => { siffror(t).then(setS).catch(() => {}); }, [t]);
  const [et, bg, fg] = ETIKETT[t.typ];
  const visa = async () => { setOppen(!oppen); if (!starter) setStarter(await senasteStarter(t)); };
  return (
    <div style={{ borderTop: '1px solid #ebe8df' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 20px', flexWrap: 'wrap' }}>
        <span className="tag" style={{ background: bg, color: fg, minWidth: 62, textAlign: 'center' }}>{et}</span>
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          {t.typ === 'hast'
            ? <Link href={'/hast/' + encodeURIComponent(t.namn)} style={{ fontWeight: 700, textDecoration: 'none' }}>{t.namn}</Link>
            : <><Link href={`/folk/${t.typ}/${encodeURIComponent(t.id)}`} style={{ fontWeight: 700, textDecoration: 'none' }}>{t.namn}</Link> <button onClick={visa} style={{ font: 'inherit', fontSize: 12, border: 0, background: 'none', padding: '0 4px', cursor: 'pointer', color: '#5b6b63' }}>{oppen ? 'Dölj starter ▲' : 'Senaste starter ▼'}</button></>}
          <div className="muted" style={{ fontSize: 12 }}>Senast {fmtDate(t.senast)}{t.bana ? ' · ' + t.bana : ''}</div>
        </div>
        {s ? (
          <div style={{ display: 'flex', gap: 14, fontSize: 13, whiteSpace: 'nowrap' }}>
            <span><b>{s.starter}</b> starter</span>
            <span><b>{pct(s.segrar, s.starter)} %</b> vinst</span>
            <span><b>{pct(s.topp3, s.starter)} %</b> topp 3</span>
          </div>
        ) : <span className="muted" style={{ fontSize: 13 }}>…</span>}
      </div>
      {oppen && (
        <div style={{ padding: '0 20px 12px 92px' }}>
          {!starter && <div className="muted" style={{ fontSize: 13 }}>Hämtar…</div>}
          {starter && starter.map((r, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, fontSize: 13, padding: '4px 0', borderTop: i ? '1px solid #f1efe8' : 0, flexWrap: 'wrap' }}>
              <span className="muted" style={{ width: 100, whiteSpace: 'nowrap' }}>{fmtDate(r.datum)}</span>
              <span style={{ width: 120 }}>{r.bana}{r.lopp_nr ? ` · ${r.lopp_nr}` : ''}</span>
              <Link href={'/hast/' + encodeURIComponent(r.hast)} style={{ flex: 1, minWidth: 120, textDecoration: 'none', fontWeight: 600 }}>{r.hast}</Link>
              <span style={{ width: 120 }} className="muted">{t.typ === 'kusk' ? r.tranare : r.kusk}</span>
              <b style={{ width: 54, textAlign: 'right' }}>{r.struken ? 'Str' : r.res || '–'}</b>
              <span className="muted" style={{ width: 44, textAlign: 'right' }}>{r.odds ? fmtOdds(r.odds) : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FormKort({ typ, titel }) {
  const [lista, setLista] = useState(null);
  useEffect(() => { formLista(typ).then(setLista).catch(() => setLista([])); }, [typ]);
  return (
    <section className="card pad" style={{ flex: '1 1 380px', minWidth: 0 }}>
      <div style={{ fontWeight: 700, fontSize: 17 }}>{titel}</div>
      <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Segrar senaste 30 dagarna mot vad oddsen väntade · minst 10 starter</div>
      {lista === null && <div className="muted">Räknar…</div>}
      {lista && !lista.length && <div className="muted">För lite data än. Hämta travdatabasen under Resultat.</div>}
      {lista && lista.map((x) => (
        <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: '1px solid #ebe8df', fontSize: 14 }}>
          <Link href={`/folk/${typ}/${encodeURIComponent(x.id)}`} style={{ fontWeight: 700, flex: 1, minWidth: 0, textDecoration: 'none' }}>{x.namn}</Link>
          <span className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{x.segrar} segrar på {x.starter} · väntat {String(x.vantat).replace('.', ',')}</span>
          <span style={{ fontSize: 12, fontWeight: 800, borderRadius: 6, padding: '3px 7px', whiteSpace: 'nowrap', background: x.over > 0 ? '#dcefe3' : '#ecebe6', color: x.over > 0 ? '#14532d' : '#3d4a44' }}>{x.over > 0 ? '+' : ''}{String(x.over).replace('.', ',')}</span>
        </div>
      ))}
    </section>
  );
}

export default function SokTravdata() {
  const [q, setQ] = useState('');
  const [typ, setTyp] = useState('alla');
  const [traffar, setTraffar] = useState([]);
  const [laddar, setLaddar] = useState(false);
  const [dagar, setDagar] = useState(undefined);
  const [fel, setFel] = useState('');

  useEffect(() => { databasFinns().then(setDagar); }, []);
  useEffect(() => {
    const t = setTimeout(async () => {
      if (typ === 'spaningar' || q.trim().length < 2) { setTraffar([]); return; }
      setLaddar(true); setFel('');
      try { setTraffar(await sokNamn(q, typ === 'alla' ? ['hast', 'kusk', 'tranare'] : [typ], typ === 'alla' ? 5 : 20)); }
      catch (e) { setFel(e.message); }
      setLaddar(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q, typ]);

  if (dagar === null) return <div className="msg err" style={{ marginTop: 20 }}>Travdatabasen finns inte än – kör supabase/travdata.sql i Supabase och hämta datan under Resultat.</div>;
  return (
    <>
      <div style={{ display: 'flex', gap: 12, margin: '16px 0', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="segment">
          {TYPER.map(([v, t]) => <button key={v} className={typ === v ? 'on' : ''} onClick={() => setTyp(v)}>{t}</button>)}
        </div>
        {typ !== 'spaningar' && <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Häst, kusk eller tränare…" style={{ flex: '1 1 260px', fontSize: 17 }} />}
      </div>
      {typ === 'spaningar' ? <Spaningar /> : <>
      {dagar === 0 && <div className="msg" style={{ marginBottom: 12 }}>Travdatabasen är tom. Hämta det senaste året under Resultat.</div>}
      {fel && <div className="msg err">{fel}</div>}
      <section className="card" style={{ overflow: 'hidden' }}>
        {q.trim().length < 2 && <div className="row muted">Skriv minst två bokstäver. Söker bland alla svenska travstarter det senaste året{dagar ? ` (${dagar} dagar hämtade)` : ''}.</div>}
        {q.trim().length >= 2 && laddar && !traffar.length && <div className="row muted">Söker…</div>}
        {q.trim().length >= 2 && !laddar && !traffar.length && !fel && <div className="row muted">Inga träffar.</div>}
        {traffar.map((t) => <Rad key={t.typ + t.id} t={t} />)}
      </section>
      {q.trim().length < 2 && dagar > 0 && (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 16 }}>
          {(typ === 'alla' || typ === 'tranare') && <FormKort typ="tranare" titel="Tränare i form" />}
          {(typ === 'alla' || typ === 'kusk') && <FormKort typ="kusk" titel="Kuskar i form" />}
        </div>
      )}
      </>}
    </>
  );
}
