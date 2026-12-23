'use client';
import { useEffect, useState } from 'react';

// Vädret vid banan när loppet startar: symbol, temperatur, nederbörd, vind,
// och hur mycket det regnat senaste dygnet (säger något om underlaget).
const cache = new Map();
function hamta(bana, datum) {
  const k = bana + '|' + datum;
  if (!cache.has(k)) cache.set(k, fetch(`/api/vader?bana=${encodeURIComponent(bana)}&datum=${datum}`).then((r) => r.json()).catch(() => ({ timmar: [] })));
  return cache.get(k);
}

export function vaderSymbol(kod) {
  if (kod == null) return ['', ''];
  if (kod === 0) return ['☀️', 'Klart'];
  if (kod <= 2) return ['⛅', 'Halvklart'];
  if (kod === 3) return ['☁️', 'Mulet'];
  if (kod <= 48) return ['🌫️', 'Dimma'];
  if (kod <= 57) return ['🌦️', 'Duggregn'];
  if (kod <= 67) return ['🌧️', 'Regn'];
  if (kod <= 77) return ['🌨️', 'Snö'];
  if (kod <= 82) return ['🌧️', 'Regnskurar'];
  if (kod <= 86) return ['🌨️', 'Snöbyar'];
  return ['⛈️', 'Åska'];
}
const tal = (x, d = 0) => Number(x).toLocaleString('sv-SE', { maximumFractionDigits: d, minimumFractionDigits: d });

// Plockar ut timmen då loppet startar och summerar regnet de 24 timmarna innan
export function vaderVidStart(timmar, start) {
  if (!timmar?.length || !start) return null;
  const s = new Date(start);
  const nyckel = s.toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' }).replace(' ', 'T').slice(0, 13);
  const i = timmar.findIndex((x) => x.t.slice(0, 13) === nyckel);
  if (i < 0) return null;
  const regn24 = timmar.slice(Math.max(0, i - 24), i).reduce((a, x) => a + (x.regn || 0), 0);
  return { ...timmar[i], regn24 };
}

export default function Vader({ bana, start, mork = false, style }) {
  const [v, setV] = useState(null);
  const datum = start ? new Date(start).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : null;
  useEffect(() => {
    let av = false;
    if (!bana || !datum) return;
    hamta(bana, datum).then((d) => { if (!av) setV(vaderVidStart(d.timmar, start)); });
    return () => { av = true; };
  }, [bana, datum, start]);
  if (!v) return null;
  const [ikon, namn] = vaderSymbol(v.kod);
  const delar = [`${ikon} ${namn} ${tal(v.temp)}°`];
  if (v.regn > 0) delar.push(`${tal(v.regn, 1)} mm`);
  delar.push(`vind ${tal(v.vind)} m/s`);
  if (v.regn24 >= 1) delar.push(`${tal(v.regn24)} mm senaste dygnet`);
  const tung = v.regn24 >= 8;
  return (
    <span title={tung ? 'Mycket regn senaste dygnet: banan kan vara tung' : 'Väder vid banan när loppet startar (Open-Meteo)'}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 500, padding: '3px 10px', borderRadius: 999,
        background: mork ? 'rgba(255,255,255,.08)' : '#eef3f0', color: mork ? '#dbe7e0' : '#2c4a3d', whiteSpace: 'nowrap', ...style }}>
      {delar.join(' · ')}{tung && <b style={{ color: mork ? '#f0a35e' : '#b4581a' }}> · kan bli tung bana</b>}
    </span>
  );
}
