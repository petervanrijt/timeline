# Timeline

**Versie: v2 (11 december 2026)**

Timeline is één HTML-bestand (`index.html`) waarmee je per project een tijdlijn van taken bijhoudt en toont: een balk per taak, over hele jaren, in maanden of kwartalen. De pagina werkt volledig offline, zonder server, bouwstap of externe packages.

## Gebruik

1. Open `index.html` met een dubbelklik in Edge of Chrome.
2. Klik op **Map kiezen** en kies de map waarin je projecten staan (of komen te staan). De browser vraagt toestemming om in die map te lezen en te schrijven; die toestemming geldt per sessie.
3. Maak een project met **Nieuw project**, zet er taken in met **Taak toevoegen**, en klik op **Opslaan**.
4. Wissel tussen **Maanden** en **Kwartalen**. Afdrukken (of bewaren als pdf) geeft alleen de naam van het project, de tijdlijn en de legenda.

### Werken zonder map (telefoon, Firefox, Safari, Brave)

Kan de browser niet rechtstreeks in een map werken, dan toont het startscherm **Bestanden kiezen** en **Nieuw project** in plaats van Map kiezen.

1. Kies de `.md`-bestanden van je projecten (andere bestanden slaat de pagina over), of begin met **Nieuw project**.
2. Bewerk taken en projecten zoals altijd.
3. Klik op **Downloaden** (de plaats van Opslaan): je krijgt het project als bestand in je downloads. Zet dat zelf op de plaats van het oude bestand. Downloaden kan zo vaak als je wilt.

Wat er zonder map niet is: de reservekopie van niet-opgeslagen werk, en de controle of het bestand buiten de pagina is gewijzigd. De pagina waarschuwt bij het sluiten (waar de browser dat toelaat) en vraagt het eerst als je andere bestanden kiest terwijl er werk is dat nog niet is gedownload.

### Browsers

| Browser | Wat kan |
| --- | --- |
| Edge, Chrome (computer) | Werken in een map: Opslaan, reservekopie, controle op wijzigingen van buitenaf (File System Access API). |
| Brave (computer) | Standaard zonder map (Downloaden). Werken in een map kan na het aanzetten van *File System Access API* op `brave://flags` en opnieuw starten. |
| Firefox, Safari, en browsers op een telefoon | Zonder map: Bestanden kiezen, bewerken, Downloaden. |

### Het projectbestand

Elk project is één markdown-bestand (`<naam>.md`) in de gekozen map. De titel is de eerste regel met `# `; de taken staan in de eerste tabel met de kolommen Taak, Begin en Einde.

```markdown
# Website vernieuwen

| Taak | Begin | Einde | Status | Eigenaar | Toelichting |
| --- | --- | --- | --- | --- | --- |
| Ontwerp | 2027-01 | 2027-03 | bezig | Anna | Eerste schetsen |
| Bouw | 2027-Q2 | 2027-Q3 | gepland | Bram | |
```

- Begin en einde: een maand (`2027-03`) of een kwartaal (`2027-Q2`; ook `K2`, kleine letters en `2027-3` worden gelezen). Per taak mag je mengen.
- Status: `gepland`, `bezig` of `klaar`. Eigenaar en toelichting zijn vrije tekst.
- Een rechte streep in een tekst schrijf je als `\|`.
- Alles wat verder in het bestand staat (eigen tekst, extra kolommen, de volgorde van de kolommen, CRLF, een BOM) blijft staan. De pagina wijzigt alleen de regel van de taak die je wijzigt.
- Naast een project met niet-opgeslagen werk staat tijdelijk `<naam>.md.concept` (de reservekopie). Die verdwijnt bij opslaan of weggooien.

## Architectuur

`index.html` bevat de CSS, de HTML en vier scripts, herkenbaar aan `data-deel`:

