// Samma normalisering som kolumnen horse_kort i databasen:
// små bokstäver, utan (SE)/(US) och utan mellanslag, punkter, apostrofer och bindestreck.
// "M.T. Tomorrow's Hope (SE)" -> "mttomorrowshope"
export function horseKey(name) {
  return (name || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-zåäöéü0-9]/g, '');
}

export const RATINGS = ['Stark', 'Intressant', 'Neutral', 'Varning'];
export const TAGS = ['Bra spår', 'Spik-kandidat', 'Galopprisk', 'Satt fast', 'Gillar lång distans', 'Gillar autostart', 'Barfota', 'Formtopp'];

// A, B, C ersätter Stark, Intressant, Varning. I databasen ligger orden kvar; gamla Neutral räknas som B.
export const GRUPPER = ['A', 'B', 'C'];
export const GRUPP_NAMN = { A: 'Stark', B: 'Intressant', C: 'Varning' };
export function bokstav(r) {
  return { stark: 'A', intressant: 'B', neutral: 'B', varning: 'C', a: 'A', b: 'B', c: 'C' }[(r || '').toLowerCase()] || null;
}
export const betygFor = (g) => GRUPP_NAMN[g] || null;

export function ratingClass(r) {
  return 'tag tag-' + ({ A: 'stark', B: 'intressant', C: 'varning' }[bokstav(r)] || 'neutral');
}

// När reken skrevs (datumstämpel), t.ex. "skriven 24 dec. 21:14"
export function skrivenText(r) {
  if (!r?.created_at) return '';
  const t = new Date(r.created_at);
  if (isNaN(t)) return '';
  // Importerade rekar har importdagen som stämpel, inte dagen de skrevs
  return (String(r.source || '').startsWith('import:') ? 'importerad ' : 'skriven ') + t.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', timeZone: 'Europe/Stockholm' }) + ' ' + t.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' });
}

export function fmtDate(d) {
  if (!d) return 'okänt datum';
  return new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Tolkar en inklistrad startlista.
// Rader som "V75-1", "Lopp 3" eller "Avd 2" startar ett nytt lopp.
// Rader som börjar med ett startnummer blir hästar: "1 Kvällsbris Ås   K. Lindqvist"
export function parseStartList(text) {
  const races = [];
  let current = null;
  for (const raw of (text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const head = line.match(/^(v\d{2}\s*-?\s*\d+|lopp\s*\d+|avd(elning)?\.?\s*\d+|dd\s*-?\s*\d+|gs75\s*-?\s*\d+)\b(.*)$/i);
    if (head) {
      current = { title: line, horses: [] };
      races.push(current);
      continue;
    }
    const m = line.match(/^(\d{1,2})[\s.:)-]+(.+)$/);
    if (!m) continue;
    if (!current) {
      current = { title: 'Lopp', horses: [] };
      races.push(current);
    }
    // Namnet slutar vid tab, två mellanslag, " - " eller " / "
    const rest = m[2];
    const parts = rest.split(/\t|\s{2,}| - | \/ /);
    const name = parts[0].trim();
    const info = parts.slice(1).join(' · ').trim();
    current.horses.push({ nr: Number(m[1]), name, info, key: horseKey(name) });
  }
  return races;
}

export const fmtOdds = (o) => (o ? Number(o).toLocaleString('sv-SE', { minimumFractionDigits: o < 10 ? 2 : 1, maximumFractionDigits: o < 10 ? 2 : 1 }) : '');
export const fmtProcent = (p) => (p != null ? Math.round(Number(p)) + ' %' : '');

export function fmtPengar(kr) {
  if (kr == null) return '';
  const n = Number(kr);
  if (n >= 1e6) return (n / 1e6).toLocaleString('sv-SE', { maximumFractionDigits: 1 }) + ' milj kr';
  return n.toLocaleString('sv-SE') + ' kr';
}
// Sparad fakta från tidigare versioner hade fel enhet på pengarna:
// före 21 dec 10:26 UTC låg statistiken i ören, mellan 10:26 och 10:38 UTC var totalsumman delad med 100.
export function rattaFakta(info, uppdaterad) {
  if (!info || info.v >= 2 || !uppdaterad) return info;
  const t = new Date(uppdaterad).toISOString();
  const ut = { ...info };
  const delaStat = (x) => (x && x.pengar != null ? { ...x, pengar: Math.round(x.pengar / 100) } : x);
  if (t < '2026-12-21T10:26:30Z') { ut.livet = delaStat(info.livet); ut.iar = delaStat(info.iar); }
  else if (t < '2026-12-21T10:38:30Z' && info.prispengar != null) ut.prispengar = info.prispengar * 100;
  return ut;
}

// Kort rad: "e. Far – u. Mor (Morfar) · 5 år · Rekord 1.12,3a · 1,2 milj kr"
export function infoRad(i) {
  if (!i) return '';
  const stam = i.far || i.mor ? [i.far && `e. ${i.far}`, i.mor && `u. ${i.mor}${i.morfar ? ` (${i.morfar})` : ''}`].filter(Boolean).join(' – ') : null;
  return [stam, i.alder && `${i.alder} år`, i.rekord && `Rekord ${i.rekord}`, i.prispengar != null && fmtPengar(i.prispengar)].filter(Boolean).join(' · ');
}
