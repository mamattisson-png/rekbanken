// Hämtar alla tips från flödena och YouTube, och veckans omgångar från ATG.
// Används av /api/tips (rubriker och länkar) och /api/tips/hastar (vilka hästar tipsen nämner).
import { KALLOR, lasFlode, lasSajt, YT_SOK, YT_FILTER, tolkaRubrik, avkodaText } from './tipskallor';
import { spelForDatum } from './atg';

// När omgången är över: klar enligt ATG, annars en uppskattning (ungefär 30 minuter per avdelning efter första start)
const AVD = { V75: 7, V86: 8, V85: 8, V65: 6, V64: 6, GS75: 7, V5: 5, V4: 4, V3: 3, DD: 2 };
export function slutTid(x) {
  if (/result|final|closed|done/i.test(x.status || '')) return '1970-01-01T00:00:00Z';
  if (!x.start) return null;
  return new Date(new Date(x.start).getTime() + ((AVD[x.typ] || 7) * 30 + 15) * 6e4).toISOString();
}

export async function hamtaTips() {
  const hamta = async (url, sek = 900) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { 'user-agent': 'Rekbanken/0.1 (+https://rekbanken.vercel.app)' }, next: { revalidate: sek } });
    if (!r.ok) throw new Error(`svarade ${r.status}`);
    return r.text();
  };
  // YouTube: kanalens id står i kanalsidans källkod. Flödet ligger på feeds/videos.xml?channel_id=…
  const ytUrl = async (kanal) => {
    const html = await hamta('https://www.youtube.com/' + kanal);
    const id = (html.match(/"externalId":"(UC[\w-]{22})"/) || html.match(/channel\/(UC[\w-]{22})/) || [])[1];
    if (!id) throw new Error('hittade ingen kanal');
    return 'https://www.youtube.com/feeds/videos.xml?channel_id=' + id;
  };
  const svar = await Promise.all(KALLOR.map(async (k) => {
    if (k.sitemap || k.lista) {
      try { return { kalla: k.namn, tips: await lasSajt(k, hamta) }; } catch (e) { return { kalla: k.namn, fel: e.message, tips: [] }; }
    }
    if (k.kanal && !k.url) {
      try { k = { ...k, url: await ytUrl(k.kanal) }; } catch (e) { return { kalla: k.namn, fel: e.message, tips: [] }; }
    }
    const urls = Array.from({ length: k.sidor || 1 }, (_, i) => (i ? `${k.url}${k.url.includes('?') ? '&' : '?'}paged=${i + 1}` : k.url));
    const sidor = await Promise.all(urls.map((u) => hamta(u).then((t) => ({ t })).catch((e) => ({ fel: e.message }))));
    if (sidor[0].fel) return { kalla: k.namn, fel: sidor[0].fel, tips: [] };
    const sett = new Set();
    const tips = sidor.filter((x) => x.t).flatMap((x) => lasFlode(x.t, k)).filter((x) => !sett.has(x.lank) && sett.add(x.lank));
    return { kalla: k.namn, tips, url: k.kanal ? k.url : undefined };
  }));
  // Hela YouTube: Googles sök-API, om en nyckel finns. Varje sökning kostar kvot, så svaret sparas en timme.
  const ytNyckel = process.env.YOUTUBE_API_KEY;
  let ytSok = { kalla: 'YouTube-sökning', tips: [], fel: ytNyckel ? null : 'ingen nyckel' };
  if (ytNyckel) {
    // Datumet avrundas till dagen så att samma sökning kan sparas i cachen (annars blir varje anrop en ny sökning)
    const efter = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10) + 'T00:00:00Z';
    const sok = async (q) => {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=50&regionCode=SE&relevanceLanguage=sv&publishedAfter=${efter}&q=${encodeURIComponent(q)}&key=${ytNyckel}`, { signal: AbortSignal.timeout(6000), next: { revalidate: 10800 } });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error?.message || 'svarade ' + r.status);
      return d.items || [];
    };
    // En sökning per sökord ger många fler träffar än en sökning med alla ord på en gång
    const res = await Promise.allSettled(YT_SOK.map(sok));
    const settId = new Set();
    for (const x of res) {
      if (x.status === 'rejected') { ytSok.fel = x.reason?.message; continue; }
      for (const it of x.value) {
        const id = it.id?.videoId;
        if (!id || settId.has(id)) continue;
        settId.add(id);
        const titel = avkodaText(it.snippet.title), pub = it.snippet.publishedAt;
        const t = { kalla: avkodaText(it.snippet.channelTitle) + ' (YouTube)', kallaId: 'yt-sok', typ: 'video', titel, lank: 'https://www.youtube.com/watch?v=' + id, pub, ...tolkaRubrik(titel, pub), _text: avkodaText(it.snippet.description || '') };
        if (YT_FILTER.test(titel) && (t.spel || /trav/i.test(titel))) ytSok.tips.push(t);
      }
    }
    if (ytSok.tips.length) ytSok.fel = null;
    // Samma video kan komma både från kanalflödet och sökningen
    const sett = new Set(svar.flatMap((x) => x.tips.map((t) => (t.lank.match(/v=([\w-]{11})/) || [])[1]).filter(Boolean)));
    ytSok.tips = ytSok.tips.filter((t) => !sett.has(t.lank.slice(-11)));
  }
  if (ytNyckel) svar.push(ytSok);
  // Veckans omgångar från ATG, så att varje dag syns även innan någon har lagt ut tips
  const dagar = Array.from({ length: 7 }, (_, d) => new Date(Date.now() + d * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }));
  const omgangar = (await Promise.all(dagar.map((datum) => spelForDatum(datum, 3600).then((l) => l.filter((x) => x.typ !== 'LD').map((x) => ({ id: x.id, datum, typ: x.typ, bana: x.bana, start: x.start, status: x.status, slut: slutTid(x) }))).catch(() => [])))).flat();
  const tips = svar.flatMap((x) => x.tips).sort((a, b) => String(b.pub).localeCompare(String(a.pub)));
  // Tips utan datum i rubriken men med spelform (t.ex. "V75-tips: Jepson sitter på leken!"): de gäller
  // första omgången av den spelformen från publiceringsdagen och tre dagar framåt.
  const sthlm = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const utan = tips.filter((t) => !t.datum && t.spel && t.pub);
  if (utan.length) {
    const behov = [...new Set(utan.flatMap((t) => [0, 1, 2, 3].map((d) => sthlm(new Date(t.pub).getTime() + d * 864e5))))];
    const perDag = new Map(omgangar.reduce((m, o) => m.set(o.datum, [...(m.get(o.datum) || []), o.typ]), new Map()));
    await Promise.all(behov.filter((d) => !perDag.has(d)).map((d) => spelForDatum(d, 3600).then((l) => perDag.set(d, l.map((x) => x.typ))).catch(() => perDag.set(d, []))));
    for (const t of utan) {
      for (let d = 0; d <= 3 && !t.datum; d++) {
        const dag = sthlm(new Date(t.pub).getTime() + d * 864e5);
        if ((perDag.get(dag) || []).includes(t.spel)) t.datum = dag;
      }
    }
  }
  return { tips, omgangar, svar };
}