| Deel | Inhoud | DOM |
| --- | --- | --- |
| `gedeeld` | `window.TIMELINE = { hulp, kern }`, `TIMELINE.hulp.esc` | nee |
| `gegevens-kern` | `TIMELINE.gegevens`: de gegevenslaag, de enige plek met bestandsacties | nee |
| `tijdlijn-kern` | `TIMELINE.kern.tijdlijn`: perioden, het bestand ontleden en bewerken, het model van de tijdlijn, en alle HTML als tekst (`teken…`) | nee |
| `tijdlijn` | het schermdeel: toestand, vensters, klikacties (`ACTIES`, `INDIENEN`) | ja |

- **Content-Security-Policy** (als `<meta>`): `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'`. Geen netwerk, geen browseropslag.
- **Klikacties** lopen via één tabel: `data-act` → `ACTIES`, formulieren via `data-indien` → `INDIENEN`.
- **HTML uit gegevens** komt alleen uit de `teken…`-functies van de kern; elke tekst van de gebruiker gaat eerst door `esc`.

### De gegevenslaag (`TIMELINE.gegevens`)

`open(map, { alleenLezen })` geeft `{ alleenLezen, lijst, lees, schrijf, verwijder }`; `vanBestanden(files)` maakt van losse, gekozen bestanden een map om alleen te lezen, voor browsers zonder map-kiezer.

**Zonder map (sinds v2).** De pagina opent de gekozen bestanden via die alleen-lezen laag en houdt de werkversie in het geheugen. De gegevenslaag schrijft dan nooit; het schermdeel herkent de stand aan `laag.alleenLezen` (`zonderMap()`) en biedt het project aan als download (`leverDownload`: een `Blob` met een tijdelijk `blob:`-adres en een link met `download`; de enige plek die dat doet, bewaakt door de structuurtest). Een nieuw project heeft dan `basis: null` tot het is gedownload. Wat de knoppen en teksten zeggen (Opslaan of Downloaden, wanneer het kan) beslist de kern in `opslagStand(zonderMap, gewijzigd)`. De tekst gaat ongewijzigd in de download: een BOM en CRLF blijven.

| Garantie | Hoe |
| --- | --- |
| Om de beurt per bestand | een wachtrij per bestandsnaam (zonder verschil in hoofdletters) |
| Nooit stil overschrijven | opnieuw lezen vlak voor het schrijven; wijkt het af van `basis`, dan uitkomst `conflict` |
| Alleen schrijven als er iets verandert | uitkomst `ongewijzigd` |
| Teruglezen en vergelijken | wijkt het af: één nieuwe poging, daarna de oude inhoud terug (`schrijffout`, met `hersteld`) |
| Een leesfout is geen leeg bestand | `leesfout` met reden `onleesbaar` of `geen-utf8` (strikte UTF-8); zo'n bestand wordt niet getoond en niet geschreven |
| Rem op leegmaken | `geweigerd` (`leegmaken`) als een bestand leeg of bijna leeg wordt, tenzij `magLeeg` |
| Laat staan wat de pagina niet kent | BOM en regeleinden blijven; de kern wijzigt alleen de regel van de taak |

Uitkomsten: lezen `gelezen` · `bestaat-niet` · `leesfout`; schrijven `geschreven` · `ongewijzigd` · `conflict` · `geweigerd` · `schrijffout`; verwijderen `verwijderd` (en dezelfde weigeringen).

### Keuzes

