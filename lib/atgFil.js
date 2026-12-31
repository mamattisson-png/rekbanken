import { slaIhop } from './reducera';
// ATG-fil för filinlämning på atg.se/spel/reducerat.
// Följer ATG:s schema atg_filebetting.xsd (ver 1.8.9). Ett vanligt system blir en enda kupong,
// ett reducerat system blir flera små kuponger (raderna sammanslagna, varje rad exakt en gång).
// Speltypen läses ur elementnamnet, omgången ur datum och bankod (trackcode).
// Filnamnet slutar med en CRC-16/ARC av filtexten (fyra hex-tecken före .xml), som ATG kontrollerar.

const KUPONG = {
  V3: { el: 'v3Coupon', avd: 3, pos: 'fast20', bana: true },
  V4: { el: 'v4Coupon', avd: 4, pos: 'fast20', bana: true },
  V5: { el: 'v5Coupon', avd: 5, pos: 'flex', bana: true },
  V64: { el: 'v64Coupon', avd: 6, pos: 'flex', bana: false },
  V65: { el: 'v65Coupon', avd: 6, pos: 'flex', bana: false },
  V75: { el: 'v75Coupon', avd: 7, pos: 'flex', bana: false },
  GS75: { el: 'gs75Coupon', avd: 7, pos: 'flex', bana: false },
  V85: { el: 'v85Coupon', avd: 8, pos: 'flex', bana: true },
  V86: { el: 'v86Coupon', avd: 8, pos: 'flex', bana: true },
  DD: { el: 'DDCoupon', avd: 2, pos: 'flex', bana: false, dubbel: true },
  LD: { el: 'LDCoupon', avd: 2, pos: 'flex', bana: false, dubbel: true },
};

export const kanFil = (typ) => !!KUPONG[String(typ || '').toUpperCase()];

export function crc16Arc(text) {
  const bytes = new TextEncoder().encode(text);
  let crc = 0;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}

const tva = (n) => String(n).padStart(2, '0');

// spelId t.ex. "V64_2026-12-21_15_4". val: lista med startnummer per avdelning, i ordning.
export function byggAtgFil(spelId, val, stake = 5, nu = new Date(), rader = null) {
  const m = /^([A-Za-z0-9]+)_(\d{4}-\d{2}-\d{2})_(\d+)_\d+$/.exec(String(spelId || ''));
  if (!m) return { fel: 'Spelet saknar ett ATG-id, så det går inte att göra en fil.' };
  const typ = m[1].toUpperCase(), datum = m[2], bana = Number(m[3]);
  const k = KUPONG[typ];
  if (!k) return { fel: `${typ} går inte att lämna in som fil.` };
  if (val.length !== k.avd) return { fel: `${typ} ska ha ${k.avd} avdelningar.` };
  // Bankoden är krav för vissa spelformer och tillåten för alla. Den gör att rätt omgång väljs om samma spel går på flera banor.
  const bkOk = bana >= 1 && bana <= 99;
  if (k.bana && !bkOk) return { fel: 'Banan har ingen bankod som ATG:s filinlämning tar emot.' };
  const hogst = Math.max(...val.flat(), 1);
  if (hogst > 20) return { fel: 'Startnummer över 20 går inte att lämna in som fil.' };
  for (let i = 0; i < val.length; i++) if (!val[i].length) return { fel: `Välj minst en häst i avdelning ${i + 1}.` };
  const langd = k.pos === 'fast20' ? 20 : hogst > 15 ? 20 : 15;
  const marks = (nr) => { const s = Array(langd).fill('0'); for (const n of nr) s[n - 1] = '1'; return s.join(''); };
  const tid = `${nu.getFullYear()}-${tva(nu.getMonth() + 1)}-${tva(nu.getDate())}`;
  const klock = `${tva(nu.getHours())}:${tva(nu.getMinutes())}:${tva(nu.getSeconds())}`;
  const bk = bkOk ? ` trackcode="${bana}"` : '';
  const enKupong = (v, id) => k.dubbel
    ? [`    <${k.el} couponid="${id}" date="${datum}"${bk} marks1="${marks(v[0])}" marks2="${marks(v[1])}" stake="${stake}"/>`]
    : [`    <${k.el} couponid="${id}" date="${datum}"${bk} betmultiplier="1">`,
       ...v.map((nr, i) => `      <leg legno="${i + 1}" marks="${marks(nr)}"/>`),
       `    </${k.el}>`];
  // Reducerat: en kupong per rad, med en häst i varje avdelning
  // Reducerat: raderna slås ihop till så få kuponger som möjligt, där varje rad finns i exakt en kupong
  const kupong = rader ? slaIhop(rader).flatMap((k, i) => enKupong(k, i + 1)) : enKupong(val, 1);
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<issuer xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
      ' xsi:noNamespaceSchemaLocation="https://static-content.prod.c1.atg.cloud/filebet-schema/latest/atg_filebetting.xsd"' +
      ` company="Rekbanken" product="Rekbanken" version="1.0" createddate="${tid}" createdtime="${klock}"` +
      ' schemaversion="ATG File Betting XSD ver 1.8">',
    '  <betcoupons>',
    ...kupong,
    '  </betcoupons>',
    '</issuer>',
    '',
  ].join('\n');
  const crc = crc16Arc(xml).toString(16).padStart(4, '0');
  return { filnamn: `${typ.toLowerCase()}_${datum}_${crc}.xml`, xml };
}

export function laddaNer({ filnamn, xml }) {
  const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
  const a = document.createElement('a');
  a.href = url; a.download = filnamn;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
