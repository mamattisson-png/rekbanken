'use client';
import { useState } from 'react';
import { ROLLNAMN } from '@/lib/experter';

const ord = (p) => p + ':a';

// Hopfälld rad under loppraden. Utfälld: experternas ranking. Tryck på en häst för att se dess tips med länkar.
export default function Experter({ data, chans }) {
  const [oppen, setOppen] = useState(false);
  const [vald, setVald] = useState(null);
  if (!data?.rank?.length) return null;
  const etta = data.rank.find((r) => r.plats === 1);
  const oenig = chans ? data.rank.filter((r) => r.plats && r.plats <= 2 && chans.get(r.nr) != null && chans.get(r.nr) < 0.06)[0] : null;
  return (
    <div className={'ex-ruta' + (oppen ? ' oppen' : '')}>
      <button type="button" className="ex-rad" onClick={() => setOppen((x) => !x)} aria-expanded={oppen}>
        <span className="ex-ikon" aria-hidden><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></svg></span>
        <span className="ex-txt"><small>Experterna</small><span>{etta ? <>Mest tippad: <b>{etta.nr} {etta.namn}</b></> : 'Inga tydliga favoriter'}</span></span>
        <span className="ex-kallor">{data.kallor} {data.kallor === 1 ? 'källa' : 'källor'}</span>
        <svg className="ex-pil" viewBox="0 0 24 24" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {oppen && (
        <div className="ex-lista">
          <div className="ex-mu ex-forkl">Hästarna som tipsen nämner, i ordning. Källor som brukar träffa väger mer. Tryck på en häst för att se tipsen.</div>
          {data.rank.map((r) => (
            <div key={r.key}>
              <button type="button" className={'ex-hast' + (vald === r.key ? ' vald' : '')} onClick={() => setVald((x) => (x === r.key ? null : r.key))} aria-expanded={vald === r.key}>
                <span className="ex-nr">{r.nr}</span>
                <span className="ex-namn">{r.namn}
                  <span className="ex-br">{Object.entries(r.roller).sort((a, b) => b[1] - a[1]).map(([k, n]) => <i key={k} className={'exb ' + k}>{n} {ROLLNAMN[k].toLowerCase()}</i>)}</span>
                  <span className="ex-stap"><i style={{ width: Math.max(4, Math.round((Math.max(0, r.poang) / data.max) * 100)) + '%' }} /></span>
                </span>
                <span className="ex-pl">{r.plats ? ord(r.plats) : '–'}<small>{r.antal} av {data.kallor}</small></span>
              </button>
              {vald === r.key && (
                <div className="ex-tips">
                  {r.tips.map((t) => (
                    <a key={t.kalla + t.lank} href={t.lank} target="_blank" rel="noopener noreferrer">
                      <span>{t.kalla}</span><i className={'exb ' + t.roll}>{ROLLNAMN[t.roll] || t.roll}</i><span className="ex-las">läs tipset ↗</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
          {oenig && <div className="ex-oenig"><b>Experterna och analysen tycker olika om {oenig.namn}.</b> Tipsen har {oenig.namn} {ord(oenig.plats)}, analysen ger bara {Math.round(chans.get(oenig.nr) * 100)} % vinstchans.</div>}
        </div>
      )}
    </div>
  );
}
