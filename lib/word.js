import { bokstav } from './rek';
// Gör om en omgångs anteckning till ett Word-dokument i samma stil som hans gamla filer:
// avdelningsrubriker i fetstil, hästnamn i fetstil följt av " - kommentar".
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { tillState } from './anteckning';

// Text med **fet** blir delar med fet stil i Word
const delar = (t) => String(t || '').split(/(\*\*.+?\*\*)/g).filter(Boolean).map((d) => (/^\*\*.+\*\*$/.test(d) ? new TextRun({ text: d.slice(2, -2), bold: true }) : new TextRun(d)));

export async function wordFil({ spel, text, rank, titel }) {
  const st = tillState(text, spel);
  const barn = [new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: titel, bold: true })] })];
  for (const l of spel.lopp) {
    const info = [l.bana, l.loppNr && `Lopp ${l.loppNr}`, l.distans && `${l.distans} m`, l.startmetod].filter(Boolean).join(' · ');
    barn.push(new Paragraph({ spacing: { before: 320, after: 120 }, children: [new TextRun({ text: l.titel, bold: true, size: 28 }), new TextRun({ text: info ? '  ' + info : '', size: 20, color: '666666' })] }));
    const s = st[l.avd];
    if (s?.not?.trim()) for (const rad of s.not.split('\n')) barn.push(new Paragraph({ children: delar(rad) }));
    for (const h of l.hastar) {
      const v = s?.hastar[h.nr] || {};
      const r = rank?.[l.avd + ':' + h.nr];
      const extra = [bokstav(v.betyg), r && `Rank ${r}`].filter(Boolean).join(', ');
      const kommentar = [extra && `[${extra}]`, (v.kommentar || '').replace(/\n/g, ' ')].filter(Boolean).join(' ');
      barn.push(new Paragraph({ children: [
        new TextRun({ text: `${h.nr}. `, bold: true }),
        new TextRun({ text: h.name + (h.struken ? ' (struken)' : ''), bold: true }),
        ...(kommentar ? [new TextRun(' - '), ...delar(kommentar)] : [])
      ] }));
    }
  }
  return Packer.toBlob(new Document({ creator: 'Rekbanken', title: titel, sections: [{ children: barn }] }));
}
