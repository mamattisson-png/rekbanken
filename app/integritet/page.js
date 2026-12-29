import Link from 'next/link';

export const metadata = { title: 'Integritetspolicy – Rekbanken' };

export default function Integritet() {
  return (
    <main style={{ maxWidth: 720, paddingTop: 48, paddingBottom: 64 }}>
      <p><Link href="/om">← Rekbanken</Link></p>
      <h1>Integritetspolicy</h1>
      <p className="muted">Senast ändrad 29 december 2026</p>

      <h3>Vem som ansvarar</h3>
      <p>Rekbanken drivs privat av Mattias Mattisson. Frågor om dina uppgifter skickar du till ma.mattisson@gmail.com.</p>

      <h3>Vilka uppgifter vi sparar</h3>
      <ul>
        <li><b>Ditt konto:</b> e-postadress, och namn om du loggar in med Google. Lösenord sparas aldrig i klartext.</li>
        <li><b>Det du själv skriver in:</b> anteckningar om hästar, rankningar, bevakningar och inställningar.</li>
        <li><b>Notiser:</b> om du slår på notiser sparas en teknisk adress till din webbläsare så att notisen kan skickas.</li>
      </ul>
      <p>Travuppgifter som resultat, odds och startlistor är offentliga uppgifter från ATG och är inte personuppgifter om dig.</p>

      <h3>Varför</h3>
      <p>Uppgifterna används bara för att Rekbanken ska fungera för dig: att du kan logga in, se dina egna anteckningar och få de notiser du har bett om. Ingen annan användare kan se dina anteckningar.</p>

      <h3>Vem som får del av uppgifterna</h3>
      <p>Uppgifterna säljs aldrig och används inte för reklam. De lagras hos de tjänster som driver Rekbanken: Supabase (databas och inloggning) och Vercel (webbplatsen). Loggar du in med Google får vi din e-postadress och ditt namn från Google, inget annat.</p>

      <h3>Hur länge</h3>
      <p>Uppgifterna finns kvar så länge du har ett konto. Vill du att kontot och allt du har skrivit tas bort, mejla ma.mattisson@gmail.com så raderas det. Du kan också ladda ner en säkerhetskopia av dina anteckningar under Resultat och travdatabasen.</p>

      <h3>Dina rättigheter</h3>
      <p>Du har rätt att få veta vilka uppgifter som finns om dig, få dem rättade eller raderade, och att klaga hos Integritetsskyddsmyndigheten (imy.se).</p>
    </main>
  );
}
