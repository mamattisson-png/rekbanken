// Vilka hästar ett tips nämner, och i vilken roll. Bygger på texten i flödet, som bara läses
// på servern: det som sparas är hästen, avdelningen och rollen, aldrig själva texten.
const GRANS = '[^a-zåäöéèüæø0-9]';
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Rollen avgörs av orden i samma mening som hästnamnet, i den här ordningen
const ROLLER = [
  ['spik', /spik|\bbär(are)?\b|bankers?\b/i],
  ['skrall', /skräll|överrask|långskott|chansbet|skrälldrag/i],
  ['emot', /stryk|tror inte|ratar|nobb|överspelad|svårt att se|går emot|petar|tveksam/i],
  ['drag', /\bdrag|min vinnare|intressant|gillar|tror på|vinstchans|vinnarbud|bästa|favorit|ranka[rd]? (den|honom|henne) (först|etta)/i]
];

export function hittaHastar(tip, hastar) {
  const titel = String(tip.titel || '').toLowerCase();
  const text = (titel + ' . ' + String(tip._text || '')).toLowerCase();
  const meningar = text.split(/(?<=[.!?])\s+|\n+/);
  const ut = [];
  for (const h of hastar) {
    const namn = String(h.name || '').toLowerCase().replace(/\s*\([a-z]{2,3}\)\s*$/, '').trim();
    if (namn.length < 4) continue;
    const re = new RegExp(`(^|${GRANS})${esc(namn)}(?=$|${GRANS})`, 'g');
    const antal = (text.match(re) || []).length;
    if (!antal) continue;
    const re1 = new RegExp(`(^|${GRANS})${esc(namn)}(?=$|${GRANS})`);
    // Först den del av meningen där namnet står (delad vid tankstreck, semikolon, komma och "men"),
    // så att "X bär – skrällarna ger jackpotten" blir spik och inte skräll. Annars hela meningen.
    const ms = meningar.filter((m) => re1.test(m));
    const delar = ms.flatMap((m) => m.split(/\s[–—-]\s|;|,\s|\smen\s/)).filter((d) => re1.test(d)).join(' ');
    const roll = (ROLLER.find(([, r]) => r.test(delar)) || ROLLER.find(([, r]) => r.test(ms.join(' '))) || ['namnd'])[0];
    ut.push({ hast: h.name, hast_kort: h.key, avd: h.avd, nr: h.nr, antal, roll, i_rubrik: re1.test(titel) });
  }
  return ut;
}
