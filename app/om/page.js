import Link from 'next/link';

export const metadata = { title: 'Rekbanken – dina rekar, framme när hästen startar igen' };

const FORDELAR = [
  { ikon: 'M5 19V9M12 19V5M19 19v-7', rubrik: 'Rekbankens bedömning av varje häst', text: 'Rekbanken räknar ut hur stor chans varje häst har att vinna och visar vad som talar för och emot den.' },
  { ikon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', rubrik: 'Hitta hästar som är bättre än sitt odds', text: 'Rekbanken visar hästar som har större chans att vinna än oddset säger, och kan skicka en notis till din telefon före start.' },
  { ikon: 'M4.5 5.5c0-1.5 3.4-2.8 7.5-2.8s7.5 1.3 7.5 2.8v13c0 1.5-3.4 2.8-7.5 2.8s-7.5-1.3-7.5-2.8zM4.5 5.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8', rubrik: 'Se varje hästs tidigare lopp', text: 'Varje häst har en egen sida med resultaten från de senaste åren: placering, tid, kusk och odds.' },
  { ikon: 'M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h6', rubrik: 'Spara anteckningar om hästar', text: 'När du tittar på trav ser du saker som inte syns i resultatet. Skriv ner dem i Rekbanken, så visas anteckningen automatiskt nästa gång hästen ska springa. Gamla anteckningar i Word kan du importera.' },
  { ikon: 'M4 5h16v14H4zM4 10h16M9 5v14', rubrik: 'Lämna in systemet hos ATG', text: 'Välj hästar till V75, V86 och andra spel. Rekbanken gör en fil av ditt system som du lämnar in hos ATG, så slipper du fylla i allt igen.' },
  { ikon: 'M4 10v4h3l6 4V6L7 10zM16 9a4 4 0 0 1 0 6', rubrik: 'Tips från flera källor', text: 'Tips från travsajter och poddar samlas vid varje häst. Gör du en egen travpodd kan du visa dina anteckningar i helskärm när du sänder.' },
];

export default function Om() {
  return (
    <div className="om">
      <header className="om-topp">
        <span className="om-logga"><img src="/logga-r-ljus.svg" alt="" /><span className="logo-streck" aria-hidden="true" />Rekbanken</span>
        <Link href="/login" className="om-in">Logga in</Link>
      </header>

      <section className="om-hero">
        <div className="om-privat">Privat app · bara via inbjudan från en vän</div>
        <h1>Bygg bättre travsystem</h1>
        <p>Rekbanken är en gratis app som hjälper dig att välja hästar när du spelar på trav. Den sprids bara mellan vänner: ju färre som spelar på samma hästar, desto bättre odds för dem som är med.</p>
        <div className="om-knappar">
          <Link href="/login" className="om-cta">Jag har fått en inbjudan</Link>
        </div>
        <div className="om-siffror">
          <div><b>470 000</b><span>starter att jämföra med</span></div>
          <div><b>23 600</b><span>lopp bakom bedömningen</span></div>
          <div><b>1 klick</b><span>från system till ATG</span></div>
        </div>
      </section>

      <section id="fordelar" className="om-grid">
        {FORDELAR.map((f) => (
          <div key={f.rubrik} className="om-kort"><div className="om-ikon"><svg viewBox="0 0 24 24"><path d={f.ikon} /></svg></div><h3>{f.rubrik}</h3><p>{f.text}</p></div>
        ))}
      </section>


      <section className="om-slut">
        <h2>Gratis att använda</h2>
        <p>Rekbanken är byggd av travfolk, för travfolk. Har du fått länken av en vän är du välkommen in.</p>
        <Link href="/login" className="om-cta">Skapa konto</Link>
        <p className="om-ansvar">Bedömningen är ett hjälpmedel, inte ett löfte. Spela bara för pengar du har råd att förlora. Behöver du stöd: stodlinjen.se, 020-81 91 00.</p>
        <p className="om-ansvar"><Link href="/integritet">Integritetspolicy</Link></p>
      </section>
    </div>
  );
}
