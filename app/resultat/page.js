'use client';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useState } from 'react';

export default function Resultat() {
  const [data, setData] = useState(null);
  const [laddar, setLaddar] = useState(true);

  useEffect(() => {
    fetch('/api/simulering')
      .then(r => r.json())
      .then(d => { setData(d); setLaddar(false); })
      .catch(() => setLaddar(false));
  }, []);

  if (laddar) return <main><Tillbaka /><p className="muted">Laddar...</p></main>;
  if (!data) return <main><Tillbaka /><p className="muted">Ingen simuleringsdata. Kör scripts/simulering.py först.</p></main>;

  const { omgangar, vinster, traffprocent, total_kostnad, per_omgang } = data;
  const roi = total_kostnad > 0 ? ((vinster * 50 - total_kostnad) / total_kostnad * 100).toFixed(1) : 0;

  return (
    <main>
      <Tillbaka />
      <div className="eyebrow">PRESTATION</div>
      <h1>Så har verktyget presterat</h1>
      <p className="muted" style={{ maxWidth: 640 }}>
        Simulering av automatiska system mot historiska omgångar. 
        Varje omgång spelas med {data.budget || 100} kr budget.
      </p>

      <section className="card pad" style={{ marginTop: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 16 }}>
          <div>
            <div className="muted" style={{ fontSize: 13 }}>Omgångar</div>
            <div style={{ fontSize: 28, fontWeight: 600 }}>{omgangar}</div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: 13 }}>Vinster</div>
            <div style={{ fontSize: 28, fontWeight: 600 }}>{vinster}</div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: 13 }}>Träffprocent</div>
            <div style={{ fontSize: 28, fontWeight: 600 }}>{traffprocent}%</div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: 13 }}>Total kostnad</div>
            <div style={{ fontSize: 28, fontWeight: 600 }}>{total_kostnad} kr</div>
          </div>
        </div>
      </section>

      <section className="card pad" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>Per omgång</h2>
        <div style={{ maxHeight: 400, overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #ddd' }}>
                <th style={{ textAlign: 'left', padding: '8px 4px' }}>Datum</th>
                <th style={{ textAlign: 'right', padding: '8px 4px' }}>Lopp</th>
                <th style={{ textAlign: 'right', padding: '8px 4px' }}>Rader</th>
                <th style={{ textAlign: 'right', padding: '8px 4px' }}>Kostnad</th>
                <th style={{ textAlign: 'center', padding: '8px 4px' }}>Utfall</th>
              </tr>
            </thead>
            <tbody>
              {(per_omgang || []).slice(0, 50).map((o, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: '8px 4px' }}>{o.datum}</td>
                  <td style={{ textAlign: 'right', padding: '8px 4px' }}>{o.lopp}</td>
                  <td style={{ textAlign: 'right', padding: '8px 4px' }}>{o.rader}</td>
                  <td style={{ textAlign: 'right', padding: '8px 4px' }}>{o.kostnad} kr</td>
                  <td style={{ textAlign: 'center', padding: '8px 4px', color: o.vann ? '#2f5a46' : '#8b3a3a' }}>
                    {o.vann ? 'Vinst' : 'Förlust'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {per_omgang?.length > 50 && (
          <p className="muted" style={{ marginTop: 8 }}>Visar 50 av {per_omgang.length} omgångar</p>
        )}
      </section>
    </main>
  );
}
