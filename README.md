# Fenix medlemsportal

Det här projektet är en lokal WordPress-webbplats med en React-frontend.
WordPress lagrar innehåll och tillhandahåller REST API:et; frontend byggs med
Vite och finns i `app/public/frontend`.

Den här guiden hjälper dig att starta projektet, installera nödvändiga
WordPress-tillägg och skapa testdata utan uppgifter om riktiga personer.

## Krav

- [Local](https://localwp.com/) för lokal WordPress, PHP och MySQL.
- Node.js **20.19 eller senare** (eller **22.12 eller senare**) och npm.
- WordPress-tilläggen i tabellen nedan.

### WordPress-tillägg

| Tillägg | Krävs? | Varför |
|---|---|---|
| Advanced Custom Fields (ACF) | Ja | Fält för bland annat evenemang och medlemsprofiler. |
| Custom Post Type UI (CPT UI) | Ja | Registrerar projektets innehållstyper, exempelvis evenemang. |
| JWT Authentication for WP REST API | Ja | Frontendens inloggning och autentiserade API-anrop använder JWT. Tillägget ingår inte i repot. |
| FluentSMTP | Nej, bara vid e-posttest | Använd en lokal e-postfångare, till exempel Mailpit, i stället för att skicka riktiga mejl. |

WordPress kärnfiler (`wp-admin`, `wp-includes`), tillägg och teman versionshanteras
inte i det här repot. Local installerar WordPress lokalt. Installera ACF och
CPT UI via WordPress-admin; installera JWT-tillägget separat och konfigurera det
enligt dess dokumentation. Projektets egna MU-tillägg och frontend finns i Git.
`app/public/wp-config-sample.php` är en mall. Den riktiga `wp-config.php` ska
stanna lokal och innehålla lokala inställningar; lägg aldrig hemliga nycklar
eller lösenord i Git.

Filerna under `app/public/wp-content/mu-plugins/` är projektets egna
must-use-tillägg. WordPress laddar dem automatiskt; de ska inte aktiveras från
tilläggssidan.

Tillägg och fältgrupper behöver också vara konfigurerade i WordPress. Om du
startar med en tom WordPress-databas behöver du registrera projektets
innehållstyper och ACF-fältgrupper, eller använda en av teamet godkänd och
sanerad lokal databas. Importera inte en databasdump om du inte vet att den är
fri från personuppgifter.

## Starta projektet

1. Installera och öppna Local. Starta den lokala WordPress-sajten
   `fenix-portal`. Kontrollera att adressen är `http://fenix-portal.local`.
2. Kontrollera att WordPress-tilläggen ovan är installerade, aktiverade och
   konfigurerade. JWT-inloggning fungerar inte innan JWT-tillägget är klart.
3. Öppna en terminal i projektet och kör:

   ```powershell
   cd "app\public\frontend"
   npm ci
   npm run dev
   ```

4. Öppna adressen som Vite skriver ut i terminalen, normalt
   `http://localhost:5173/`.

Vite skickar WordPress API-anrop vidare till `http://fenix-portal.local`.
Om din lokala WordPress-adress är en annan, skapa
`app/public/frontend/.env.local` med:

```text
WORDPRESS_PROXY_TARGET=http://din-lokala-wordpress-adress
```

Starta sedan om Vite. Medlemsansökan finns på `/bli-medlem` och
gästanmälan på `/gastanmalan`.

## Skapa testdata utan riktiga personer

Använd alltid en lokal utvecklingsdatabas och helt påhittade uppgifter. Använd
aldrig riktiga medlemmars namn, telefonnummer, e-postadresser, bilder eller
andra personuppgifter. E-postdomänen `.test` är avsedd för tester och tar inte
emot vanlig e-post.

1. I WordPress-admin, skapa en testanvändare, till exempel:
   - Användarnamn: `testmedlem01`
   - Namn: `Testmedlem Ett`
   - E-post: `testmedlem01@example.test`
   - Roll: `Subscriber` (prenumerant/medlem)
   - Lösenord: ett lokalt testlösenord

   Skapa vid behov en separat testadministratör. Avmarkera eventuell inställning
   för att skicka användaruppgifter via e-post.
2. Skapa ett framtida evenemang i WordPress-admin eller via portalens
   evenemangsformulär. Använd exempelvis titeln `TEST - Fenixmöte`, ett datum
   framåt i tiden, platsen `Testlokal` och ett lågt maxantal deltagare.
3. Logga in i portalen med testmedlemmen. Kontrollera att testmedlemmen är
   anmäld automatiskt och prova att avboka. Lägg vid behov till en testgäst, till exempel `Testgäst
   Ett` med adressen `testgast01@example.test`.
4. För att prova den publika gästanmälan på `/gastanmalan` behöver mötet ha en
   anmäld medlem som värd. Välj testmötet och testvärden i formuläret.
5. För att prova medlemsansökan på `/bli-medlem`, fyll i formuläret med
   påhittade uppgifter och en adress under `example.test`.
6. Ta bort testanvändarna och testinnehållet när du är klar, eller återställ
   den lokala databasen.

**E-post:** Anmälningar och administratörsåtgärder kan utlösa e-post. Innan du
provar sådana flöden ska du kontrollera att WordPress inte skickar via en riktig
SMTP-server. Använd en lokal e-postfångare som Mailpit om den finns tillgänglig,
eller stäng av utgående e-post. Att använda en `.test`-adress ersätter inte
denna kontroll.

## Tester och bygg

Kör kommandona från `app/public/frontend`:

```powershell
npm run test:components
npm run test:unit
npm run lint
npm run build
```

Komponenttesterna täcker bland annat registrering och avbokning. API- och
verktygstesterna körs separat med Node.js inbyggda testlöpare.

Se [frontendens README](app/public/frontend/README.md) för information om
projektfunktioner och driftsättning. [AI_LOG.md](AI_LOG.md) innehåller
anteckningar om AI-assisterat utvecklingsarbete.
