// Vad är nytt i Rekbanken. Nyast först. Lägg till en rad här när något ändras som syns för den som använder sidan.
// tid: när ändringen gick ut (svensk tid). lank: var man hittar den (valfritt).
export const NYHETER = [
  { tid: '2026-12-30T17:50', titel: 'Bygg system från experterna eller analysen', text: 'Överst i Bygg system väljer du vad systemet ska utgå från: din egen rankning, experternas tips från nätet eller analysens vinstchans. De mest tippade eller mest troliga hästarna blir A, nästa B och resten C. Du kan fortfarande klicka hästar in och ut.', lank: '/system' },
  { tid: '2026-12-30T17:40', titel: 'Experternas ranking', text: 'Under loppraden i varje avdelning finns nu en rad Experterna. Tryck på den så ser du vilka hästar tipsen på nätet nämner, i ordning, och om de tipsas som spik, drag eller skräll. Källor som brukar träffa väger mer. Tryck på en häst för att se tipsen och läsa dem hos källan. Raden påverkar inte bedömningen.', lank: '/' },
  { tid: '2026-12-30T17:10', titel: 'Galopper och vad som ändrats', text: 'Har en häst galopperat i minst två av de fem senaste starterna visas en rad i bedömningen. Där står om något är ändrat sedan senast: skor, vagn, kusk eller tränare. Det är ofta så stallet försöker lösa galopperna. Raden påverkar inte bedömningen.', lank: '/' },
  { tid: '2026-12-30T17:05', titel: 'Alla senaste starter på hästkortet', text: 'Starter där hästen kom i mål utan att placera sig saknades i Form och odds på hästkortet. Nu är de med och visas som oplac.', lank: '/' },
  { tid: '2026-12-30T16:25', titel: 'Dina lag på ATG', text: 'Överst på Tips kan du lägga till de lag du spelar i på ATG Tillsammans. Klistra in länken till laget, så kommer du till lagets andelsspel med ett klick via Köp andel. Listan sparas på ditt konto.', lank: '/tips' },
  { tid: '2026-12-30T16:15', titel: 'Stötta projektet', text: 'Bjud på kaffe heter nu Stötta projektet och ligger kvar i kontomenyn under din bokstav. Rekbanken är privat och sprids bara mellan vänner, och det står nu också på sidan om Rekbanken.', lank: '/om' },
  { tid: '2026-12-29T15:30', titel: 'Reducera systemet', text: 'Under Bygg system kan du nu bocka i Reducera systemet. Välj minst antal A-hästar och högst antal C-hästar per rad, ett spann för summan av spelprocenten och hur många villkor en rad får bryta. Du ser direkt hur många rader som blir kvar, vad det kostar och hur stor del av vinstchansen du behåller. Filen till ATG får en kupong per rad. Utan bocken är systemet som förut.', lank: '/system' },
  { tid: '2026-12-29T12:55', titel: 'Allt om loppet', text: 'Tryck på i på loppraden i Översikt för att se hela propositionen: loppets namn, start, distans, startande, underlag, hela prislistan och alla villkor. I skrivläget står bara det viktigaste: vilka som får starta, tillägg och spårtrappa.', lank: '/' },
  { tid: '2026-12-29T12:45', titel: 'Hela propositionen i skrivläget', text: 'Under varje avdelning i skrivläget står nu loppets namn, förstapriset, villkoren och banans underlag, som i ett propositionshäfte. Dokument du redan har skrivit får raderna när du öppnar dem.', lank: '/' },
  { tid: '2026-12-29T12:40', titel: 'Spik eller gardering', text: 'Raden över hästarna i varje avdelning visar nu hur öppet loppet är: Spikläge när en häst har minst 45 % chans, annars hur många hästar som behövs för att täcka 80 % av chansen. Finns en häst som analysen tror mer på än spelet står den också där. Raden ersätter Statistisk vinnare, som nästan alltid var favoriten.', lank: '/' },
  { tid: '2026-12-29T12:20', titel: 'Översikt och skrivläge', text: 'Omgång och Ny rek är nu samma sida. Under spelen växlar du direkt mellan Översikt och Skrivläge, och dagen, spelet och avdelningen följer med. Ny rek finns därför inte längre i huvudmenyn. På mobilen tar mittknappen dig direkt till skrivläget.', lank: '/' },
  { tid: '2026-12-29T11:40', titel: 'Skriv som i Word', text: 'I rutan där du skriver rekar hoppar Shift+Enter nu till nästa rad, precis som Shift+Tab, utan att dela raden du står på. Ctrl+Z ångrar och Ctrl+Y gör om. Ctrl+B ger fet stil som förut.', lank: '/ny' },
  { tid: '2026-12-29T03:00', titel: 'Om Rekbanken', text: 'En ny sida förklarar vad Rekbanken är för den som inte har ett konto. Länken rekbanken.vercel.app/om kan du skicka till någon som vill veta mer. Inställningar har också fått en enklare lista med länkar.', lank: '/om' },
  { tid: '2026-12-29T01:30', titel: 'Notis om värdespel före start', text: 'Överst på Värde kan du slå på notiser. Du får en notis när ett värdespel fortfarande håller 60 eller 30 minuter före start, när oddset har hunnit sätta sig. Fungerar i telefonen och på datorn, på iPhone när Rekbanken ligger på hemskärmen.', lank: '/varde' },
  { tid: '2026-12-29T01:00', titel: 'Bjud på kaffe', text: 'Rekbanken kostar runt 600 kr i månaden att driva. Vill du bidra hittar du Bjud på kaffe i kontomenyn under din bokstav. På telefonen öppnas Swish direkt med numret ifyllt, på datorn visas en QR-kod att skanna. Allt fungerar lika bra utan.' },
  { tid: '2026-12-29T00:05', titel: 'Välj hur långt bakåt travdatabasen går', text: 'Under Resultat → Travdatabasen väljer du 3, 4 eller 5 år. Appen visar ungefär hur mycket plats fler år tar, eftersom gratisnivån i Supabase har 500 MB.', lank: '/resultat#travdatabasen' },
  { tid: '2026-12-28T23:55', titel: 'Väder i exporten med testdata', text: 'Exporten med testdata får nu vädret vid varje lopp: regn samma dag och dagen före, snö, medel- och lägsta temperatur och högsta vind. Då kan analysen pröva om vädret säger något som oddset missar.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T23:40', titel: 'Hästkortet förklarar analysen', text: 'Under Bedömning står nu vad som gör att analysen skiljer sig från oddset, med hur mycket varje sak flyttar chansen: spåret, skorna, strecket, vilan, åldern, tiderna med mera. Samma förklaring syns när du fäller ut en häst på Omgång.', lank: '/' },
  { tid: '2026-12-28T18:25', titel: 'Rekbanken har fått en logga', text: 'R:et med hästhuvudet syns nu i menyn, på inloggningssidan, i webbläsarfliken och som appikon när du lägger Rekbanken på hemskärmen.', lank: '/' },
  { tid: '2026-12-28T17:40', titel: 'Lugnare Omgång', text: 'Omgång är uppstramad: datum, Lördagsläge och Till idag ligger under ⋯, klara spel samlas i en bricka, spelet har ett eget huvud med avdelningarna som flikar, odds och spelprocent står i en egen kolumn, A/B/C ligger till höger och strukna hästar fälls ihop längst ner. Du tror mer på ligger nu i rankningen.', lank: '/' },
  { tid: '2026-12-28T17:10', titel: 'Ny meny', text: 'Menyn följer hur du jobbar: Omgång, Ny rek, Värde och Tips före start, Resultat och Analys efteråt. Sök har ett eget fält, och Importera, Travdatabasen och Inställningar ligger i kontomenyn under din bokstav. Uppföljning och Statistik heter nu Analys. På mobilen ligger menyn längst ner.', lank: '/uppfoljning' },
  { tid: '2026-12-28T16:20', titel: 'Lämna in systemet som fil på ATG', text: 'På Bygg system finns knappen Ladda ner och gå till ATG. Den laddar ner systemet som fil och öppnar ATG:s filinlämning, där du drar in filen och spelar. Du slipper klicka i hästarna igen.', lank: '/system' },
  { tid: '2026-12-28T16:15', titel: 'Shift+Tab hoppar till nästa rad', text: 'När du skriver rekar under Ny rek flyttar Shift+Tab alltid markören till slutet av nästa rad. På sista raden blir det en ny rad.', lank: '/ny' },
  { tid: '2026-12-28T16:10', titel: 'Omgång har en ny topp', text: 'Dagen står överst med pilar och snabbval för Igår, Idag och Imorgon, och kalendern för andra datum. Dagens spel visas som kort sorterade på starttid, med Klar eller Pågår.' },
  { tid: '2026-12-28T16:00', titel: 'Analysen tränad på två år', text: 'Analysen är omtränad på 23 622 lopp från två år. I testet gav värdespelen 1,20 kr per spelad krona, och för första gången ligger hela felmarginalen (1,06–1,34 kr) över 1 kr.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T15:10', titel: 'Utfälld häst på Omgång lättare att läsa', text: 'Samma nyckeltal som på hästkortet i stället för den långa texten, och klartext vid För och Emot.' },
  { tid: '2026-12-28T15:05', titel: 'Analysen räknar med spåret', text: 'Spelarna undervärderar spår 4–5 i autostart och övervärderar innerspåren och andra ledet. Analysen räknar nu med det, med det spår hästen faktiskt startar från. Den blev lite träffsäkrare och hittar fler värdespel.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T14:15', titel: 'Hästkortet är lättare att läsa', text: 'Den långa texten under bedömningen är ersatt av nyckeltal: starter senaste året, topp 3, segrar och de tre senaste placeringarna. Under Talar för och Talar emot står det i klartext vad siffrorna betyder.' },
  { tid: '2026-12-28T14:05', titel: 'Rätt spår efter strykningar', text: 'När en häst i främre ledet stryks flyttar hästarna utanför in ett spår: spår 1–8 i autostart och 1–5 i voltstart, bara i svenska lopp. ATG visar bara det lottade spåret, så Rekbanken räknar ut det riktiga och skriver till exempel "Spår 2 (flyttat in från 3)". Spårstatistiken följer det nya spåret.' },
  { tid: '2026-12-28T13:50', titel: 'Så fungerar analysen, hela förklaringen', text: 'Sidan förklarar nu exakt vilken data analysen använder och hur mycket varje del väger, vad som inte är med och varför, hur värdespel räknas och hur bra analysen har varit i testerna.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T13:25', titel: 'Travdatabasen sparar tre år', text: 'Travdatabasen sparar nu tre år bakåt i stället för ett. Mer data gör testet av analysen och värdespelen säkrare. Testdatan kan laddas ner för två år.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T13:20', titel: 'Spelformen med i testdatan', text: 'Filen från Ladda ner testdata visar nu vilken spelform strecket kommer från (V75, V64, V5 …), så att analysen kan kontrolleras per spelform.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T07:04', titel: 'Vad är nytt? har en egen knapp', text: 'Knappen Nytt uppe till höger öppnar den här listan, och en orange siffra visar hur många ändringar som är nya. Förslagssidan med glödlampan är borttagen.' },
  { tid: '2026-12-28T06:55', titel: 'Vad är nytt?', text: 'Den här listan, med det som har ändrats i Rekbanken. Det som är nytt sedan du var inne senast är markerat.' },
  { tid: '2026-12-28T05:55', titel: 'Ny flik: Värde', text: 'Alla värdespel idag och de tre kommande dagarna på ett ställe. Tryck på ett lopp för att komma till omgången.', lank: '/varde' },
  { tid: '2026-12-28T05:55', titel: 'Värdespel med tidigt odds märks ut', text: 'Mer än en timme före start är oddset tidigt och ändras ofta mycket. Då står det "tidigt odds" vid värdespelet, med en ljusare färg.' },
  { tid: '2026-12-28T05:47', titel: 'Testa analysen på nya lopp', text: 'En knapp på Så fungerar analysen kör analysen på alla lopp som körts efter att den tränades och jämför med att spela favoriten.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T04:46', titel: 'Fler tipsare', text: 'Tips hämtas nu även från Travnet, Rekat & Klart, Minandel, TravTillsammans och Veckans Travsport.', lank: '/tips' },
  { tid: '2026-12-28T04:23', titel: 'Tipsen sparas av alla', text: 'Alla som är inloggade bidrar till samma tipsdata, och alla ser samma facit för tipsarna.' },
  { tid: '2026-12-28T04:21', titel: 'Uppföljning har ny ordning', text: 'Facit för alla omgångar ligger först: analysen och tipsarna. Dina rekar omgång för omgång kommer längre ner.', lank: '/uppfoljning' },
  { tid: '2026-12-28T03:50', titel: 'Tipsarnas facit', text: 'Hur ofta varje tipsares spikar, skrällar och tippade hästar vann, och vad 1 kr på dem hade gett.', lank: '/uppfoljning' },
  { tid: '2026-12-28T02:51', titel: 'Ny analys med vinstchans', text: 'Analysen räknar fram varje hästs vinstchans i procent, tränad på ett års lopp. Värdespel ersätter Skrällarm: hästar där analysen tror mer än oddset.', lank: '/uppfoljning/analys' },
  { tid: '2026-12-28T00:47', titel: 'Statistisk vinnare', text: 'När ett lopp är analyserat visas statistisk vinnare, 2:a och 3:e på Omgång och på hästkortet.' },
  { tid: '2026-12-28T00:35', titel: 'Bättre utfällning i mobilen', text: 'En utfälld häst tar hela bredden, och raden blir inte längre blåmarkerad när man trycker.' },
  { tid: '2026-12-27T21:47', titel: 'Tipsvideor från YouTube', text: 'Tipsvideor från hela YouTube visas bland tipsen. Knappen Videor visar alla, nyast först.', lank: '/tips' },
  { tid: '2026-12-27T13:49', titel: 'Strukna hästar i rankningen', text: 'En struken häst flyttas ner under Strukna, och procenten fördelas om på de andra.' },
  { tid: '2026-12-27T13:42', titel: 'Fler tipssajter som länkar', text: 'Länkar till sajter vars tips inte kan hämtas ligger bredvid tipsen. På mobilen växlar man mellan Tips och Fler sajter.', lank: '/tips' },
  { tid: '2026-12-27T01:52', titel: 'Fäll ut hästen på Omgång', text: 'Tryck på en häst för att se bedömningen och de senaste starterna direkt i listan.' },
  { tid: '2026-12-26T18:58', titel: 'A B C vid hästen', text: 'Ranka direkt vid varje häst på Omgång. Procenten fylls i automatiskt.' },
  { tid: '2026-12-25T20:15', titel: 'Ny flik: Tips', text: 'Länkar till gratis tips från travsajter och poddar, sorterade per omgång.', lank: '/tips' }
];

const NYCKEL = 'nytt-sett';
const ms = (t) => new Date(t + '+01:00').getTime();

// När man senast såg listan. Första besöket räknas som för en vecka sedan, så att man inte får hela historiken.
export function senastSett() {
  try {
    const v = Number(localStorage.getItem(NYCKEL));
    if (v) return v;
    const forst = Date.now() - 7 * 864e5;
    localStorage.setItem(NYCKEL, String(forst));
    return forst;
  } catch (e) { return Date.now(); }
}
export function markeraSett() { try { localStorage.setItem(NYCKEL, String(Math.max(Date.now(), ...NYHETER.map((n) => ms(n.tid))))); window.dispatchEvent(new Event('nytt-sett')); } catch (e) {} }
export const nyaSedan = (t) => NYHETER.filter((n) => ms(n.tid) > t);
export const tidFor = ms;
