'use client';
import Tillbaka from '@/components/Tillbaka';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { tolkaDokument } from '@/lib/importera';

export default function Importera() {
  const [vem, setVem] = useState('egen');
  const [kalla, setKalla] = useState('');
  const [dok, setDok] = useState([]); // [{ titel, datum, bana, rader: [{..., med}] }]
  const [klistra, setKlistra] = useState('');
  const [klistraTitel, setKlistraTitel] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const lagg = (titel, res) => setDok((d) => [...d, { titel, datum: res.meta.datum, bana: res.meta.bana, rader: res.rader.map((r) => ({ ...r, med: true })) }]);

  async function filer(e) {
    setMsg(null);
    const mammoth = (await import('mammoth/mammoth.browser')).default;
    for (const f of e.target.files) {
      if (!f.name.toLowerCase().endsWith('.docx')) { setMsg({ err: true, text: `${f.name}: bara .docx stöds. Spara om filen i Word.` }); continue; }
      const { value } = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
      const reserv = new Date(f.lastModified).toLocaleDateString('sv-SE');
      lagg(f.name.replace(/\.docx$/i, '').trim(), tolkaDokument({ html: value, titel: f.name, reservDatum: reserv }));
    }
    e.target.value = '';
  }

  function tolkaText() {
    if (!klistra.trim()) return;
    const titel = klistraTitel.trim() || 'Inklistrad text';
    lagg(titel, tolkaDokument({ text: klistra, titel, reservDatum: new Date().toLocaleDateString('sv-SE') }));
    setKlistra(''); setKlistraTitel('');
  }

  const andra = (i, f, v) => setDok((d) => d.map((x, k) => (k === i ? { ...x, [f]: v } : x)));
  const vaxla = (i, j) => setDok((d) => d.map((x, k) => (k === i ? { ...x, rader: x.rader.map((r, m) => (m === j ? { ...r, med: !r.med } : r)) } : x)));

  async function spara() {
    if (vem === 'annan' && !kalla.trim()) { setMsg({ err: true, text: 'Skriv vems rekar det är.' }); return; }
    setBusy(true); setMsg(null);
    const forfattare = vem === 'annan' ? kalla.trim() : null;
    let totalt = 0;
    for (const d of dok) {
      const source = 'import:' + (forfattare || 'egen') + ':' + d.titel;
      await supabase.from('reks').delete().eq('source', source);
      const rows = d.rader.filter((r) => r.med).map((r) => ({
        horse: r.horse, race: r.race, comment: r.comment, rating: r.rating || null, rank: r.rank || null, race_date: d.datum || null, track: d.bana || null,
        source, forfattare, tags: []
      }));
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await supabase.from('reks').insert(rows.slice(i, i + 500));
        if (error) { setBusy(false); setMsg({ err: true, text: `${d.titel}: ${error.message}` }); return; }
      }
      totalt += rows.length;
    }
    setBusy(false);
    setDok([]);
    setMsg({ text: `${totalt} rekar importerade${forfattare ? ' från ' + forfattare : ''}. Gå till Resultat och tryck "Hämta alla saknade resultat" för att få spår och placeringar.` });
  }

  const antal = dok.reduce((s, d) => s + d.rader.filter((r) => r.med).length, 0);

  return (
    <main><Tillbaka />
      <div className="eyebrow">Importera</div>
      <h1>Läs in rekar från dokument</h1>
      <p className="muted" style={{ maxWidth: 680 }}>
        Word-filer (.docx) eller inklistrad text. Varje häst med en kommentar blir en rek. Datum och bana läses från filnamnet,
        t.ex. ”V85 Åby 261205”, och kan ändras innan du sparar. Importerar du samma fil igen ersätts de gamla rekarna från den.
      </p>

      <section className="card pad" style={{ marginTop: 16, display: 'grid', gap: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#3d4a44' }}>Vems rekar är det?</div>
        <div className="flex">
          <button className={'chip' + (vem === 'egen' ? ' on' : '')} onClick={() => setVem('egen')}>Mina egna</button>
          <button className={'chip' + (vem === 'annan' ? ' on' : '')} onClick={() => setVem('annan')}>Från någon annan</button>
          {vem === 'annan' && <input value={kalla} onChange={(e) => setKalla(e.target.value)} placeholder="Namn eller källa, t.ex. Jill eller Travronden" style={{ maxWidth: 360 }} />}
        </div>
        {vem === 'annan' && <div className="muted" style={{ fontSize: 13 }}>Visas märkta med ”Från {kalla || '…'}”, skilda från dina egna rekar.</div>}
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 16 }}>
        <section className="card pad" style={{ flex: '1 1 320px' }}>
          <div style={{ fontWeight: 600, marginBottom: 10 }}>Word-filer</div>
          <label className="btn alt" style={{ display: 'inline-flex', cursor: 'pointer', flexDirection: 'row' }}>
            Välj filer…
            <input type="file" accept=".docx" multiple onChange={filer} style={{ display: 'none' }} />
          </label>
          <p className="muted" style={{ fontSize: 13 }}>Du kan välja många filer på en gång. Google Docs: Arkiv → Ladda ned → Microsoft Word.</p>
        </section>
        <section className="card pad" style={{ flex: '2 1 420px', display: 'grid', gap: 10 }}>
          <div style={{ fontWeight: 600 }}>Klistra in text</div>
          <input value={klistraTitel} onChange={(e) => setKlistraTitel(e.target.value)} placeholder="Rubrik med spel, bana och datum, t.ex. V75 Solvalla 261219" />
          <textarea rows={6} value={klistra} onChange={(e) => setKlistra(e.target.value)} placeholder={'V75-1\n1. Hästnamn - kommentar\n2. Hästnamn - kommentar'} />
          <div><button className="btn alt" onClick={tolkaText} disabled={!klistra.trim()}>Tolka texten</button></div>
        </section>
      </div>

      {msg && <div className={'msg' + (msg.err ? ' err' : '')} style={{ marginTop: 16 }}>{msg.text}</div>}

      {dok.map((d, i) => (
        <section key={i} className="card" style={{ marginTop: 16, overflow: 'hidden' }}>
          <div className="flex" style={{ padding: '12px 18px', background: '#faf9f6', borderBottom: '1px solid #ebe8df', justifyContent: 'space-between' }}>
            <b>{d.titel}</b>
            <div className="flex">
              <label style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>Datum<input type="date" value={d.datum} onChange={(e) => andra(i, 'datum', e.target.value)} style={{ width: 170, padding: 6 }} /></label>
              <label style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>Bana<input value={d.bana} onChange={(e) => andra(i, 'bana', e.target.value)} style={{ width: 140, padding: 6 }} /></label>
              <button className="btn alt" style={{ minHeight: 36 }} onClick={() => setDok((x) => x.filter((_, k) => k !== i))}>Ta bort filen</button>
            </div>
          </div>
          {d.rader.length === 0 && <div className="row muted">Inga rekar hittades i dokumentet.</div>}
          {d.rader.map((r, j) => (
            <label key={j} className="row" style={{ flexDirection: 'row', fontWeight: 400, fontSize: 14, cursor: 'pointer', opacity: r.med ? 1 : 0.45, padding: '10px 18px' }}>
              <input type="checkbox" checked={r.med} onChange={() => vaxla(i, j)} style={{ width: 18, height: 18, flex: 'none' }} />
              <div style={{ width: 200, flex: 'none' }}><b>{r.horse}</b><div className="muted" style={{ fontSize: 12 }}>{r.race}{r.rating ? ' · ' + r.rating : ''}{r.rank ? ' · Rank ' + r.rank : ''}</div></div>
              <div style={{ flex: '1 1 300px', minWidth: 0, color: '#1c1f1d' }}>{r.comment}</div>
            </label>
          ))}
        </section>
      ))}

      {dok.length > 0 && (
        <div className="card" style={{ position: 'sticky', bottom: 12, marginTop: 16, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', boxShadow: '0 4px 18px rgba(0,0,0,.08)' }}>
          <button className="btn" onClick={spara} disabled={busy || !antal}>{busy ? 'Sparar…' : `Spara ${antal} rekar`}</button>
          <span className="muted">{dok.length} dokument{vem === 'annan' && kalla ? ` · från ${kalla}` : ' · dina egna'}</span>
        </div>
      )}
    </main>
  );
}