| Keuze | Wie |
| --- | --- |
| Een map met één markdown-bestand per project | gebruiker |
| Bewust opslaan, met een reservekopie van niet-opgeslagen werk naast het bestand en een vraag bij het openen | gebruiker |
| Per taak een maand of een kwartaal als begin en einde | gebruiker |
| Velden per taak: status, eigenaar, toelichting (geen groepen of mijlpalen) | gebruiker |
| Projectnaam Timeline; aanspreekpunt `TIMELINE`, omgevingsvariabelen `TIMELINE_…` | Claude |
| Het bestand heet `index.html` (tot 11 december 2026 `timeline.html`) | gebruiker |
| De tijdlijn loopt over hele jaren; tot en met 24 maanden standaard in maanden, daarboven in kwartalen | Claude |
| De periode staat alleen in de balk als ze past; ze staat altijd onder de naam van de taak | Claude |
| Zonder map-kiezer (telefoon, Firefox, Safari, Brave): bewerken met losse bestanden en opslaan als download (v2; v1 kon daar alleen bekijken) | gebruiker (akkoord op het voorstel) |
| Zonder map kan Downloaden altijd, ook zonder nieuwe wijziging: de pagina ziet niet of een download is aangekomen | Claude |
| Zonder map geen rem op leegmaken en geen vraag bij een wijziging van buitenaf: het oude bestand blijft bestaan tot de gebruiker het zelf vervangt | Claude |
| Alleen downloaden, niet delen (Web Share): niet vast te stellen dat `.md`-bestanden daar gedeeld mogen worden, en niet te testen zonder telefoon | Claude |
| Het bestandsveld heeft geen filter (`accept`): op een telefoon zijn `.md`-bestanden met een filter mogelijk niet te kiezen; de pagina filtert zelf op `.md` | Claude |
| De weergave zonder knoppen ("alleen bekijken") is vervallen: er is geen stand meer waarin ze voorkomt | Claude |
| Bij een wijziging van buitenaf: vragen (annuleren, de versie uit het bestand laden, mijn versie opslaan), niet samenvoegen | Claude |
| Licht en donker volgen het systeem; een eigen afdrukweergave | Claude |

## Versies

| Versie | Datum | Wat er technisch is veranderd |
| --- | --- | --- |
| v1 | 10 dec 2026 | Eerste versie (stap 0 en de eerste iteratie): het HTML-bestand met de vier delen, de gegevenslaag, de tijdlijn in maanden en kwartalen, de vensters voor taak, project, vraag, hulp en versies, de reservekopie, de terugval "alleen bekijken", en de volledige testopzet. De drie testhulpen uit het vorige project zijn omgezet naar Timeline (namen, `KERN_DELEN`, geen dekkingsmeting, geen vaste wachttijden, een echte muisklik, een donkere modus, de vaste klok ook in Node). |
| v1 (inhoud ongewijzigd) | 11 dec 2026 | Het bestand is hernoemd van `timeline.html` naar `index.html` (keuze van de gebruiker). De inhoud is byte voor byte gelijk, dus er is geen nieuwe versie en geen release note. De testhulp `laad.js` zoekt nu standaard `index.html`. |
| v2 | 11 dec 2026 | Werken zonder map. Kern: `opslagStand` (nieuw); `tekenTijdlijn` heeft geen optie `bewerkbaar` meer (de tak zonder knoppen was na deze wijziging onbereikbaar en is in dezelfde versie opgeruimd). Schermdeel: `zonderMap()`, `leverDownload`, `kiesBestanden` (vraag bij niet-gedownload werk), `voegProjectToe`, een nieuw project met `basis: null`, weggooien van zo'n project, Nieuw project op het startscherm; `alleenLezen()` en het verbergen van de bewerkknoppen zijn weg. Het bestandsveld heeft geen `accept` meer en wordt na het kiezen leeggemaakt. `body[data-map]` is `geen`, `bestanden` of `schrijven` (was `lezen`). Gouden uitkomst `model.json` opnieuw vastgelegd, 3 verschillen, alle bedoeld: `htmlKwartalenBekijken` vervalt, `htmlKwartalen` en `opslag` zijn nieuw. Tests: nieuw bestand `zondermap.browser.test.js`; de herlaadhulp `herlaadMetKiezer` staat nu in `tests/hulp/nepmap.js`; onzichtbare tekens in drie oudere testbestanden zijn als `\uFEFF`-escapes geschreven. |

## Tests

Vereist: Node 22 of hoger. Geen externe packages. De browsertests gebruiken een Chromium-browser die al op de computer staat (hier: Brave), zonder venster, met een tijdelijk profiel in `.tmp/`; is er geen browser, dan slaan ze zichzelf over.

