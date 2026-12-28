// Källor till gratis travtips. Bara öppna RSS-flöden som sajterna själva publicerar.
// sidor: hur många sidor av flödet som hämtas (WordPress, ?paged=N). Tre sidor räcker ungefär en vecka bakåt,
// så att tips som läggs ut flera dagar före en omgång inte försvinner ur flödet innan loppet.
// Appen visar rubrik, källa, datum och länk – inte själva tipstexten. Läs tipsen hos källan.
// YouTube-kanaler med tipsvideor (kontrollerat 27 dec 2026: Travpuls lägger ut tipsvideor varje omgång).
const YOUTUBE = [
  { namn: 'Travcash', kanal: '@travcash', id: 'UCKFMMqHzbdmYC--bFdV2jzQ' },
  { namn: 'Travpuls', kanal: '@travpuls', id: 'UCjCJblug5brUwuPrnrCGT-g' },
  { namn: 'Travmagasinet', kanal: '@travmagasinet', id: 'UC2GBCQqouYibuQbW_qmD3-w' }
];
export const KALLOR = [
  { id: 'travcash', namn: 'Travcash', url: 'https://travcash.se/feed/', typ: 'artikel', sidor: 3, bara: /tips|tippar|system|spik|V\d{1,2}\b|GS75|dagens dubbel/i },
  { id: 'travcash-pod', namn: 'Travcash podd', url: 'https://feed.pod.space/travcash', typ: 'podd' },
  { id: 'travpuls', namn: 'Travpuls', url: 'https://travpuls.org/feed/', typ: 'artikel', sidor: 2, bara: /tips|system|spik|V\d{1,2}\b|GS75|dagens dubbel/i },
  { id: 'svenskatrav', namn: 'SvenskaTrav', url: 'https://svenskatrav.n.nu/rss.xml', typ: 'artikel' },
  { id: 'travmagasinet', namn: 'Travmagasinet podd', url: 'https://anchor.fm/s/f2de1c44/podcast/rss', typ: 'podd', max: 20 },
  { id: 'hurbra', namn: 'Hurbra trav', url: 'https://hurbra.se/trav/feed/', typ: 'artikel', sidor: 3, bara: /tips|system|spik|analys|ranking|V\d{1,2}\b|dagens dubbel/i },
  { id: 'travtillsammans', namn: 'TravTillsammans', url: 'https://travtillsammans.se/feed/', typ: 'artikel', bara: /tips|system|spik|V\d{1,2}\b|GS75/i },
  // Veckans Travsport skriver mest krönikor, så bara rubriker som är tips tas med
  { id: 'veckanstravsport', namn: 'Veckans Travsport', url: 'https://veckanstravsport.se/feed/', typ: 'artikel', bara: /(V\d{2}|GS75).*(tips|spik|system)|(tips|spik|system).*(V\d{2}|GS75)/i },
  { id: 'travnet', namn: 'Travnet', url: 'https://travnet.se/feed/', typ: 'artikel', sidor: 2, bara: /tips|system|spik|V\d{1,2}\b|GS75/i },
  { id: 'rekatochklart', namn: 'Rekat & Klart', url: 'https://www.rekatochklart.com/feed/', typ: 'artikel', sidor: 2, bara: /tips|förslag|V\d{1,2}\b|GS75/i },
  { id: 'travstugan', namn: 'Travstugan', url: 'https://travstugan.se/feed/', typ: 'artikel', bara: /tips|system|spik|V\d{1,2}\b|GS75/i },
  // YouTube: kanalernas egna öppna flöden. Servern slår upp kanalens id från namnet (@…).
  ...YOUTUBE.map((y) => ({ id: 'yt-' + y.kanal.slice(1).toLowerCase(), namn: y.namn + ' (YouTube)', kanal: y.kanal, url: y.id ? 'https://www.youtube.com/feeds/videos.xml?channel_id=' + y.id : undefined, typ: 'video', max: 15, bara: /tips|tippar|system|spik|skräll|analys|V\d{1,2}\b|GS75|dagens dubbel/i }))
];

// Sajter med gratis tips som inte kan hämtas in automatiskt. Länkarna går direkt till tipssidan.
// grupp 'fragat': vi har mejlat och frågat om vi får visa deras tips (datum = när vi frågade).
// grupp 'ingetflode': sajten har inget öppet flöde, så tipsen kan inte visas här.
export const FLER_SAJTER = [
  { namn: 'Travstugan', url: 'https://travstugan.se/', text: 'Gratis travtips varje dag', grupp: 'fragat', fragat: '2026-12-25' },
  { namn: 'Minandel', url: 'https://minandel.se/trav/#speltips', text: 'Gratis tips och analyser till V75 och V86', grupp: 'fragat', fragat: '2026-12-25' },
  { namn: 'Trav.se', url: 'https://trav.se/speltips', text: 'Gratis tips till V85, V86, V64, GS75 och DD', grupp: 'fragat', fragat: '2026-12-25' },
  { namn: 'Casivo', url: 'https://www.casivo.se/speltips/trav/', text: 'Travtips', grupp: 'fragat', fragat: '2026-12-25' },
  { namn: 'Rekat & Klart', url: 'https://www.rekatochklart.com/trav/', text: 'Ranking och spelförslag till V75, V85, V86, V64 och DD', grupp: 'ingetflode' },
  { namn: 'Gratistravtips', url: 'https://www.gratistravtips.se/', text: 'Ranking och system till V75, V86, V64 och GS75', grupp: 'ingetflode' },
  { namn: 'Sportbladet Trav', url: 'https://www.aftonbladet.se/sportbladet/trav', text: 'Aftonbladets travtips, en del kräver Plus', grupp: 'ingetflode' },
  { namn: 'Expressen Trav', url: 'https://www.expressen.se/sport/trav/', text: 'Expressens travtips, en del kräver Premium', grupp: 'ingetflode' },
  { namn: 'Travet.se', url: 'https://travet.se/', text: 'Startlistor och tips till V75 och V86', grupp: 'ingetflode' }
];

