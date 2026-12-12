# Rekbanken

Dina egna rekar om travhästar, framme när hästen startar.

- **Omgång**: klistra in startlistan, så visas dina tidigare rekar om varje häst i loppet.
- **Ny rek**: skriv in en rek. Datum, bana och lopp ligger kvar mellan hästarna.
- **Hästkort**: alla rekar om en häst i tidsordning, med resultat och hur ofta "Stark" blev topp 3.
- **Sök**: sök på häst eller ord i kommentarerna.

Byggd med Next.js och Supabase (databas och inloggning). Den kan köras gratis på Vercel.

---

## Kom igång (cirka 15 minuter)

### 1. Supabase (databasen)
1. Skapa ett konto på [supabase.com](https://supabase.com) och gör ett nytt projekt. Välj region Stockholm eller Frankfurt.
2. Gå till **SQL Editor → New query**, klistra in allt från `supabase/schema.sql` och tryck **Run**.
3. Gå till **Authentication → Sign In / Providers** och stäng av **Allow new users to sign up**, så att ingen annan kan skapa konto.
4. Gå till **Authentication → Users → Add user → Create new user** och lägg in din väns e-post och ett lösenord. Kryssa i **Auto Confirm User**.
5. Gå till **Project Settings → API** och kopiera **Project URL** och **anon public key**.

### 2. Vercel (appen på nätet)
1. Logga in på [vercel.com](https://vercel.com) med ditt GitHub-konto.
2. **Add New → Project** och välj repot `rekbanken`.
3. Under **Environment Variables** lägger du in:
   - `NEXT_PUBLIC_SUPABASE_URL`: Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: anon public key
4. Tryck **Deploy**. Efter en minut har du en adress, till exempel `rekbanken.vercel.app`.
5. (Valfritt) Lägg till en egen domän under **Settings → Domains**.

### 3. Lämna över
Ge din vän adressen, e-posten och lösenordet. I mobilen öppnar han sidan och väljer **Dela → Lägg till på hemskärmen**, så fungerar den som en app.

---

## Läsa in de gamla Word-filerna

```bash
pip install python-docx requests
python scripts/importera_word.py sökväg/till/wordmappen
```

Det skapar `rekar.csv`. **Öppna den och kontrollera raderna.** Tolkningen är en första version och justeras efter hur hans filer faktiskt ser ut. Ändra eller ta bort felaktiga rader. Flera taggar skrivs med semikolon emellan.

Ladda sedan upp:

```bash
SUPABASE_URL=https://xxx.supabase.co \
SUPABASE_SERVICE_KEY=service_role-nyckeln \
USER_ID=din-väns-user-uid \
python scripts/ladda_upp.py rekar.csv
```

- `service_role`-nyckeln finns under Project Settings → API. Den ger full åtkomst, så lägg den aldrig i koden eller på Vercel.
- `USER_ID` finns under Authentication → Users. Klicka på användaren och kopiera User UID.

Gamla `.doc`-filer behöver sparas om som `.docx` i Word först.

## Köra lokalt

```bash
cp .env.example .env.local   # fyll i URL och anon-nyckel
npm install
npm run dev
```

## Startlistans format

En rad per häst som börjar med startnummer. Rader som `V75-1`, `Lopp 3` eller `Avd 2` startar ett nytt lopp.

```
V75-1
1 Kvällsbris Ås   K. Lindqvist
2 Tindra Bok   J. Holm
```

Det som står efter två mellanslag, en tabb eller " - " visas som kusk- eller tränarinfo.

## Nästa steg
- Hämta startlistor och resultat automatiskt från ATG.
- Justera Word-inläsningen efter riktiga filer.
