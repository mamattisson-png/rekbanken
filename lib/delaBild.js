// Gör en delbar bild (1080 × 1350, passar Instagram, X och Discord) av en rek
import { bokstav, fmtDate } from './rek';

const GF = { A: '#3f7a5e', B: '#c98a4b', C: '#a14a4a' };
const FONT = 'Inter, "Segoe UI", system-ui, sans-serif';

function radbryt(ctx, text, bredd) {
  const rader = [];
  for (const stycke of String(text || '').split('\n')) {
    let rad = '';
    for (const ord of stycke.split(/\s+/)) {
      const test = rad ? rad + ' ' + ord : ord;
      if (ctx.measureText(test).width > bredd && rad) { rader.push(rad); rad = ord; } else rad = test;
    }
    rader.push(rad);
  }
  return rader;
}

function bricka(ctx, x, y, text, bg, fg = '#fff') {
  ctx.font = `800 34px ${FONT}`;
  const w = ctx.measureText(text).width + 40;
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x, y, w, 58, 14); ctx.fill();
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 20, y + 30);
  return x + w + 14;
}

export async function rekBild({ hast, rek, inst = {} }) {
  try { await document.fonts?.ready; } catch {}
  const W = 1080, H = 1350, M = 80, acc = inst.farg || '#e8833a';
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#163a2c'); g.addColorStop(1, '#0b1f17');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = acc; ctx.fillRect(0, 0, W, 14);
  ctx.textBaseline = 'alphabetic';

  // Överrad: lopp, datum, bana
  ctx.fillStyle = '#a9c2b6'; ctx.font = `800 30px ${FONT}`;
  const over = [rek.forfattare ? 'REK FRÅN ' + rek.forfattare : 'REK', /^\d+$/.test(String(rek.race || '')) ? 'Lopp ' + rek.race : rek.race, rek.race_date && fmtDate(rek.race_date), rek.track].filter(Boolean).join('  ·  ').toUpperCase();
  ctx.fillText(over, M, 140);

  // Hästnamn, krymper tills det får plats på högst två rader
  let size = 112, rader;
  do { ctx.font = `800 ${size}px ${FONT}`; rader = radbryt(ctx, hast, W - 2 * M); size -= 6; } while ((rader.length > 2 || rader.some((r) => ctx.measureText(r).width > W - 2 * M)) && size > 54);
  ctx.fillStyle = '#ffffff'; let y = 140 + size + 40;
  for (const r of rader) { ctx.fillText(r, M, y); y += size * 1.05; }

  // Brickor: grupp, rank, resultat
  y += 10; let x = M;
  const grupp = bokstav(rek.rating);
  if (grupp) x = bricka(ctx, x, y, grupp, GF[grupp]);
  if (rek.rank) x = bricka(ctx, x, y, `Rank ${rek.rank}`, 'rgba(255,255,255,.14)');
  if (rek.result) x = bricka(ctx, x, y, `Resultat: ${/^\d+$/.test(rek.result) ? rek.result + (Number(rek.result) <= 2 ? ':a' : ':e') : rek.result}`, 'rgba(255,255,255,.14)');
  y += (grupp || rek.rank || rek.result) ? 120 : 40;
  ctx.textBaseline = 'alphabetic';

  // Kommentaren
  ctx.fillStyle = acc; ctx.font = `800 150px Georgia, serif`; ctx.fillText('”', M - 6, y + 70);
  // Kort kommentar får större text
  ctx.font = `500 64px ${FONT}`;
  let rh = 84;
  if (radbryt(ctx, rek.comment || '', W - 2 * M).length > 4) { ctx.font = `500 50px ${FONT}`; rh = 68; }
  ctx.fillStyle = '#eef4f0';
  const maxRader = Math.max(3, Math.floor((H - 230 - (y + 110)) / rh));
  let kr = radbryt(ctx, rek.comment || '', W - 2 * M);
  if (kr.length > maxRader) { kr = kr.slice(0, maxRader); kr[maxRader - 1] = kr[maxRader - 1].replace(/\s*\S*$/, '') + ' …'; }
  y += 120;
  for (const r of kr) { ctx.fillText(r, M, y); y += rh; }

  // Fot: programnamn och spelansvar
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(M, H - 170, W - 2 * M, 2);
  ctx.fillStyle = acc; ctx.font = `800 42px ${FONT}`; ctx.fillText(inst.program || 'Rekbanken', M, H - 100);
  ctx.fillStyle = '#a9c2b6'; ctx.font = `600 26px ${FONT}`;
  const fot = '18+ · Spela ansvarsfullt · stodlinjen.se';
  ctx.fillText(fot, W - M - ctx.measureText(fot).width, H - 100);

  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/png'));
}

export async function delaEllerLaddaNer(blob, filnamn, titel) {
  const fil = new File([blob], filnamn, { type: 'image/png' });
  if (navigator.canShare?.({ files: [fil] })) {
    try { await navigator.share({ files: [fil], title: titel }); return 'delad'; } catch (e) { if (e?.name === 'AbortError') return 'avbruten'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filnamn; a.click();
  return 'nedladdad';
}