```sh
node --test "tests/**/*.test.js"                              # de volledige suite
node --test tests/structuur.test.js                           # één testbestand
node --test --test-name-pattern="rem op leegmaken" tests/gegevens.test.js
TIMELINE_BESTAND="$PWD/.tmp/vorige.html" node --test "tests/**/*.test.js"   # een ander HTML-bestand
node --test --test-concurrency=1 "tests/**/*.browser.test.js" # browsertests één bestand tegelijk
node tests/gouden/maak.js            # de gouden uitkomsten vergelijken (--schrijf legt ze opnieuw vast)
node tests/hulp/schermafbeelding.js  # schermafbeeldingen in .tmp/schermafbeeldingen/
```

Omgevingsvariabelen: `TIMELINE_BESTAND` (ander HTML-bestand), `TIMELINE_BROWSER` (pad van de browser; een pad dat niet bestaat slaat de browsertests over), `TIMELINE_ECHTE_KLOK=1` (de vaste klok uit). De klok van de tests staat op 29 november 2026, 12:00.

**Stand bij v2: 111 tests, waarvan 111 geslaagd, 0 mislukt, 0 todo, 0 overgeslagen.** (v1: 106.)

| Testbestand | Tests | Wat het bewaakt |
| --- | --- | --- |
| `tests/laden.test.js` | 4 | Rooktest: de hele pagina in een nep-DOM, de volgorde van de delen, openen met de nagebootste map, een onleesbare map |
| `tests/structuur.test.js` | 22 | De CSP, geen netwerk, geen browseropslag, geen `alert`/`confirm`, `innerHTML` alleen uit `teken…`, kernen DOM-vrij, bestanden alleen via de gegevenslaag, een download van één plek en een bestandsveld zonder filter, acties en id's, release notes, hulp, CSS (geen dubbele selectors, lettergroottes en kleuren via variabelen), geen onzichtbare tekens |
| `tests/tijdlijn.test.js` | 34 | De kern: perioden, ontleden, taken zetten en verwijderen, het model, de HTML, `opslagStand`, ontsnappen, grote invoer (10.000 taken, regels van 10.000 tekens) |
| `tests/gegevens.test.js` | 18 | Alle garanties van de gegevenslaag, met de nagebootste map |
| `tests/gouden.test.js` | 4 | De gouden uitkomsten in `tests/gouden/*.json` (model, bewerkingen, de reeks op de gegevenslaag) |
| `tests/pagina.browser.test.js` | 5 | Openen en meten op 1280 en 400 px, licht en donker, het startscherm met en zonder map-kiezer, de vensters Hulp en Versies |
| `tests/zondermap.browser.test.js` | 4 | Zonder map-kiezer: bestanden kiezen via het bestandsveld, bewerken, een echte download (in `.tmp/downloads/`, byte voor byte vergeleken, met BOM en CRLF), opnieuw downloaden, een nieuw project vanaf het startscherm, weggooien, de vraag bij andere bestanden kiezen, en telefoonbreedte |
| `tests/tijdlijn.browser.test.js` | 20 | Met de nagebootste map: de tijdlijn meten, taken toevoegen, wijzigen en verwijderen, opslaan, de reservekopie, een wijziging van buitenaf, de rem op leegmaken, een schrijffout, een nieuw project, onleesbare bestanden, tekst blijft tekst, telefoon, donker, afdrukken, de waarschuwing bij sluiten, en de gegevenslaag in de browser gelijk aan Node |

Hulpen in `tests/hulp/`: `laad.js` (de scripts uit het HTML-bestand, de kernen in Node, de nep-DOM, `pagina()` met de vaste klok), `browser.js` (de browser starten en aansturen: `evalJs`, `wachtTot`, `klik`, `cdp`), `nepmap.js` (de nagebootste map, `openMetNepMap`, `herlaadMetKiezer`, `nepReeks`), `schermafbeelding.js`.

