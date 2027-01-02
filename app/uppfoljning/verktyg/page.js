'use client';
import Tillbaka from '@/components/Tillbaka';
import AnalysFlikar from '@/components/AnalysFlikar';
import { useEffect, useState } from 'react';

export default function Verktyg() {
  const [data, setData] = useState(null);
  const [laddar, setLaddar] = useState(true);

  useEffect(() => {
    fetch('/api/simulering')
      .then(r => r.ok ? r.json() : null)
      .then(d => { setData(d); setLaddar(false); })
      .catch(() => setLaddar(false));
  }, []);

  return (
    <main>
      <Tillbaka />
      <AnalysFlikar />
      <h1>Verktygets prestation</h1>
      <p className="muted" style={{ maxWidth: 640 }}>
        Så hade det gått om du följt verktygets analys på historiska omgångar.
      </p>

      {laddar && <p className="muted">Laddar...</p>}
      
      {!laddar && !data && (
        <section className="card pad" style={{ marginTop: 20 }}>
          <p className="muted">Ingen simuleringsdata. Kör scripts/simulering.py och ladda upp resultatet.</p>
        </section>
      )}

      {data?.edge && (
        <section className="card pad" style={{ marginTop: 20 }}>
          <h2 style={{ marginTop: 0 }}>Edge vs Favorit</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <div className="muted" style={{ fontSize: 13 }}>Edge-hästar</div>
              <div style={{ fontSize: 28, fontWeight: 600 }}>{data.edge.edge_traff}%</div>
              <div className="muted">{data.edge.edge_antal} hästar med edge över 10 %</div>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 13 }}>Favoriter (odds under 4)</div>
              <div style={{ fontSize: 28, fontWeight: 600 }}>{data.edge.favorit_traff}%</div>
              <div className="muted">{data.edge.favorit_antal} favoriter</div>
            </div>
          </div>
          <p className="muted" style={{ marginTop: 12, fontSize: 14 }}>
            Edge-hästar har lägre träffprocent men högre odds. Det viktiga är om de ger vinst.
          </p>
        </section>
      )}

      {data?.per_budget && (
        <section className="card pad" style={{ marginTop: 16 }}>
          <h2 style={{ marginTop: 0 }}>Per budget</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #ddd' }}>
                <th style={{ textAlign: 'left', padding: '8px 4px' }}>Budget</th>
                <th style={{ textAlign: 'right', padding: '8px 4px' }}>Snitt rätt</th>
                <th style={{ textAlign: 'right', padding: '8px 4px' }}>Total insats</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.per_budget).map(([budget, d]) => (
                <tr key={budget} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: '8px 4px' }}>{budget} kr</td>
                  <td style={{ textAlign: 'right', padding: '8px 4px' }}>{d.snitt_ratt}</td>
                  <td style={{ textAlign: 'right', padding: '8px 4px' }}>{d.total_kostnad?.toLocaleString('sv-SE')} kr</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {data?.omgangar && (
        <p className="muted" style={{ marginTop: 16 }}>
          Baserat på {data.omgangar} simulerade omgångar.
        </p>
      )}
    </main>
  );
}
