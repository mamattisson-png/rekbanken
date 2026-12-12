'use client';
import { fmtPengar } from '@/lib/rek';

const statText = (s) => (s && s.starter != null ? `${s.starter} starter: ${s.ettor ?? 0}-${s.tvaor ?? 0}-${s.treor ?? 0}${s.pengar != null ? ' · ' + fmtPengar(s.pengar) : ''}` : null);

// Faktaruta om hästen: stamtavla, rekord, statistik
export default function HastInfo({ info, kompakt }) {
  if (!info) return null;
  const rader = [
    ['Stamtavla', [info.far && `e. ${info.far}`, info.mor && `u. ${info.mor}`, info.morfar && `(${info.morfar})`].filter(Boolean).join(' ')],
    ['Ålder', [info.alder && `${info.alder} år`, info.kon, info.farg].filter(Boolean).join(' · ')],
    ['Rekord', info.rekord],
    ['Prispengar', info.prispengar != null ? fmtPengar(info.prispengar) : null],
    ['Totalt', statText(info.livet)],
    [info.iar ? `I år (${info.iar.ar})` : 'I år', statText(info.iar)],
    ['Tränare', info.tranare],
    ['Uppfödare', info.uppfodare],
    ['Ägare', info.agare],
    ['Skor', info.skor]
  ].filter(([, v]) => v);
  if (!rader.length) return null;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: kompakt ? '100px 1fr' : '120px 1fr', gap: '4px 12px', fontSize: kompakt ? 13 : 14 }}>
      {rader.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <span className="muted">{k}</span><span>{v}</span>
        </div>
      ))}
    </div>
  );
}