**Bewijs dat de tests iets vangen (v1).** Er is geen vorige versie. In plaats daarvan is de volledige suite gedraaid op 14 kopieën van het HTML-bestand met elk één opzettelijke fout (stil overschrijven, een leesfout als leeg, niet teruglezen, geen rem op leegmaken, een naam zonder `esc`, een kwartaal een maand te kort, CRLF kwijt, geen reservekopie, een onveilige standaardkeuze, opslaan zonder basis, namen die meeschuiven, een losse lettergrootte, een netwerkverzoek, een release note zonder handmatige actie). Alle 14 werden gevangen, door 1 tot 7 tests per fout.

**Bewijs op de vorige versie (v2).** De nieuwe en gewijzigde tests (`zondermap.browser`, `tijdlijn`, `structuur`, `pagina.browser`) zijn gedraaid op een kopie van v1: 10 mislukt van 65, waaronder alle vier de tests voor werken zonder map, `opslagStand`, de structuurtest voor de download en de hulp.

**Niet getest (v2):** een echte telefoon. De browsertests draaien in Brave op de Mac, zonder map-kiezer en op 400 px breed; of het kiezen van bestanden en het downloaden op Android of iOS precies zo werken (ook als de pagina vanaf een `content://`-adres is geopend), is niet vastgesteld.

## Git

- Tak `main`, remote `origin` op GitHub. Vastleggen gebeurt lokaal; pushen alleen op verzoek van de gebruiker (voor het eerst gedaan op 10 december 2026, na v1).
- Niet in git (`.gitignore`): `.tmp/`, `CLAUDE.md`, `CLAUDE.local.md` en `.DS_Store`. De twee `.DS_Store`-bestanden die erin stonden, zijn op 10 december 2026 uit git gehaald (akkoord van de gebruiker); op schijf blijven ze staan.

## Handmatige acties

- **v2:** geen eenmalige actie. Werk je zonder map, zet dan na elke keer Downloaden het bestand zelf op de plaats van het oude. Probeer het één keer op je telefoon: bestand kiezen, taak toevoegen, Downloaden.
- **11 dec 2026 (hernoemen):** open voortaan `index.html`; een snelkoppeling of bladwijzer naar `timeline.html` werkt niet meer.
- **v1:** bewerken werkt alleen in een browser met de File System Access API. Op deze computer is Brave de enige Chromium-browser; zet daar op `brave://flags` de instelling *File System Access API* aan en start Brave opnieuw, of gebruik Edge of Chrome.

## Backlog

Open punten (nog niet gebouwd):

- Een project hernoemen of verwijderen vanuit de pagina.
- Bewaking op wijzigingen van buitenaf terwijl de pagina open staat (nu merkt de pagina het bij opslaan).
- Taken van volgorde wisselen (nu: de volgorde van de regels in het bestand).
- Groepen of fasen, en mijlpalen.
- Zonder map: het project delen met een andere app (Web Share) in plaats van downloaden, als dat op een telefoon blijkt te werken.
- Zonder map: merken dat het gekozen bestand intussen is gewijzigd.
- Een stand "alleen bekijken" (zonder knoppen) voor wie een tijdlijn alleen toont; vervallen in v2.
- De laatst gekozen map onthouden kan niet zonder browseropslag; je kiest de map bij elk bezoek opnieuw.

Bekende fouten: geen.

Voorstellen die op een besluit wachten:

- **Dode code in de testhulpen** (meegekomen uit het vorige project, door geen test gebruikt): `nieuwTab()` en `paginaDatum()` in `tests/hulp/browser.js`, `haal()` in de uitkomst van `kern()` in `tests/hulp/laad.js`, en de exports `PROFIELMAP` (browser.js), `NAAM`, `nepDom` en `minimaleOmgeving` (laad.js; alleen binnen het eigen bestand gebruikt).
- **CSS samenvoegen:** `button.tl-taak` kan bij `.tl-taak`, nu de naam van een taak altijd een knop is. Geen dode code; wel een verplaatsing, dus met meten vóór en na.
- **Voorbereid, nog niet gebruikt:** `verwijder` van de gegevenslaag met een `basis` (een projectbestand verwijderen); de pagina verwijdert nu alleen reservekopieën. Hoort bij "een project verwijderen" in de backlog.
