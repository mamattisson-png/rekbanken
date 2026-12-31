'use client';
import { useEffect, useState } from 'react';
import { minaInbjudningar, skapaInbjudan, taBortInbjudan, lankFor, MAX_INBJUDNINGAR } from '@/lib/inbjudan';

// Bjud in vänner: varje medlem kan skapa några få personliga länkar. Varje länk fungerar för en person.
export default function BjudIn() {
  const [lista, setLista] = useState(null);
  const [fel, setFel] = useState('');
  const [kopierad, setKopierad] = useState('');
  const ladda = () => minaInbjudningar().then(setLista).catch(() => setLista([]));
  useEffect(() => { ladda(); }, []);
  const kvar = lista ? MAX_INBJUDNINGAR - lista.length : 0;
  const dela = async (kod) => {
    const url = lankFor(kod);
    try {
      if (navigator.share) { await navigator.share({ title: 'Inbjudan till Rekbanken', text: 'Du är inbjuden till Rekbanken, ett vasst gratisverktyg för travspel.', url }); return; }
    } catch { return; }
    try { await navigator.clipboard.writeText(url); setKopierad(kod); setTimeout(() => setKopierad(''), 2000); } catch {}
  };
  return (
    <section className="card pad" style={{ marginTop: 16 }}>
      <b style={{ fontSize: 17 }}>Bjud in en vän</b>
      <p className="muted" style={{ margin: '6px 0 12px', fontSize: 14 }}>Rekbanken är bara för inbjudna. Du kan bjuda in {MAX_INBJUDNINGAR} personer, och varje länk fungerar en gång. Ju färre som spelar på samma hästar, desto bättre för alla som är med.</p>
      {lista?.map((x) => (
        <div key={x.kod} className="bj-rad">
          <code>{x.kod}</code>
          {x.anvand ? <span className="muted">Använd {new Date(x.anvand).toLocaleDateString('sv-SE')}</span> : <>
            <button type="button" className="bj-knapp" onClick={() => dela(x.kod)}>{kopierad === x.kod ? 'Kopierad ✓' : 'Dela länken'}</button>
            <button type="button" className="bj-ta" aria-label="Ta bort inbjudan" onClick={async () => { await taBortInbjudan(x.kod); ladda(); }}>×</button>
          </>}
        </div>
      ))}
      {fel && <div className="msg err" style={{ marginTop: 8 }}>{fel}</div>}
      {lista && kvar > 0 && <button type="button" className="btn" style={{ marginTop: 10 }} onClick={async () => { setFel(''); try { const k = await skapaInbjudan(); await ladda(); dela(k); } catch (e) { setFel(e.message); } }}>Skapa inbjudningslänk ({kvar} kvar)</button>}
      {lista && kvar <= 0 && <p className="muted" style={{ fontSize: 13, margin: '10px 0 0' }}>Du har använt alla dina inbjudningar.</p>}
    </section>
  );
}
