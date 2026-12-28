'use client';
import Tillbaka from '@/components/Tillbaka';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { lasStreamInst, sparaStreamInst, STANDARD } from '@/lib/streamInst';
import { TEMAN, lasTema, sattTema } from '@/lib/tema';
import Stod from '@/components/Stod';

export default function Installningar() {
  const [inst, setInst] = useState(null);
  const [msg, setMsg] = useState('');
  const [tema, setTema] = useState('ljust');
  useEffect(() => { setTema(lasTema()); }, []);
  useEffect(() => { lasStreamInst().then(setInst); }, []);
  if (!inst) return <main className="muted"><Tillbaka />Laddar…</main>;
  const set = (k) => (e) => setInst({ ...inst, [k]: e.target.value });

  async function spara() {
    const err = await sparaStreamInst(inst);
    setMsg(err ? 'Kunde inte spara: ' + err.message : 'Sparat. Stream-läget använder det nästa gång det laddas.');
  }

  return (
    <main style={{ maxWidth: 760 }}><Tillbaka />
      <section className="card pad" style={{ marginBottom: 20, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <b style={{ marginRight: 6 }}>Mer</b>
        <Link href="/importera" className="btn alt">Importera Word-dokument</Link>
        <Link href="/resultat" className="btn alt">Resultat och travdatabasen</Link>
        <Link href="/bevakning" className="btn alt">★ Bevakning</Link>
      </section>
      <Link href="/nytt" className="card pad" style={{ display: 'flex', marginBottom: 12, textDecoration: 'none', color: 'inherit' }}>
        <b>Vad är nytt?</b><span className="muted" style={{ marginLeft: 'auto' }}>Ändringar i Rekbanken ›</span>
      </Link>
      <section className="card pad" style={{ marginBottom: 20 }}>
        <b>Utseende</b>
        <p className="muted" style={{ margin: '4px 0 12px' }}>Välj ljust eller mörkt. Mörkt använder Travpuls färger. Valet sparas på den här enheten.</p>
        <div className="flex">
          {TEMAN.map((t) => (
            <button key={t.id} type="button" className={'chip' + (tema === t.id ? ' on' : '')} onClick={() => { sattTema(t.id); setTema(t.id); }}>{t.namn}</button>
          ))}
        </div>
      </section>
      <div className="eyebrow">Inställningar</div>
      <h1>Stream-läget</h1>
      <p className="muted">Sparas på ditt konto och följer med till datorn du streamar från.</p>
      <section className="card pad" style={{ display: 'grid', gap: 16, marginTop: 16 }}>
        <label>Programnamn (visas överst och på start- och slutbilden)<input value={inst.program} onChange={set('program')} placeholder="t.ex. Travpuls" /></label>
        <div className="flex" style={{ alignItems: 'flex-end', gap: 16 }}>
          <label style={{ width: 160 }}>Accentfärg<input type="color" value={inst.farg} onChange={set('farg')} style={{ height: 48, padding: 4 }} /></label>
          <button className="btn alt" onClick={() => setInst({ ...inst, farg: STANDARD.farg })}>Standardfärg</button>
        </div>
        <label>Länk till logga (PNG eller SVG, gärna med genomskinlig bakgrund)<input value={inst.logo} onChange={set('logo')} placeholder="https://…/logga.png" /></label>
        {inst.logo && <div style={{ background: '#0f241c', padding: 16, borderRadius: 10 }}><img src={inst.logo} alt="Logga" style={{ maxHeight: 80 }} /></div>}
        <label>Text på startbilden<input value={inst.starttext} onChange={set('starttext')} /></label>
        <label>Text på slutbilden<input value={inst.sluttext} onChange={set('sluttext')} /></label>
        {msg && <div className="msg">{msg}</div>}
        <div><button className="btn" onClick={spara}>Spara</button></div>
      </section>
      <section className="card pad" style={{ marginTop: 16 }}>
        <div style={{ fontWeight: 600 }}>Tangenter i stream-läget</div>
        <ul className="muted" style={{ lineHeight: 1.8, marginBottom: 0 }}>
          <li><b>→ / mellanslag</b> nästa häst · <b>←</b> föregående</li>
          <li><b>↓ / ↑</b> nästa/föregående avdelning · <b>1–9</b> hoppa till avdelning</li>
          <li><b>0</b> startbild · <b>Y</b> mitt system · <b>S</b> träffsäkerhet · <b>U</b> uppföljning · <b>E</b> slutbild · <b>Esc</b> tillbaka till hästarna</li>
          <li><b>F</b> helskärm</li>
        </ul>
      </section>
      <div style={{ marginTop: 16 }}><Stod /></div>
    </main>
  );
}
