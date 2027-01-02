'use client';
import Link from 'next/link';
import { useState } from 'react';
import Tillbaka from '@/components/Tillbaka';
import { exporteraTestdata, testaNyaLopp } from '@/lib/analysTest';
import AnalysFlikar from '@/components/AnalysFlikar';
import { MODELL } from '@/lib/modell';

const datumText = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });

// Så fungerar analysen: hur modellen är tränad, hur bra den var i testet, och nedladdning av data för att träna om den
export default function OmAnalysen() {
  const [dagar, setDagar] = useState(365);
  const [steg, setSteg] = useState('');
  const [kor, setKor] = useState(false);
  const [fel, setFel] = useState('');
  const [klart, setKlart] = useState('');
  const [test, setTest] = useState(null);
  const [testar, setTestar] = useState(false);
  const [testSteg, setTestSteg] = useState('');
  const [testFel, setTestFel] = useState('');

  async function testa() {
    setTestar(true); setTestFel(''); setTest(null);
    try { setTest(await testaNyaLopp(setTestSteg)); } catch (e) { setTestFel(e.message || 'Något gick fel'); }
    setTestar(false); setTestSteg('');
  }
  const pct = (g) => (g.antal ? (Math.round((g.vinst / g.antal) * 1000) / 10).toLocaleString('sv-SE', { minimumFractionDigits: 1 }) + ' %' : '–');
  const kr = (g) => (g.antal ? (g.tillbaka / g.antal).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr' : '–');

  async function laddaNer() {
    setKor(true); setFel(''); setKlart('');
    try {
      const { csv, rader } = await exporteraTestdata(dagar, setSteg);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `rekbanken-testdata-${dagar}d-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setKlart(`Filen är nedladdad med ${rader.toLocaleString('sv-SE')} rader.`);
    } catch (e) { setFel(e.message || 'Något gick fel'); }
    setKor(false); setSteg('');
  }

  return (
    <main style={{ maxWidth: 820 }}><AnalysFlikar />
      <h1 style={{ marginTop: 4 }}>Så fungerar analysen</h1>
      <p style={{ maxWidth: 640, fontSize: 16, margin: '6px 0 14px' }}>
        Analysen ger varje häst en vinstchans i procent. Modellen är tränad på 267 000 starter med XGBoost och blandar modellens bedömning med marknadens odds (Benter-blend). Grunden är oddset, som justeras med det oddset brukar missa: V-spelarnas streck, spåret, barfota, ålder, tillägg och formen. Dina egna rekar påverkar aldrig analysen.
      </p>

      <section className="card pad an-del">
        <h3>Hur analysen räknar</h3>
        <p>Analysen är en statistisk modell som har lärt sig av {MODELL.lopp.toLocaleString('sv-SE')} körda lopp med {MODELL.starter.toLocaleString('sv-SE')} starter ({datumText(MODELL.fran)} – {datumText(MODELL.till)}). Den jämför hästarna i samma lopp med varandra, så en uppgift som är lika för alla, till exempel distansen, ändrar ingenting.</p>
        <ol>
          <li><b>Oddset blir en startchans.</b> Odds 4,00 motsvarar 25 %. Oddsen i loppet räknas om så att de blir 100 % tillsammans.</li>
          <li><b>Varje uppgift flyttar chansen.</b> Barfota runt om ger högre chans, 20 meters tillägg lägre. Tabellen nedan visar hur mycket.</li>
          <li><b>Chanserna räknas om till 100 %.</b> Får en häst högre chans får de andra tillsammans lika mycket lägre.</li>
        </ol>
        <p>Vikterna är inte gissade. Modellen har räknat fram de vikter som stämde bäst med hur loppen faktiskt slutade.</p>
      </section>

      <section className="card pad an-del">
        <h3>Data som är med och vad den väger</h3>
        <p>Oddset väger överlägset mest. Allt annat justerar chansen några procent. Exemplen visar ändringen <b>när allt annat är lika</b> och oddset redan är med. Att något väger lite betyder oftast att oddset redan har räknat in det.</p>
        <div className="an-skrolla"><table className="an-tab an-tre">
          <thead><tr><th>Uppgift</th><th>Vad den mäter</th><th>Så påverkar den chansen</th></tr></thead>
          <tbody>
            <tr><td>Vinnaroddset</td><td>Spelarnas samlade bild av hästen</td><td>Grunden för allt. Långskott får lite lägre chans än oddset säger, eftersom spelarna brukar övervärdera dem.</td></tr>
            <tr><td>V-spelarnas streck mot oddset</td><td>Om hästen är mer eller mindre streckad i V-spelet än vinnaroddset säger</td><td>Dubbelt så streckad: × 1,18. Hälften så streckad: × 0,85. Begränsas till det spann som fanns i träningen.</td></tr>
            <tr><td>Spår i autostart</td><td>Spåret hästen faktiskt startar från, efter strykningar</td><td>Spår 4–5 mot spår 1: × 1,29. Spår 4–5 mot andra ledet: × 1,26. Spelarna övervärderar innerspåren och andra ledet och undervärderar spår 4–5.</td></tr>
            <tr><td>Spår i voltstart</td><td>Spåret hästen startar från</td><td>Spår 1 mot spår 4–5: × 1,12. I volten är det tvärtom: innerspåret undervärderas lite.</td></tr>
            <tr><td>Ålder</td><td>Hästens ålder</td><td>Varje år äldre: × 0,95. En 8-åring mot en 4-åring: × 0,82.</td></tr>
            <tr><td>Barfota idag</td><td>Barfota fram, bak eller runt om</td><td>Runt om: × 1,17. Fram eller bak: × 1,08.</td></tr>
            <tr><td>Tillägg</td><td>Meter tillägg i voltstart</td><td>Varje 20 meter: × 0,90.</td></tr>
            <tr><td>Barfotabyte</td><td>Barfota idag men inte förra starten</td><td>Runt om för första gången: × 1,20 utöver barfota idag.</td></tr>
            <tr><td>Dagar sedan senaste start</td><td>Vila sedan förra loppet</td><td>60 dagar mot 14 dagar: × 0,92.</td></tr>
            <tr><td>Placering senaste fem</td><td>Snittplacering, oplacerad räknas som 9:a</td><td>Snitt 7:a mot snitt 3:a: × 1,13. Spelarna straffar dåliga placeringar lite för hårt.</td></tr>
            <tr><td>Bästa km-tid senaste fem</td><td>Bästa km-tid med samma startsätt, mot loppets mitt</td><td>En sekund snabbare än mitten: × 1,03.</td></tr>
            <tr><td>Galopp senaste fem</td><td>Andel starter med galopp</td><td>Två galopper på fem starter: × 1,04. Spelarna straffar galopp lite för hårt.</td></tr>
            <tr><td>Senaste placering</td><td>Placering i förra starten</td><td>Oplacerad mot seger: × 1,05, av samma skäl.</td></tr>
            <tr><td>Form viktad</td><td>Snittplacering senaste 6, senaste väger mer</td><td>Ny. Bättre form ger högre chans.</td></tr>
            <tr><td>Kusk på banan</td><td>Kuskens vinst% på aktuell bana</td><td>Ny. Stark kusk på banan ger högre chans.</td></tr>
            <tr><td>Spår på banan</td><td>Spårets vinst% på aktuell bana</td><td>Ny. Vissa spår är starkare på vissa banor.</td></tr>
            <tr><td>Km mot median</td><td>Km-tid jämfört med fältets median</td><td>Ny. Snabbare än fältet ger högre chans.</td></tr>
            <tr><td>Antal starter</td><td>Starter i travdatabasen senaste året</td><td>20 starter mot 5: × 0,92. Hästar med få starter undervärderas lite.</td></tr>
            <tr><td>Prispengar per start</td><td>Snitt av intjänade pengar</td><td>100 000 kr mot 10 000 kr per start: × 1,04.</td></tr>
            <tr><td>Ny kusk</td><td>Annan kusk än förra starten</td><td>× 0,95.</td></tr>
            <tr><td>Klassbyte</td><td>Loppets klass mot hästens tidigare lopp</td><td>Nästan ingen effekt.</td></tr>
            <tr><td>Segrar och topp 3</td><td>Andel av starterna senaste året</td><td>Ingen effekt utöver oddset.</td></tr>
            <tr><td>Distans, startsätt, antal hästar</td><td>Loppets villkor</td><td>Ingen effekt, eftersom de är lika för alla i loppet.</td></tr>
          </tbody>
        </table></div>
        <p className="an-liten">Saknas en uppgift, till exempel för en häst utan tidigare starter, används ett vanligt värde. Då bygger chansen främst på oddset.</p>
      </section>

      <section className="card pad an-del">
        <h3>Data som inte är med</h3>
        <p>En del uppgifter är testade och gjorde inte analysen bättre. Andra finns inte att få tag på.</p>
        <div className="an-skrolla"><table className="an-tab">
          <thead><tr><th>Uppgift</th><th>Varför den inte är med</th></tr></thead>
          <tbody>
            <tr><td>Dina egna rekar</td><td>Hålls helt separat med avsikt. Analysen och dina rekar ska vara två olika röster.</td></tr>
            <tr><td>Kuskens och tränarens vinstprocent</td><td>Testad. Ingen förbättring, eftersom oddset redan väger in kusk och tränare.</td></tr>
            <tr><td>Banans eget spårmönster (till exempel open stretch)</td><td>Testad. Ingen förbättring utöver spåret i sig: banor med extra innerspår på upploppet skilde sig inte tydligt från de andra. Spårstatistiken per bana visas ändå vid hästen.</td></tr>
            <tr><td>Spår som flyttats in efter strykning</td><td>Testad. Spelarna räknar redan med flytten, så det finns inget extra att hämta. Analysen använder ändå det nya spåret.</td></tr>
            <tr><td>Tipsarnas spikar och skrällar</td><td>Testad. Analysen blev sämre. Tipsen sparas varje dag och testas igen om ungefär sex månader.</td></tr>
            <tr><td>Streck per spelform</td><td>Testad. Ingen skillnad mot att räkna strecket likadant i V75, V64, V5 och de andra.</td></tr>
            <tr><td>Oddsrörelser före start</td><td>För lite data ännu. Odds och V-procent sparas 60, 30, 15 och 5 minuter före varje svenskt lopp och testas när det finns nog.</td></tr>
            <tr><td>Loppkommentarer (dött spår, utan rygg)</td><td>Finns inte öppet att hämta. Det är just sådant som dina rekar fångar.</td></tr>
            <tr><td>Stam (far och morfar)</td><td>Visas på hästkortet men är inte testad i analysen.</td></tr>
            <tr><td>Väder och banans underlag</td><td>Inte testat.</td></tr>
            <tr><td>Starter utanför travdatabasen</td><td>Analysen ser bara starter i Sverige, Norge, Finland, Danmark och Frankrike.</td></tr>
          </tbody>
        </table></div>
        <p className="an-liten">En mer avancerad modelltyp (beslutsträd, gradient boosting) testades också på lopp från 2019–2023. Den blev inte bättre och används inte.</p>
      </section>

      <section className="card pad an-del">
        <h3>Värdespel</h3>
        <p>En häst är ett värdespel när analysens vinstchans är minst 30 % större än chansen som oddset motsvarar, alltså när chansen gånger oddset blir mer än 1,3, och oddset är högst 20. Ett värdespel betyder att hästen är för högt i oddset enligt analysen, inte att den är den troligaste vinnaren.</p>
        <div className="an-skrolla"><table className="an-tab an-varde">
          <thead><tr><th>Exempel</th><th className="r">Odds</th><th className="r">Oddset motsvarar</th><th className="r">Analysens chans</th><th className="r">Chans × odds</th><th>Värdespel?</th></tr></thead>
          <tbody>
            <tr><td>Häst A</td><td className="r">10,00</td><td className="r">10 %</td><td className="r">14 %</td><td className="r">1,40</td><td>Ja</td></tr>
            <tr><td>Häst B</td><td className="r">3,17</td><td className="r">32 %</td><td className="r">42 %</td><td className="r">1,33</td><td>Ja, men knappt</td></tr>
            <tr><td>Häst C</td><td className="r">2,00</td><td className="r">50 %</td><td className="r">55 %</td><td className="r">1,10</td><td>Nej</td></tr>
            <tr><td>Häst D</td><td className="r">25,00</td><td className="r">4 %</td><td className="r">6 %</td><td className="r">1,50</td><td>Nej, oddset är över 20</td></tr>
          </tbody>
        </table></div>
        <p>Häst B visar hur känsligt det är: faller oddset till 3,05 försvinner värdespelet. Häst D räknas inte, eftersom långskott över odds 20 inte har lönat sig i testerna. Därför ändras värdespelen fram till start.</p>
        <p><b>Tidigt odds.</b> Mer än en timme före start finns lite pengar i vinnarspelet och oddset kan ändras mycket. Då står det ”tidigt odds” vid värdespelet, med en ljusare färg. Analysen är tränad på slutodds, så det är värdespelen nära start som räknas.</p>
        <p><b>Var de syns.</b> Fliken <Link href="/varde">Värde</Link> samlar alla värdespel idag och de tre kommande dagarna. De märks också vid hästen på Omgång och på hästkortet. Med slutodds blir ungefär 3–4 hästar i veckan värdespel i svenska lopp.</p>
      </section>

      <section className="card pad an-del">
        <h3>Statistisk vinnare och bedömningen</h3>
        <p><b>Statistisk vinnare</b> är hästen med högst vinstchans i loppet. Statistisk 2:a och 3:e har näst högst. De visas när alla hästar i loppet som inte är strukna har analyserats.</p>
        <div className="an-skrolla"><table className="an-tab an-smal">
          <thead><tr><th>Vinstchans</th><th>Bedömning</th></tr></thead>
          <tbody>
            <tr><td>35 % eller mer</td><td>Favorit</td></tr>
            <tr><td>18–35 %</td><td>Vinstchans</td></tr>
            <tr><td>8–18 %</td><td>Kan ta en pallplats</td></tr>
            <tr><td>3–8 %</td><td>Outsider</td></tr>
            <tr><td>Under 3 %</td><td>Liten chans</td></tr>
          </tbody>
        </table></div>
        <p>Bara den statistiska vinnaren kan bli Favorit, 2:an och 3:an högst Vinstchans och resten högst Kan ta en pallplats. ”Talar för” och ”Talar emot” på hästkortet visar hästens egna siffror så att du kan läsa hästen. De påverkar inte vinstchansen.</p>
      </section>

      <section className="card pad an-del">
        <div className="hk2-kh"><h3>Hur bra analysen är</h3><span>Lopp den inte tränats på</span></div>
        <p>Analysen hittar vinnaren lite oftare än oddset, och värdespelen har gett mer tillbaka än de kostat. Testet gäller alla 16 003 svenska lopp 2022–2023. Analysen är tränad på senare år och har aldrig sett de loppen.</p>
        <div className="at-tab v" style={{ gridTemplateColumns: 'minmax(0,1.6fr) repeat(2,minmax(0,1fr))', maxWidth: 'none' }}>
          <div className="h" /><div className="h r">Hittade vinnaren</div><div className="h r">1 kr gav</div>
          <div className="at-rad"><div>Spela favoriten (lägst odds)</div><div className="r">39,3 %</div><div className="r">0,85 kr</div></div>
          <div className="at-rad ny"><div>Statistisk vinnare</div><div className="r">40,0 %</div><div className="r">0,89 kr</div></div>
          <div className="at-rad ny"><div>Värdespel, dagens gräns (336 spel)</div><div className="r">17,6 %</div><div className="r">1,35 kr</div></div>
          <div className="at-rad"><div>Värdespel, tidigare gräns 1,2 (1 277 spel)</div><div className="r">15,7 %</div><div className="r">1,04 kr</div></div>
        </div>
        <div className="at-not">
          Med 90 % säkerhet ligger värdespelen med dagens gräns mellan 1,10 och 1,67 kr per spelad krona. Det är få spel, så siffran är osäker. Testet använder oddset vid start, och det vet man inte när man spelar, så i verkligheten blir det något sämre. Samma test med oddset före start görs när det finns några veckors data.
        </div>
      </section>

      <section className="card pad an-del">
        <h3>Bra att veta</h3>
        <ul>
          <li><b>Strukna hästar</b> tas bort, och chanserna räknas om på de hästar som är kvar.</li>
          <li><b>Hästar med få eller inga starter</b> får en chans som främst bygger på oddset. Det står på hästkortet.</li>
          <li><b>Utan odds finns ingen analys.</b> Innan ATG har öppnat spelet visas ingen vinstchans.</li>
          <li><b>Chansen ändras fram till start</b>, eftersom oddset och strecket ändras. Titta igen nära start.</li>
          <li><b>Dina rekar påverkar aldrig analysen.</b> Analysen är en statistisk röst, dina rekar är din egen bedömning.</li>
          <li><b>Analysen är ett hjälpmedel, inte ett löfte.</b> Spela bara för pengar du har råd att förlora.</li>
        </ul>
      </section>

      <section className="card pad" style={{ marginTop: 16 }}>
        <div className="hk2-kh"><h3>Testa på nya lopp</h3>{test?.lopp > 0 && <span>{test.lopp.toLocaleString('sv-SE')} lopp, {datumText(test.fran)} – {datumText(test.till)}</span>}</div>
        <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>Kör analysen på alla lopp i travdatabasen som körts efter att den tränades. Den har aldrig sett de loppen, så det visar hur bra den är på riktigt.</p>
        {!test && <button className="btn alt" onClick={testa} disabled={testar}>{testar ? 'Testar …' : 'Testa på nya lopp'}</button>}
        {testar && <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>{testSteg || 'Startar …'}</div>}
        {testFel && <div style={{ color: '#8b1d1d', fontSize: 14, marginTop: 8 }}>{testFel}</div>}
        {test && test.lopp === 0 && <div className="muted" style={{ fontSize: 14 }}>Inga körda lopp sedan {datumText(test.fran)} ännu. Prova igen om några dagar.</div>}
        {test?.lopp > 0 && (<>
          <div className="at-tab v" style={{ gridTemplateColumns: 'minmax(0,1.6fr) repeat(3,minmax(0,1fr))', maxWidth: 'none' }}>
            <div className="h" /><div className="h r">Spel</div><div className="h r">Hittade vinnaren</div><div className="h r">1 kr gav</div>
            <div className="at-rad"><div>Spela favoriten (lägst odds)</div><div className="r">{test.fav.antal}</div><div className="r">{pct(test.fav)}</div><div className="r">{kr(test.fav)}</div></div>
            <div className="at-rad ny"><div>Statistisk vinnare</div><div className="r">{test.stat.antal}</div><div className="r">{pct(test.stat)}</div><div className="r">{kr(test.stat)}</div></div>
            <div className="at-rad ny"><div>Värdespel</div><div className="r">{test.varde.antal}</div><div className="r">{pct(test.varde)}</div><div className="r">{kr(test.varde)}</div></div>
          </div>
          <div className="at-not">{test.varde.antal < 200
            ? <>Med {test.varde.antal} värdespel är siffran för värdespelen mycket osäker: några enstaka långskott som vinner eller förlorar flyttar den mycket. Först runt 300–400 spel börjar den säga något. Testet använder slutoddset.</>
            : <>Testet använder slutoddset; oddset före start ger troligen lite sämre utfall.</>}</div>
          <button className="btn alt" onClick={testa} disabled={testar} style={{ marginTop: 10 }}>{testar ? 'Testar …' : 'Testa igen'}</button>
        </>)}
      </section>

      <section className="card pad" style={{ marginTop: 16 }}>
        <div className="hk2-kh"><h3>Träna om analysen</h3></div>
        <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>När travdatabasen har fått fler lopp kan analysen tränas om. Ladda ner testdata och skicka filen vidare för träning. 5 år hämtar de äldsta åren från arkivet och tar längre tid.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }}>Lopp från de senaste</span>
          {[120, 365, 730, 1826].map((d) => <button key={d} className={'chip' + (dagar === d ? ' on' : '')} onClick={() => setDagar(d)} disabled={kor}>{d === 730 ? '2 år' : d === 1826 ? '5 år' : d + ' dagarna'}</button>)}
          <button className="btn alt" onClick={laddaNer} disabled={kor} style={{ marginLeft: 'auto' }}>{kor ? 'Arbetar …' : 'Ladda ner testdata'}</button>
        </div>
        {kor && <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>{steg || 'Startar …'} Det kan ta någon minut.</div>}
        {fel && <div style={{ color: '#8b1d1d', fontSize: 14, marginTop: 8 }}>{fel}</div>}
        {klart && <div style={{ color: '#14532d', fontSize: 14, marginTop: 8 }}>{klart}</div>}
      </section>
    </main>
  );
}
