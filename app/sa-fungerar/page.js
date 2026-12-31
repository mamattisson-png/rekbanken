import Link from 'next/link';
import Tillbaka from '@/components/Tillbaka';

export const metadata = { title: 'Så fungerar Rekbanken' };

const DELAR = [
  { bild: '/om/rekar.png', rubrik: 'Rekar som följer hästen', text: 'Skriv en anteckning efter loppet. Nästa gång hästen startar ligger den där igen, på Omgång och på hästkortet.' },
  { bild: '/om/analys.png', rubrik: 'En egen bedömning', text: 'Varje häst får en vinstchans räknad på dess starter senaste året, jämförd med vad oddset säger. Dina rekar påverkar aldrig bedömningen.' },
  { bild: '/om/system.png', rubrik: 'Bygg system', text: 'Utgå från din rankning, experterna, analysen eller värdet. Reducera med villkor eller låt Rekbanken välja raderna, och ladda upp filen hos ATG.' },
  { bild: '/om/uppfoljning.png', rubrik: 'Uppföljning', text: 'Se hur analysen, tipsarna och dina egna system har gått över tid, med insats mot vinst.' },
];

const FAKTA = [
  ['Storfavoriter är underskattade', 'Hästar som oddset ger över 50 %, i snitt 57 %, vinner 63 % av loppen.'],
  ['Skrällar är överspelade', 'Hästar som oddset ger under 2 %, i snitt 1,2 %, vinner bara 0,8 % av loppen.'],
  ['Barfota runt om', 'Vinner 10 % oftare än oddset säger.'],
  ['Spår 4 och 5 bakom bilen', 'Vinner 12–19 % oftare än oddset säger. Spår 1 och 9 vinner mer sällan.'],
];

export default function SaFungerar() {
  return (
    <main className="sf">
      <Tillbaka />
      <div className="eyebrow">Om Rekbanken</div>
      <h1>Så fungerar det</h1>

      <section className="sf-data">
        <div><b>1,9 milj.</b><span>starter i arkivet</span></div>
        <div><b>2011–</b><span>och påfyllt varje dag</span></div>
        <div><b>5 länder</b><span>Sverige, Norge, Danmark, Finland och Frankrike</span></div>
      </section>
      <p className="muted sf-data-text">Resultat, odds, spelprocent, utrustning och kuskar från alla lopp som ATG har sänt. Senaste året används till dagens bedömningar, hela arkivet till att testa och förbättra analysen.</p>

      <div className="sf-delar">
        {DELAR.map((d) => (
          <section key={d.rubrik} className="sf-del">
            <div className="sf-bild"><img src={d.bild} alt="" loading="lazy" /></div>
            <div className="sf-text"><h2>{d.rubrik}</h2><p>{d.text}</p></div>
          </section>
        ))}
      </div>

      <h2 className="sf-fakta-rubrik">Vad datan visar</h2>
      <p className="muted" style={{ marginTop: 0 }}>Från 1,3 miljoner svenska starter i arkivet, 2011–2023.</p>
      <div className="sf-fakta">
        {FAKTA.map(([r, t]) => <div key={r}><b>{r}</b><span>{t}</span></div>)}
      </div>

      <p className="muted sf-fot">Bedömningen är ett hjälpmedel, inte ett löfte. Spela bara för pengar du har råd att förlora. <Link href="/integritet">Integritetspolicy</Link></p>
    </main>
  );
}
