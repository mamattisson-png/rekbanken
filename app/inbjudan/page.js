'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { sparaKod, lasKod } from '@/lib/inbjudan';

// Sidan man kommer till från en inbjudningslänk: /inbjudan?kod=ABCD2345
export default function Inbjudan() {
  const [kod, setKod] = useState(null);
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get('kod');
    if (k) sparaKod(k);
    setKod(k || lasKod());
  }, []);

  return (
    <main className="inb">
      <div className="inb-kort">
        <div className="inb-logga"><img src="/logga-r-gron.svg" alt="" /><span>Rekbanken</span></div>
        <div className="inb-etikett">Personlig inbjudan</div>
        <h1>Grattis, du är inbjuden.</h1>
        <p className="inb-ingress">Rekbanken är ett av de vassaste gratisverktygen för travspel, och bara de som blivit inbjudna kommer in.</p>
        <ul className="inb-lista">
          <li><b>Dina rekar kommer tillbaka.</b><span>Allt du skrivit om en häst dyker upp av sig själv nästa gång den startar.</span></li>
          <li><b>Se var spelet har fel.</b><span>En egen analys räknar fram varje hästs chans och visar vilka som spelas för lågt.</span></li>
          <li><b>Färdiga system till ATG.</b><span>Bygg vanliga eller reducerade system och skicka dem direkt till ATG.</span></li>
        </ul>
        {kod === null ? null : kod ? (
          <>
            <Link className="inb-knapp" href="/login?skapa=1">Skapa ditt konto</Link>
            <Link className="inb-lank" href="/login">Har du redan ett konto? Logga in</Link>
          </>
        ) : (
          <p className="inb-saknas">Länken saknar inbjudningskod. Be den som bjöd in dig om en ny länk.</p>
        )}
        <p className="inb-fot">Inbjudan gäller en person. Rekbanken sprids bara mellan vänner: ju färre som spelar på samma hästar, desto mer betalar de när de går in.</p>
      </div>
    </main>
  );
}