const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

// Plockar ut spelform och datum ur rubriken, t.ex. "V75 Tips Lördag Bollnäs 26/12" eller "V75 Åby 5 december 2026"
export function tolkaRubrik(titel, pub) {
  const spel = (titel.match(/\b(V\d{2}|V[45]|GS75|Dagens Dubbel|DD|Lunch Dubbel|LD)\b/i) || [])[1] || null;
  let dag = null, man = null;
  const m1 = titel.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  const m2 = titel.match(new RegExp(`\\b(\\d{1,2})\\s+(${MANADER.join('|')})`, 'i'));
  if (m1) { dag = +m1[1]; man = +m1[2]; } else if (m2) { dag = +m2[1]; man = MANADER.indexOf(m2[2].toLowerCase()) + 1; }
  // Helgdagar i rubriken, t.ex. "Solvalla på annandagen"
  if (!dag) {
    const helg = [[/julafton/i, 12, 24], [/juldagen/i, 12, 25], [/annandag(en)? jul|annandagen/i, 12, 26], [/nyårsafton/i, 12, 31], [/nyårsdagen/i, 1, 1], [/trettondag(en|safton)?/i, 1, 6]];
    // "fyra dagar före nyårsafton" betyder inte att loppet körs på nyårsafton
    for (const [re, mm, dd] of helg) if (re.test(titel) && !new RegExp('(före|efter|inför)\\s+(' + re.source + ')', 'i').test(titel)) { dag = dd; man = mm; break; }
  }
  let datum = null;
  if (dag && man && man <= 12) {
    const p = new Date(pub || Date.now());
    let ar = p.getFullYear();
    if (man === 1 && p.getMonth() === 11) ar += 1; // tips i december för januari
    datum = `${ar}-${String(man).padStart(2, '0')}-${String(dag).padStart(2, '0')}`;
  }
  const typ = spel ? spel.toUpperCase().replace('DAGENS DUBBEL', 'DD').replace('LUNCH DUBBEL', 'LD') : null;
  return { spel: typ, datum };
}

const avkoda = (t) => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&#0?38;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#8211;/g, '–').replace(/&#8217;/g, '’').replace(/&#8230;/g, '…').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, '').trim();

// Sökning över hela YouTube (kräver YOUTUBE_API_KEY): videor med tips till svenska spelformer senaste veckan
// Varje sökord är en egen sökning (100 enheter av Googles gratiskvot på 10 000 per dag). Sparas 3 timmar: 8 ord × 8 gånger = 6 400 per dag.
export const YT_SOK = ['V75 tips', 'V86 tips', 'V85 tips', 'V64 tips', 'GS75 tips', 'dagens dubbel tips', 'travtips', 'V75 spikar'];
export const YT_FILTER = /tips|tippar|system|spik|skräll|analys|genomgång|V\d{1,2}\b|GS75|dagens dubbel/i;
export const avkodaText = (t) => avkoda(t);

export function lasFlode(xml, kalla) {
  const ut = [];
  // RSS (<item>) och Atom (<entry>, som YouTube använder)
  for (const m of String(xml).matchAll(/<(item|entry)[\s>][\s\S]*?<\/(item|entry)>/g)) {
    const b = m[0];
    const tag = (n) => avkoda((b.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)<\\/${n}>`)) || [])[1]);
    const titel = tag('title');
    const lank = tag('link') || (b.match(/<link[^>]*href="([^"]+)"/) || [])[1] || (b.match(/<enclosure[^>]*url="([^"]+)"/) || [])[1];
    const pub = tag('pubDate') || tag('published');
    if (!titel || !lank) continue;
    // Spårningsparametrar (utm_…) behövs inte i länken
    const ren = lank.replace(/[?&]utm_[^#]*$/, '');
    if (kalla.bara && !kalla.bara.test(titel)) continue;
    // Texten i flödet (hela inlägget, sammanfattningen eller videobeskrivningen). Används bara på servern
    // för att se vilka hästar som nämns; den skickas aldrig till webbläsaren och sparas aldrig.
    const text = avkoda((tag('content:encoded') || tag('description') || tag('media:description') || tag('summary')).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').slice(0, 30000);
    ut.push({ kalla: kalla.namn, kallaId: kalla.id, typ: kalla.typ, titel, lank: ren, pub: pub ? new Date(pub).toISOString() : null, ...tolkaRubrik(titel, pub), _text: text });
    if (ut.length >= (kalla.max || 40)) break;
  }
  return ut;
}
