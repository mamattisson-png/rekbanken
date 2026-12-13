// Uppföljning: hans rank och bedömning mot resultatet, avdelning för avdelning.
import { tillState, plockaRank } from './anteckning';

const plats = (r) => (/^\d+$/.test(r || '') ? Number(r) : null);

export function raknaUppfoljning(spel, ant) {
  const p = plockaRank(ant?.text || '');
  const st = tillState(p.text, spel);
  const rank = { ...p.rank, ...(ant?.meta?.rank || {}) };
  const avd = spel.lopp.map((l) => {
    const hastar = l.hastar.map((h) => {
      const v = st[l.avd]?.hastar[h.nr] || {};
      return { ...h, rank: rank[l.avd + ':' + h.nr] || null, betyg: v.betyg || null, kommentar: v.kommentar || '', plats: plats(h.resultat) };
    });
    const vinnare = hastar.find((h) => h.plats === 1) || null;
    const klar = hastar.some((h) => h.resultat && !h.struken);
    const med = hastar.filter((h) => h.rank || h.betyg || h.kommentar)
      .sort((a, b) => ((a.rank ?? 99) - (b.rank ?? 99)) || (a.nr - b.nr));
    const r1 = hastar.find((h) => h.rank === 1);
    let dom = null, domTyp = null;
    if (vinnare) {
      if (r1 && r1.plats === 1) { dom = 'Rank 1 vann'; domTyp = 'trff'; }
      else if (vinnare.rank) { dom = `Vinnaren var Rank ${vinnare.rank}`; domTyp = 'nara'; }
      else if (vinnare.betyg || vinnare.kommentar) { dom = 'Vinnaren hade en rek'; domTyp = 'nara'; }
      else { dom = 'Skräll utan rek'; domTyp = 'skrall'; }
    }
    return { ...l, hastar, vinnare, klar, med, r1, dom, domTyp };
  });
  const klara = avd.filter((a) => a.vinnare);
  const medR1 = klara.filter((a) => a.r1);
  const stark = avd.flatMap((a) => a.hastar.filter((h) => h.betyg === 'Stark' && h.resultat && !h.struken));
  return {
    avd,
    klara: klara.length,
    r1: { vann: medR1.filter((a) => a.r1.plats === 1).length, av: medR1.length },
    topp3rank: { ja: klara.filter((a) => a.vinnare.rank && a.vinnare.rank <= 3).length, av: klara.length },
    stark: { topp: stark.filter((h) => h.plats && h.plats <= 3).length, av: stark.length },
    skrallar: klara.filter((a) => a.domTyp === 'skrall').map((a) => ({ titel: a.titel, odds: a.vinnare.odds, namn: a.vinnare.name }))
  };
}
