# Timeline

**Versie: v16 (12 december 2026)**

Timeline is één HTML-bestand (`index.html`) waarmee je per project een tijdlijn van taken bijhoudt en toont: een balk per taak, over hele jaren, in maanden of kwartalen. De pagina werkt volledig offline, zonder server, bouwstap of externe packages.

## Gebruik

1. Open `index.html` met een dubbelklik in Edge of Chrome.
2. Klik op **Map kiezen** en kies de map waarin je projecten staan (of komen te staan). De browser vraagt toestemming om in die map te lezen en te schrijven; die toestemming geldt per sessie.
3. Maak een project met **Nieuw project**, zet er taken in met **Taak toevoegen**, en klik op **Opslaan**.
4. Wissel tussen **Maanden** en **Kwartalen**.
5. Kies rechtsboven bij **Stijl** hoe de pagina eruitziet: **Standaard** (ruim, met onder elke taak de status, de periode, de eigenaar en de toelichting) of **Compact** (één regel per taak: een stip in de kleur van de status, de naam en de eigenaar). De stijl geldt voor alle projecten tot je de pagina sluit; ze wordt niet onthouden.
6. Klik rechtsboven op **Afdrukken / pdf** (op een smal scherm: de knop met de printer). De browser opent zijn afdrukvenster; kies daar een printer of *Opslaan als pdf*. Op papier staan alleen de naam van het project, de tijdlijn en de legenda, liggend, in de gekozen stijl en altijd in lichte kleuren. Een pdf krijgt de naam van het project. Zet in het afdrukvenster *Kop- en voetteksten* uit als de datum en de plaats van het bestand niet op papier moeten.
7. Klik op het **potlood** naast de naam van het project voor het venster **Project**: een andere naam geven (de naam van het bestand blijft; de nieuwe naam staat in het bestand na Opslaan), **Kopie maken** (een tweede project in een eigen bestand, onder de naam met `(kopie)` erachter) of **Verwijderen**. Verwijderen gooit niets weg: het bestand blijft in de map staan als `<naam>.md.verwijderd`. Haal `.verwijderd` in je verkenner van de naam af en kies de map opnieuw om het project terug te halen. Zonder map gaat het project alleen uit de pagina.
8. In een map kijkt de pagina elke drie seconden of er iets is veranderd. Een bestand dat buiten de pagina is gewijzigd, wordt vanzelf geladen (terug met Ongedaan maken); een nieuw bestand komt in de lijst, een weggehaald bestand gaat eruit. Heb je zelf wijzigingen die niet zijn opgeslagen, dan laadt de pagina niets en kies je boven de tijdlijn: **Versie uit het bestand laden** of **Mijn versie houden**. Zonder map kan dit niet.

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
- Een **mijlpaal** (sinds v4) is een regel met een begin en een leeg einde: één moment, op de tijdlijn een ruit midden in die maand of dat kwartaal. In het taakvenster: het vinkje *Mijlpaal*.
- Een extra kolom **`Fase`** (sinds v5) zegt bij welke fase een taak hoort. Taken met dezelfde fase staan samen onder een kop, in de volgorde waarin de fasen in het bestand voor het eerst voorkomen; ze hoeven in het bestand niet bij elkaar te staan. Heeft een project fasen, dan staan de taken zonder fase onder *Zonder fase*. De pagina zet de kolom er pas bij als je een fase invult.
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

### Stijlen en afdrukken (sinds v3)

- **De stijlen** staan in de kern als `STIJLEN` (`[{ sleutel, naam }]`; de eerste is de standaard). `kiesStijl(sleutel)` geeft een bestaande sleutel terug, anders de standaard; `tekenStijlKeuze()` bouwt de keuzelijst. Het schermdeel houdt de keuze in `staat.stijl` en zet haar op één plek: `document.body.dataset.stijl`.
- **Een stijl is alleen opmaak**: regels onder `body[data-stijl="<sleutel>"]` die variabelen (`--r1`…`--r5`, `--naam-breedte`, `--kolom-min`, `--rij-hoogte`, `--balk-hoogte`, `--knop-hoogte`) en een paar eigenschappen overschrijven. De HTML van de tijdlijn is in elke stijl dezelfde; Compact verbergt de periode en de toelichting onder de naam en maakt van de status een stip. Een stijl heeft geen eigen kleuren en gebruikt de vaste schaal van lettergroottes. **Een stijl toevoegen:** een regel in `STIJLEN`, de regels in de opmaak, een regel in de hulp (`<li>Naam: …`); de structuurtest eist alle drie.
- **De stijl wordt niet bewaard**: er is geen browseropslag, en de stijl is geen eigenschap van een project. Na opnieuw openen staat de pagina op Standaard.
- **Afdrukken** is `window.print()` op één plek (`afdrukken`), alleen met een project open. De pdf maakt de browser zelf, in zijn afdrukvenster; de pagina bouwt geen pdf (dat zou een bibliotheek vragen). Op `beforeprint` zet het schermdeel de titel van de pagina op de naam van het project (de browser gebruikt die als naam van de pdf), op `afterprint` tekent het opnieuw.
- **Op papier:** `@page { size: landscape; }`; de regels onder `@media print` verbergen de balk, de zijbalk, de knoppen en de vensters. De donkere kleuren staan onder `@media screen and (prefers-color-scheme: dark)`, zodat papier altijd licht is; `print-color-adjust: exact` houdt de kleuren van balken, statussen, het raster en de lijn van vandaag ook als de browser achtergronden weglaat.

### De gegevenslaag (`TIMELINE.gegevens`)

`open(map, { alleenLezen })` geeft `{ alleenLezen, lijst, lees, schrijf, verwijder, hernoem }`; `vanBestanden(files)` maakt van losse, gekozen bestanden een map om alleen te lezen, voor browsers zonder map-kiezer.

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
| Wat twee bestanden raakt, gaat als één geheel (sinds v15) | `hernoem(van, naar, { basis })`: eerst de kopie onder de nieuwe naam (teruggelezen en vergeleken), dan het oude bestand weg; staat het oude er daarna nog, dan gaat de kopie weer weg (`schrijffout`, met `hersteld`). Nooit over een bestaand bestand heen (`geweigerd`, `bestaat-al`), nooit wat van buitenaf is gewijzigd of verdwenen (`conflict`). Beide namen worden in een vaste volgorde vastgehouden, zodat twee acties niet op elkaar wachten. Er is één plek die een bestand weghaalt (`haalWeg`) |

Uitkomsten: lezen `gelezen` · `bestaat-niet` · `leesfout`; schrijven `geschreven` · `ongewijzigd` · `conflict` · `geweigerd` · `schrijffout`; verwijderen `verwijderd` (en dezelfde weigeringen). hernoemen `hernoemd` · `conflict` · `geweigerd` (`alleen-lezen`, `bestaat-al`, `zelfde-naam`) · `schrijffout` · `leesfout`.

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
| Rechtsboven een keuze van stijlen, met naast de bestaande de stijl Compact; en een knop om de gekozen stijl als pdf af te drukken (v3) | gebruiker |
| De stijlkeuze is een keuzelijst (er kunnen stijlen bijkomen), met ernaast de knop Afdrukken / pdf; op een smal scherm alleen de keuzelijst en een printer | Claude |
| Compact: één regel per taak (stip van de status, naam, eigenaar); periode en toelichting niet onder de naam maar in de balk, de tooltip en het taakvenster; ook de balk, de zijbalk, de knoppen en de vensters zijn dichter | Claude |
| De stijl geldt voor de hele pagina en alle projecten, en wordt niet onthouden (geen browseropslag; niet in het projectbestand, want het is geen eigenschap van het project) | Claude |
| Een pdf via het afdrukvenster van de browser, niet door de pagina zelf gebouwd (geen bibliotheek, werkt offline en in elke browser) | Claude |
| Papier ligt liggend (`@page`), en is altijd licht, ook vanaf een donker scherm | Claude |
| De 14 functies van v4 tot en met v17 (zie het plan), elk als eigen versie, alles achter elkaar | gebruiker |
| Een mijlpaal is een regel met een begin en een leeg einde (geen nieuwe kolom) (v4) | gebruiker |
| Fasen staan in een kolom `Fase` (één tabel, geen tabel per fase) (v5) | gebruiker |
| De bewaking (v16): de hele map elke 3 seconden opnieuw lezen (eenvoudig en altijd juist; niet op wijzigingstijd, want die is op sommige schijven grof), en meteen als het tabblad weer in beeld komt; geen ronde terwijl er een venster open staat, een balk wordt versleept, een eigen schrijfactie loopt of het tabblad niet in beeld is; zonder eigen werk wordt de nieuwe versie stil geladen (met een melding, en terug te halen met Ongedaan maken); met eigen werk nooit: dan een balk boven de tijdlijn met twee knoppen (geen venster dat onverwacht opent); Mijn versie houden schrijft nog niets, pas Opslaan doet dat; een open project of een project met werk waarvan het bestand verdwijnt, blijft in de pagina (`basis` wordt `null`, de reservekopie wordt geschreven) en gaat met Opslaan terug de map in; een ander project zonder werk gaat uit de lijst; een bestand dat even niet te lezen is, verandert niets; meer dan twee wijzigingen in één ronde worden één melding | Claude |
| Het project zelf (v15): één potlood naast de naam opent één venster met de drie handelingen (de werkbalk is al vol); hernoemen is een gewone wijziging van de tekst (ongedaan te maken, in het bestand na Opslaan) en raakt de bestandsnaam niet; een kopie krijgt de werkversie zoals ze nu in de pagina staat (ook wat nog niet is opgeslagen), heet `Naam (kopie)` of `(kopie 2)`, en staat in een map meteen in een eigen bestand; het verwijderde bestand houdt de inhoud die in het bestand stond (een echte naamswijziging), niet-opgeslagen werk gaat dan verloren en de vraag zegt dat; bestaat `<naam>.md.verwijderd` al, dan komt er `-2` achter; is het bestand buiten de pagina gewijzigd, dan wordt het niet verwijderd; was het al weg, dan gaat het project alleen uit de lijst; terughalen gaat buiten de pagina (naam terugzetten en de map opnieuw kiezen); een onleesbaar bestand is niet te verwijderen (de pagina raakt niet aan wat ze niet kan lezen) | Claude |
| Presentatie (v14): een derde stijl, dus alleen opmaak (de HTML is dezelfde): letters van 16, 18 en 14 px uit de schaal, rijen van 72 px, balken van 32 px; de lijst met projecten, de filterrij (ook de jaren) en de knoppen Ongedaan maken, Opnieuw, Volgorde, Taak toevoegen, Wijzigingen weggooien en Opslaan zijn verborgen; balken, ruiten en taaknamen reageren niet op de muis (`pointer-events: none`), zodat presenteren niets wijzigt; Tijdlijn/Lijst en Maanden/Kwartalen blijven; de kolommen zijn 36 px zodat twee jaar in maanden op 1280 px past; geen sneltoets en geen volledig scherm (dat doet de browser) | Claude |
| De lijst (v13): een tabel in dezelfde kaart als de tijdlijn, met hetzelfde model (filter, sortering, ingeklapte fasen); de keuze Tijdlijn of Lijst geldt voor alle projecten tot de pagina sluit (zoals de stijl); de kolom Komt na staat er alleen als een taak een voorganger heeft; een mijlpaal heeft in de kolom Einde een ruit met het woord Mijlpaal; in de lijst geen pijlen voor de volgorde, geen slepen, geen Maanden/Kwartalen, geen jaren en geen legenda (verborgen met `alleen-tijdlijn`); gekozen jaren gelden niet voor de lijst (alle taken staan er); op een smal scherm schuift de tabel binnen haar kaart; in Compact blijft Te laat als etiket staan | Claude |
| De jaren kiezen (v12): twee keuzelijsten (eerste en laatste jaar) met elk de keuze Automatisch; te kiezen is van vijf jaar voor tot vijf jaar na de taken en vandaag (binnen 1900–2200); het laatste jaar ligt nooit voor het eerste (de kant die je niet koos schuift mee, anders wint het eerste jaar); de keuze geldt per project en tot de pagina sluit; een taak buiten de jaren houdt haar rij en toont alleen haar periode aan de kant waar ze ligt; een afgeknipte kant is niet te verslepen, de andere wel; lijnen van voorgangers lopen niet van of naar een taak buiten beeld en niet vanaf een afgeknipt einde; Filter wissen laat de jaren staan | Claude |
| Zoeken, filteren en sorteren (v11): alleen wat je ziet, het bestand verandert niet; zoeken is op losse woorden die alle moeten voorkomen (naam, eigenaar, toelichting, fase, status, periode; niet de voorganger, dat gaf onverwachte treffers), zonder hoofdletters en zonder patronen; naast de vijf statussen de keuzes Nog niet af en Te laat; de schaal (de jaren) blijft die van het hele project; fasen blijven op hun plaats en een fase zonder treffer staat er niet; een ingeklapte fase blijft ingeklapt (haar kop zegt hoeveel taken passen); zolang er gezocht, gefilterd of gesorteerd wordt zijn er geen pijlen voor de volgorde; bij een ander project begint het filter leeg, de sortering blijft (zoals de stijl); op naam sorteren telt getallen als getal (Testen 2 voor Testen 10) | Claude |
| Slepen (v10): per kolom van de gekozen weergave (in Kwartalen dus per kwartaal) en binnen de jaren die de tijdlijn toont; een kwartaal blijft als kwartaal geschreven als de nieuwe periode weer op een kwartaalgrens valt, anders worden het maanden; een taak blijft minstens één kolom lang; een mijlpaal verschuift alleen als geheel; slepen begint pas na 4 pixels (daaronder is het een klik), met een vinger pas na 450 ms indrukken (anders zou de tijdlijn niet meer te vegen zijn); de rand om te verlengen is 8 pixels, hooguit een derde van de balk; slepen is één stap voor Ongedaan maken; voorgangers schuiven niet mee (keuze van de gebruiker bij v7: alleen waarschuwen) | Claude |
| Ongedaan maken (v9): de hele werkversie per stap (eenvoudig en altijd juist; begrensd op 100 stappen en 5 miljoen tekens); de stappen blijven na Opslaan; ook Wijzigingen weggooien is een stap, zodat die vraag minder zwaar weegt; in- en uitklappen, de weergave en de stijl zijn geen stappen (ze veranderen het project niet); in een tekstveld en met een venster open blijft Ctrl+Z van de browser | Claude |
| Te laat (v8): de grens is de maand (een taak tot en met deze maand is nog niet te laat); vertraagd is een status die je zelf kiest en kan ook te laat zijn; een vervallen taak is nooit te laat, krijgt geen waarschuwing over haar voorganger en blijft meetellen in het aantal taken | Claude |
| De kleuren: Vertraagd oranje-bruin (wit erop leesbaar, en anders dan de lijn van vandaag), Vervallen warm grijs met een gestreepte rand en doorgestreept; te laat in het rood van de gevaarknop. In Compact een rode ring om de stip, omdat een etiket de naam zou wegdrukken | Claude |
| Voorgangers (v7): de naam van de voorganger in de kolom Na (leesbaar in het bestand; een nummer zou verschuiven); een taak hernoemen werkt de kolom Na bij; een taak verwijderen laat de verwijzing staan en meldt "niet gevonden" (de pagina wijzigt nooit meer dan nodig) | Claude |
| Wanneer een waarschuwing: een taak begint in of voor de maand waarin haar voorganger eindigt. Een mijlpaal mag in de maand vallen waarin haar voorganger eindigt, en een taak mag beginnen in de maand van de mijlpaal waar ze na komt | Claude |
| De lijn als losse stukken per rij in plaats van één tekening over de tijdlijn: zo is er geen meting in de pagina nodig en breekt de lijn niet bij een nieuwe bladzijde | Claude |
| De volgorde wijzigen met pijlen per taak en per fase (v6); een taak schuift binnen haar fase; een fase verplaatsen zet de regels van de taken per fase bij elkaar; bij een taak verschijnen de pijlen bij aanwijzen of toetsenbordfocus | Claude |
| Op een scherm zonder aanwijzer (telefoon, tablet) staan de pijlen er pas na een tik op de knop Volgorde: altijd tonen drukte de namen in de smalle kolom weg (gezien in een schermafbeelding) | Claude |
| Fasen in de volgorde waarin ze in het bestand voor het eerst voorkomen; taken zonder fase onder "Zonder fase" zodra er fasen zijn; inklappen staat alleen in het geheugen, per project; hernoemen met een potlood, voor alle taken van de fase; de kolom komt er pas bij als ze nodig is; op een smal scherm geen aantal taken in de kop | Claude |
| Een mijlpaal staat midden in haar maand of kwartaal, als ruit in de kleur van de status; ze wordt apart geteld ("7 taken · 2 mijlpalen"); in het taakvenster een vinkje dat de velden van het einde uitzet | Claude |

## Versies

| Versie | Datum | Wat er technisch is veranderd |
| --- | --- | --- |
| v1 | 10 dec 2026 | Eerste versie (stap 0 en de eerste iteratie): het HTML-bestand met de vier delen, de gegevenslaag, de tijdlijn in maanden en kwartalen, de vensters voor taak, project, vraag, hulp en versies, de reservekopie, de terugval "alleen bekijken", en de volledige testopzet. De drie testhulpen uit het vorige project zijn omgezet naar Timeline (namen, `KERN_DELEN`, geen dekkingsmeting, geen vaste wachttijden, een echte muisklik, een donkere modus, de vaste klok ook in Node). |
| v1 (inhoud ongewijzigd) | 11 dec 2026 | Het bestand is hernoemd van `timeline.html` naar `index.html` (keuze van de gebruiker). De inhoud is byte voor byte gelijk, dus er is geen nieuwe versie en geen release note. De testhulp `laad.js` zoekt nu standaard `index.html`. |
| v2 | 11 dec 2026 | Werken zonder map. Kern: `opslagStand` (nieuw); `tekenTijdlijn` heeft geen optie `bewerkbaar` meer (de tak zonder knoppen was na deze wijziging onbereikbaar en is in dezelfde versie opgeruimd). Schermdeel: `zonderMap()`, `leverDownload`, `kiesBestanden` (vraag bij niet-gedownload werk), `voegProjectToe`, een nieuw project met `basis: null`, weggooien van zo'n project, Nieuw project op het startscherm; `alleenLezen()` en het verbergen van de bewerkknoppen zijn weg. Het bestandsveld heeft geen `accept` meer en wordt na het kiezen leeggemaakt. `body[data-map]` is `geen`, `bestanden` of `schrijven` (was `lezen`). Gouden uitkomst `model.json` opnieuw vastgelegd, 3 verschillen, alle bedoeld: `htmlKwartalenBekijken` vervalt, `htmlKwartalen` en `opslag` zijn nieuw. Tests: nieuw bestand `zondermap.browser.test.js`; de herlaadhulp `herlaadMetKiezer` staat nu in `tests/hulp/nepmap.js`; onzichtbare tekens in drie oudere testbestanden zijn als `\uFEFF`-escapes geschreven. |

| v3 | 11 dec 2026 | Stijlen en afdrukken. Kern: `STIJLEN`, `kiesStijl`, `tekenStijlKeuze` (nieuw). Schermdeel: `staat.stijl`, `body[data-stijl]`, de keuzelijst `#stijl` (een `change`-luisteraar), de actie `afdrukken` (`window.print()`), `afdrukTitel` op `beforeprint` en `teken` op `afterprint`; de knop is uit zonder project. Opmaak: nieuwe variabelen `--rij-hoogte`, `--balk-hoogte` en `--knop-hoogte` in plaats van vaste maten (de stijl Standaard is gemeten op 1280, 800 en 400 px en is gelijk gebleven, op de bovenste balk na); de regels van Compact onder `body[data-stijl="compact"]`; `.stijlkeuze`, `.kies`, `.op-breed`, `.knop svg`; op een smal scherm is de afstand in de bovenste balk 8 in plaats van 12 px (alles eronder staat daardoor 4 px hoger); `@page { size: landscape; }`. Herstel: de donkere kleuren staan nu onder `@media screen and (…)` en `@media print` zet `color-scheme: light` (een afdruk vanaf een donker scherm gaf in de testbrowser lichte letters op wit); de lijn van vandaag in de kop en in de legenda heeft `print-color-adjust: exact`. Gouden uitkomst `model.json` opnieuw vastgelegd, 1 verschil, bedoeld: `stijlen` is nieuw. Tests: nieuw bestand `stijl.browser.test.js`; `schermafbeelding.js` maakt ook de stijl Compact en pdf's. |

| v4 | 11 dec 2026 | Mijlpalen. Kern: `maakTaak` geeft elke taak `mijlpaal` (een geldig begin en een leeg einde; `van` en `tot` zijn dan die van het begin), `controleerTaak` kent `invoer.mijlpaal` (het einde blijft dan leeg), `maakModel` geeft elke rij `mijlpaal` en `midden` en telt mijlpalen apart in de samenvatting, `tekenTijdlijn` tekent een `.tl-ruit` in plaats van een balk. `zetTaak` is niet gewijzigd: een leeg einde schreef het al als lege cel. Schermdeel: het vinkje `#taak-mijlpaal` met `toonMijlpaal` (zet de velden van het einde uit). Opmaak: `.tl-ruit`, `.legenda-ruit`, `.vink`; beide ruiten houden op papier hun kleur. Gouden uitkomsten opnieuw vastgelegd, alle verschillen bedoeld: in `model.json` 35 nieuwe velden (`mijlpaal` per taak, `mijlpaal` en `midden` per rij) en het nieuwe voorbeeld `uitgebreid`; in `bewerkingen.json` 16 nieuwe uitkomsten (het voorbeeld `uitgebreid` en vier bewerkingen met een mijlpaal). Geen bestaande uitkomst is veranderd. |
| v5 | 11 dec 2026 | Fasen. Kern: de kolom `fase` (in `KOLOMMEN`; `KEUZE_KOLOMMEN` zijn kolommen die alleen in een tabel staan als ze worden gebruikt, `VASTE_KOLOMMEN` de zes van een nieuw project), elke taak heeft `fase`; `zetKolom(tekst, kolom, f)` wijzigt één cel in meerdere regels tegelijk; `faseNaam`, `faseNamen`, `hernoemFase`, `tekenFaseKeuze`; `maakModel` kent `opties.dicht` en geeft `fasen` (`[{ naam, label, nrs, dicht, aantal, periode, links, breedte, van, tot }]`, leeg zonder fasen); `tekenTijdlijn` tekent per fase een kop (`.tl-fase`, met `fase-klap` en `fase-bewerk`) en daaronder haar taken. Schermdeel: `staat.dicht` (per project de ingeklapte fasen, alleen in het geheugen), `faseKlap`, `faseOpen`, `faseBewaar`, het venster `#fasevenster`, het veld `#taak-fase` met de voorstellen in `<datalist id="fasen">`. Opmaak: `.tl-fase`, `.tl-fasenaam`, `.tl-fasetel`, `.tl-fasepen`, `.tl-fasebalk`; op een smal scherm staat het aantal taken niet in de kop; het potlood komt niet op papier. Gouden uitkomsten opnieuw vastgelegd, alle verschillen bedoeld: in `model.json` het kenmerk `fase` per taak en per rij, `fasen` per model en `fase` in de kolomindex (32 nieuwe velden buiten het voorbeeld), en het voorbeeld `uitgebreid` is uitgebreid met fasen; in `bewerkingen.json` zijn de 16 uitkomsten van `uitgebreid` anders (het voorbeeld heeft nu de kolom Fase en twee taken meer) en zijn er 11 bijgekomen. Buiten het voorbeeld is geen bestaande uitkomst veranderd; de HTML van een tijdlijn zonder fasen is gelijk gebleven. |
| v6 | 11 dec 2026 | De volgorde wijzigen. Kern: `groepen(project)` (de taken per fase zoals de tijdlijn ze toont; `maakModel` gebruikt haar nu ook), `zetVolgorde(tekst, nrs)` (de regels van de taken wisselen van plaats; elke plaats houdt haar regeleinde), `verplaatsTaak(tekst, nr, richting)` → `{ tekst, nr }` (wisselt met de buur in dezelfde groep), `verplaatsFase(tekst, naam, richting)` (de regels komen per fase bij elkaar); elke rij en elke fase in het model heeft `op` en `neer`; `tekenSchuif` tekent de twee pijlen (`taak-omhoog`, `taak-omlaag`, `fase-omhoog`, `fase-omlaag`). Schermdeel: `taakSchuif`, `faseSchuif`, `focusPijl` (de focus blijft op de pijl van de verplaatste taak of fase), en `staat.schuif` met de knop `#knop-volgorde` en `body[data-schuif]`. Opmaak: `.tl-schuif`, `.tl-pijl`; bij een taak verschijnen de pijlen bij aanwijzen of toetsenbordfocus (`opacity`), in de kop van een fase staan ze er altijd; onder `@media (hover: none)` zijn ze verborgen tot de gebruiker op Volgorde tikt (`.alleen-aanraak`); niet op papier. Gouden uitkomsten opnieuw vastgelegd, alle verschillen bedoeld: in `model.json` `op` en `neer` per rij en per fase, en de HTML van de tijdlijn bevat de pijlen (gecontroleerd: zonder de pijlen is elke HTML gelijk aan die van v5); in `bewerkingen.json` 9 nieuwe uitkomsten voor verplaatsen. |
| v7 | 11 dec 2026 | Taken die op elkaar volgen. Kern: de keuzekolom `Na` (`KOLOMMEN`, `KEUZE_KOLOMMEN`, `KOP.na`) met de naam van één voorganger; `bewaarTaak(tekst, nr, taak)` (wat het taakvenster nu aanroept: `zetTaak`, en bij een nieuwe naam volgen de cellen `Na` van de opvolgers, als precies één taak de oude naam had); `maakModel` zet per rij `na`, `voor` (nummer van de voorganger: de eerste andere taak met die naam), `waarschuwing`, `plaats` (de plek op het scherm; -1 in een ingeklapte fase) en `lijnen`, per fase `plaats` en `lijnen`, en telt `waarschuwingen` (ook in de samenvatting). Een lijn is per rij in stukken geknipt (`stomp`, `onder`, `boven`, `door`, `recht`, `terug`, `in-boven`, `in-onder`), met posities in procenten plus een vaste afstand in px: geen meting in de DOM, klopt bij elke hoogte van een rij en blijft heel op papier. `LIJN_MAX` (5000 gekruiste rijen) begrenst de lijnen in een heel groot project. `tekenLijnen`, `tekenNaKeuze`. Schermdeel: het veld `#taak-na` (Komt na). Opmaak: `.tl-lijn` en een klasse per soort stuk, `.tl-let` (het uitroepteken). De structuurtest leest de soorten stukken uit de kern en eist voor elk een klasse. Gouden uitkomsten opnieuw vastgelegd, alle verschillen bedoeld: de nieuwe velden per taak, rij en fase; het voorbeeld `uitgebreid` heeft nu de kolom Na (28 bestaande bewerkingen daarvan zijn gelijk op die kolom na, en de drie HTML's zijn gelijk zonder de lijnen, de uitroeptekens en de regels Na en Let op; beide nagerekend); 7 nieuwe bewerkingen. Buiten het voorbeeld is geen bestaande uitkomst veranderd. |
| v8 | 11 dec 2026 | Te laat, en twee statussen. Kern: `STATUSSEN` is nu gepland, bezig, vertraagd, klaar, vervallen (`STATUS_LABEL`, `STATUS_AF` = klaar en vervallen); `maakModel` zet per rij `laat` (de uitleg, of leeg: de maand van het einde is voorbij en de status staat niet in `STATUS_AF`), telt `teLaat` (ook in de samenvatting) en slaat de waarschuwing over de voorganger over bij een vervallen taak; `tekenTijdlijn` zet het etiket `.tl-laat`, de klasse `laat` op de status, de balk en de ruit, en `tl-vervallen` op de rij. Opmaak: de variabelen `--vertraagd-…` en `--vervallen-…` (licht en donker), `.status-vertraagd`, `.status-vervallen` (gestreepte rand, doorgestreept), `.tl-balk.laat` (rode rechterrand: een rand komt ook op papier), `.tl-ruit.laat`, in Compact een rode ring om de stip in plaats van het etiket, en `.legenda-laat`. De legenda noemt de vijf statussen en Te laat. Gouden uitkomsten opnieuw vastgelegd: per rij `laat`, per model `teLaat`, een nieuw voorbeeld `standen` en 4 nieuwe bewerkingen; geen bestaande uitkomst is veranderd (33 en 4 verschillen, alle nieuw). |
| v16 | 12 dec 2026 | Wijzigingen van buitenaf merken. Kern: `buitenNamen`, `buitenaf(p, r, naam)` (beslist per bestand: niets, nieuw, laad, gelijk, conflict, rust, weg, los, leesbaar; vervangt nooit werk dat niet is opgeslagen), `buitenMelding`, `buitenStand`. Schermdeel: `kijk()` (één ronde: `lijst`, dan per bestand `lees` via de wachtrij van de gegevenslaag en direct daarna vergelijken en toepassen), `magKijken()`, `buitenKies(houd)`, het veld `buiten` per project, `KIJK_ELKE = 3000`, één `setInterval` en `visibilitychange`; de balk `#buiten` met de acties `buiten-laad` en `buiten-houd`. `voegProjectToe` vervangt een project met dezelfde naam (de bewaking kan een nieuw bestand net zelf hebben gezien); `projectWeg` haalt in een map ook de reservekopie weg (herstel: die bleef achter bij Wijzigingen weggooien van een project zonder bestand). Geen wijziging in de gegevenslaag. Testhulp: `browser.js` vangt `setInterval` van de pagina op (`window.__intervallen`, `window.__tik()`), zodat de timer in een test niet vanzelf loopt. Gouden uitkomsten: één nieuwe sleutel `buiten` (83 gevallen), geen bestaande veranderd. Keuzes: Claude. |
| v15 | 12 dec 2026 | Project hernoemen, kopiëren en verwijderen. Gegevenslaag: `hernoem(van, naar, opties)` (zie de tabel met garanties) en `haalWeg` als enige plek met `removeEntry`. Kern: `VERWIJDERD`, `hernoemProject(tekst, titel)` (de eerste regel met `# `, of een nieuwe regel bovenaan; BOM en regeleinden blijven), `kopieTitel`, `verwijderdNaam`, `verwijderVraag`, `verwijderFout`, `beheerUitleg`. Schermdeel: `projectBeheer`, `projectHernoem`, `projectKopie`, `projectVerwijder`, `projectWeg` (ook gebruikt door Wijzigingen weggooien van een nieuw project; ruimt nu ook de ingeklapte fasen en de gekozen jaren van dat project op); acties `project-beheer`, `project-kopie`, `project-verwijder`, indienen `project-hernoem`; het venster `#beheervenster` en de knop `#knop-project` (klasse `titelpen`, in een nieuwe `div.titelrij` om de `h1`; gemeten op 1280, 900 en 400 px in de drie stijlen: de kop, de werkbalk, het filter en de tijdlijn staan op dezelfde plek als in v14). Gouden uitkomsten: 5 nieuwe bewerkingen en 13 nieuwe uitkomsten in de reeks op de gegevenslaag, geen bestaande veranderd. Keuzes: de gebruiker (hernoemen, terug te halen), verder Claude. |
| v14 | 11 dec 2026 | Presentatiestand: een derde regel in `STIJLEN` (`presentatie`), regels onder `body[data-stijl="presentatie"]` (variabelen, lettergroottes uit de schaal, wat verborgen is, `pointer-events: none` op balken, ruiten en taaknamen) en een regel `Presentatie: …` in de hulp. Geen wijziging in het schermdeel. Gouden uitkomsten: de keuzelijst met stijlen opnieuw vastgelegd (1 uitkomst veranderd: de derde stijl staat erin; 1 nieuw). `tests/hulp/schermafbeelding.js` maakt ook foto's en een pdf in Presentatie. Keuzes: Claude. |
| v13 | 11 dec 2026 | Lijstweergave. Kern: `kiesBeeld`, `tekenLijst(m)` (tabel uit hetzelfde model: `toon`, de fasen als tussenkoppen met `fase-klap`), `tekenBeeld(beeld, m)` (kiest tussen `tekenLijst` en `tekenTijdlijn`; het schermdeel haalt `tekenTijdlijn` niet meer zelf op), en per rij van het model `beginLabel` en `eindeLabel`. Schermdeel: `staat.beeld`, `body[data-beeld]`, de actie `beeld`, twee knoppen `#beeld-tijdlijn` en `#beeld-lijst`; de klasse `alleen-tijdlijn` verbergt in de lijst wat bij de tijdlijn hoort. Gouden uitkomsten: 173 nieuwe bladen (in de bestaande modellen alleen `beginLabel` en `eindeLabel` per taak), geen bestaande veranderd. `tests/hulp/schermafbeelding.js` maakt nu ook foto's van de lijst, het filter en gekozen jaren, en een pdf van de lijst. Keuzes: Claude. |
| v12 | 11 dec 2026 | De jaren van de tijdlijn kiezen. Kern: `kiesJaren(project, vandaag, keuze)` → `{ van, tot, eerste, laatste, autoVan, autoTot, min, max }`; `maakModel` met `opties.periode` (het model krijgt `periode`, en per rij `knip`: `''`, `begin`, `einde`, `beide`, `eerder` of `later`); balken en fasebalken zijn afgeknipt op de jaren; `tekenTijdlijn` geeft een afgeknipte balk de klasse `knip-begin`/`knip-einde` en een taak buiten de jaren een `tl-buiten` met haar periode; `versleep` laat de zichtbare kant van een afgeknipte balk verzetten en klemt op de jaren van het model (zo kan een taak met ruimere jaren naar een later jaar); `tekenJaarKeuze`. Schermdeel: `staat.periode` per project, twee keuzelijsten in de rij `#filter` (dezelfde luisteraar). Gouden uitkomsten: 51 nieuwe bladen (in de bestaande modellen alleen `periode` en `knip`), geen bestaande veranderd. Keuzes: Claude. |
| v11 | 11 dec 2026 | Zoeken, filteren en sorteren. Kern: `kiesFilter(project, f)` (maakt van wat het scherm aanlevert een geldige keuze `{ zoek, status, eigenaar, sorteer }`; eigenaar is `''`, `'-'` of `'='` met de naam), `maakModel` met `opties.filter`: het model krijgt `toon` (de nummers van de taken in de volgorde van het scherm), `filter` (`actief`, `vast`), per fase `toon` en `weg`, en de samenvatting meldt "N van M getoond" en "gesorteerd op …". `tekenTijdlijn` tekent `toon`; lijnen van voorgangers lopen alleen tussen rijen die er staan. Keuzelijsten uit de kern: `tekenFilterStatus`, `tekenSorteerKeuze`, `tekenEigenaarKeuze`. Schermdeel: `staat.filter`, één luisteraar op `input` van de rij `#filter` (bewust niet op `change`: dat komt bij het zoekveld pas bij het verlaten, en opnieuw tekenen haalde dan de knop of taak waarop je klikte onder de muis vandaan; gevonden door de browsertest), actie `filter-wis`, en een melding als een bewaarde taak niet bij het filter past. Gouden uitkomsten: 31 nieuwe bladen (in de bestaande modellen alleen `toon`, `filter`, `weg`; de HTML is gelijk), geen bestaande veranderd. Keuzes: Claude. |
| v10 | 11 dec 2026 | Balken verslepen en verlengen. Kern: `versleep(project, model, nr, soort, kolommen)` (soort `schuif`, `begin` of `einde`; geeft `{ begin, einde, periode, stijl }` of `null`, geklemd op de jaren van het model), `zetPeriode(tekst, nr, begin, einde)` (via `zetKolom`: alleen die twee cellen), `schrijfMaand` (kwartaal blijft kwartaal op een grens), `sleepSoort(breedte, x)`, `sleepTekst`, `SLEEP_WAT`, en `balkStijl`/`ruitStijl` (dezelfde plaatsing voor `tekenRij` en voor het slepen). Schermdeel: Pointer Events op het document (`sleepBegin`, `sleepBeweeg`, `sleepEinde`, `sleepAnnuleer`), `setPointerCapture`, een niet-passieve `touchmove` die het schuiven van de tijdlijn tegenhoudt zolang er gesleept wordt, en `contextmenu` tegengehouden tijdens lang indrukken. De klik die de browser na het loslaten geeft, wordt ingeslikt met een vlag die geldt tot de volgende druk op een knop of toets (eerst een timer van 0 ms: die slikte de eerstvolgende echte klik in als er na het slepen geen klik van de browser kwam, zoals bij een ruit; gevonden door de browsertest). Herstel: de lijn van vandaag (`::before` met `z-index: 1`) ving klikken op een balk op; nu `pointer-events: none` (bestond sinds v1, gevonden door de vingertest). Gouden uitkomsten: 1 nieuwe in het model (`versleep`) en 5 nieuwe bewerkingen; geen bestaande veranderd. Keuzes: Claude. |
| v9 | 11 dec 2026 | Ongedaan maken en opnieuw. Kern: een geschiedenis per project, `{ terug, vooruit }` met stappen `{ tekst, wat }` (de hele werkversie per stap; de functies geven een nieuwe geschiedenis terug en wijzigen de oude niet): `nieuweGeschiedenis`, `onthoud(g, tekst, wat)`, `stap(g, richting, tekst)` → `{ geschiedenis, tekst, wat, melding }` of null, `stapStand(g)` (of de knoppen iets kunnen en hun titel), `stapToets(toets)` (-1, 1 of 0), begrensd door `STAPPEN_MAX` (100) en `STAPPEN_TEKENS` (5 miljoen tekens samen). Schermdeel: elk project heeft `geschiedenis`; `wijzig(p, tekst, wat, melding)` onthoudt de stap en maakt de melding zelf (`wat + '. ' + nog`); `stapDoen(richting)` (niet met een venster open, niet tijdens opslaan), de acties `ongedaan` en `opnieuw`, één luisteraar op `keydown` (niet in een tekstveld). Ook Wijzigingen weggooien, een teruggezette reservekopie en "Versie uit het bestand laden" zijn een stap. De reservekopie (`.concept`) volgt elke stap via `bewaarConcept`. Opmaak: `.knop.vierkant`, `.knoppaar`. De gouden uitkomsten zijn niet veranderd. |

## Plan: v4 tot en met v17 (11 december 2026)

De gebruiker koos 14 functies uit 20 voorstellen. Elke functie is een eigen versie, in deze volgorde; na elke versie de volledige suite en twee lokale vastleggingen. Eén terugkoppeling aan het eind (keuze van de gebruiker).

| Versie | Functie | Opzet | Stand |
| --- | --- | --- | --- |
| v4 | Mijlpalen | Een regel met een begin en een leeg einde is een mijlpaal: een ruit midden in de maand of het kwartaal | klaar |
| v5 | Fasen | Kolom `Fase`; taken met dezelfde fase staan onder één kop met een dunne balk over de hele fase; in- en uitklappen | klaar |
| v6 | Volgorde wisselen | Taken en fasen omhoog en omlaag; de regels in het bestand wisselen van plaats | klaar |
| v7 | Afhankelijkheden | Kolom `Na` met de naam van de voorganger (één per taak); een pijl, en een waarschuwing als de taak begint voordat de voorganger klaar is | klaar |
| v8 | Te laat, en twee statussen | Het teken "te laat" (voorbij het einde en niet klaar); de statussen `vertraagd` en `vervallen` | klaar |
| v9 | Ongedaan maken | Per project een geschiedenis in het geheugen; Ctrl+Z, Ctrl+Y en twee knoppen | klaar |
| v10 | Balk verslepen en verlengen | Per kolom van de weergave; met de muis, en met een vinger na lang indrukken | klaar |
| v11 | Filteren, zoeken en sorteren | Alleen in beeld; het bestand verandert niet | klaar |
| v12 | Periode kiezen | Van jaar tot en met jaar, in hele jaren | klaar |
| v13 | Lijstweergave | Een schakelaar Tijdlijn / Lijst | klaar |
| v14 | Presentatiestand | Een derde stijl: grote letters, zonder knoppen om te wijzigen | klaar |
| v15 | Project hernoemen, kopiëren, verwijderen | Hernoemen wijzigt de titel (de bestandsnaam blijft); verwijderen hernoemt het bestand naar `<naam>.md.verwijderd` | klaar |
| v16 | Wijzigingen van buitenaf merken | In een map: de pagina kijkt regelmatig of een bestand is gewijzigd | klaar |
| v17 | Stijl en weergave onthouden | In een instellingenbestand in de map | gepland |

Aan het eind van de reeks: `CLAUDE.md` bijwerken (de stand, de delen, de testhulpen); een kopie van vóór deze reeks staat in `.tmp/CLAUDE.voor-v4.md`.

Keuzes van de gebruiker (11 december 2026, als meerkeuze): een mijlpaal is een regel met een leeg einde; fasen in een kolom `Fase`; bij een voorganger alleen waarschuwen, niets vanzelf verschuiven; naast het teken "te laat" ook de statussen vertraagd en vervallen; onthouden in een instellingenbestand in de map (niet in het adres en niet in het projectbestand); een verwijderd project wordt hernoemd en is terug te halen; alles achter elkaar bouwen.

## Tests

Vereist: Node 22 of hoger. Geen externe packages. De browsertests gebruiken een Chromium-browser die al op de computer staat (hier: Brave), zonder venster, met een tijdelijk profiel in `.tmp/`; is er geen browser, dan slaan ze zichzelf over.

```sh
node --test "tests/**/*.test.js"                              # de volledige suite
node --test tests/structuur.test.js                           # één testbestand
node --test --test-name-pattern="rem op leegmaken" tests/gegevens.test.js
TIMELINE_BESTAND="$PWD/.tmp/vorige.html" node --test "tests/**/*.test.js"   # een ander HTML-bestand
node --test --test-concurrency=1 "tests/**/*.browser.test.js" # browsertests één bestand tegelijk
node tests/gouden/maak.js            # de gouden uitkomsten vergelijken (--schrijf legt ze opnieuw vast)
node tests/hulp/schermafbeelding.js  # schermafbeeldingen en pdf's in .tmp/schermafbeeldingen/
```

Omgevingsvariabelen: `TIMELINE_BESTAND` (ander HTML-bestand), `TIMELINE_BROWSER` (pad van de browser; een pad dat niet bestaat slaat de browsertests over), `TIMELINE_ECHTE_KLOK=1` (de vaste klok uit). De klok van de tests staat op 29 november 2026, 12:00.

**Stand bij v16: 217 tests, waarvan 217 geslaagd, 0 mislukt, 0 todo, 0 overgeslagen.** (v15: 207; v14: 194; v13: 192; v12: 188; v11: 182; v10: 173; v9: 166; v8: 159; v7: 154; v6: 145; v5: 137; v4: 127; v3: 122; v2: 111; v1: 106.)

| Testbestand | Tests | Wat het bewaakt |
| --- | --- | --- |
| `tests/laden.test.js` | 4 | Rooktest: de hele pagina in een nep-DOM, de volgorde van de delen, openen met de nagebootste map, een onleesbare map |
| `tests/structuur.test.js` | 25 | De bewaking (één timer, de voorwaarden van `magKijken`, de ronde leest alleen); De CSP, geen netwerk, geen browseropslag, geen `alert`/`confirm`, `innerHTML` alleen uit `teken…`, kernen DOM-vrij, bestanden alleen via de gegevenslaag, een download van één plek en een bestandsveld zonder filter, de stijlen (elke stijl heeft regels in de opmaak en een regel in de hulp, geen eigen kleuren), afdrukken van één plek met liggend papier en donker alleen op het scherm, acties en id's, release notes, hulp, CSS (geen dubbele selectors, lettergroottes en kleuren via variabelen), geen onzichtbare tekens |
| `tests/tijdlijn.test.js` | 81 | De kern: de bewaking (`buitenaf` voor elk geval en voor alle combinaties: nooit werk kwijt; `buitenNamen`, `buitenMelding`, `buitenStand`), het project hernoemen, een naam voor een kopie en voor een verwijderd bestand, de vraag en de meldingen bij het verwijderen, de lijst (`tekenLijst`, `tekenBeeld`, voorgangers, fasen, het filter; ook met 10.000 taken), de jaren kiezen (`kiesJaren`, afgeknipte balken en taken buiten de jaren, slepen met gekozen jaren), zoeken, filteren en sorteren (`kiesFilter`, de woorden, status en eigenaar, de vier sorteringen, fasen, lijnen, de keuzelijsten; ook met 10.000 taken, fasen en eigenaren), slepen (`versleep` per soort en weergave, de grenzen, `zetPeriode`, `sleepSoort`), perioden, ontleden, taken zetten en verwijderen, mijlpalen, fasen (de kolom, hernoemen, het model, de koppen), de volgorde (`verplaatsTaak`, `verplaatsFase`, de pijlen), voorgangers (de kolom Na, `bewaarTaak`, de waarschuwingen, de stukken lijn, de keuze), te laat en de vijf statussen, ongedaan maken (de geschiedenis, de grenzen, de knoppen en de sneltoetsen), het model, de HTML, `opslagStand`, de stijlen (`kiesStijl`, `tekenStijlKeuze`), ontsnappen, grote invoer (10.000 taken, regels van 10.000 tekens) |
| `tests/gegevens.test.js` | 22 | Alle garanties van de gegevenslaag, met de nagebootste map; sinds v15 ook hernoemen (de volgorde van de stappen, conflict, nooit over een bestaand bestand, terugzetten bij elke mislukte stap, de wachtrij op beide namen) |
| `tests/gouden.test.js` | 4 | De gouden uitkomsten in `tests/gouden/*.json` (model, bewerkingen, de reeks op de gegevenslaag) |
| `tests/pagina.browser.test.js` | 5 | Openen en meten op 1280 en 400 px, licht en donker, het startscherm met en zonder map-kiezer, de vensters Hulp en Versies |
| `tests/zondermap.browser.test.js` | 6 | Het project hernoemen, een kopie en verwijderen zonder map; Zonder map-kiezer: bestanden kiezen via het bestandsveld, bewerken, een echte download (in `.tmp/downloads/`, byte voor byte vergeleken, met BOM en CRLF), opnieuw downloaden, een nieuw project vanaf het startscherm, weggooien, de vraag bij andere bestanden kiezen, en telefoonbreedte |
| `tests/stijl.browser.test.js` | 10 | Presentatie (gemeten tegen Standaard: letters, rijen, balken op hun kolommen, wat verborgen is, een klik en slepen doen niets, terug precies gelijk; donker, een filter dat blijft, papier, telefoonbreedte); De stijlkeuze rechtsboven; Compact gemeten (één regel per taak, stip, naam en eigenaar, balken nog op hun kolommen, terug naar Standaard precies gelijk); de stijl blijft bij een ander project, een andere weergave en een wijziging; donker; telefoonbreedte (de bovenste balk op één rij); de knop Afdrukken / pdf (alleen met een project, de titel tijdens het afdrukken); op papier de gekozen stijl en altijd licht; een echte pdf uit de browser (liggend, de naam van het project, Compact op hooguit de helft van de bladzijden) |
| `tests/tijdlijn.browser.test.js` | 60 | Met de nagebootste map: de bewaking (vanzelf laden en ongedaan maken; met eigen werk de balk en beide keuzes; gelijk geworden; een keuze die vervalt; nieuwe, weggehaalde en weer leesbare bestanden; een lege map; wachten bij een open venster en tijdens opslaan; een ronde die al loopt bij Opslaan, Nieuw project en Verwijderen; donker, Compact, papier, telefoonbreedte), het project hernoemen (ongedaan maken, opslaan), een kopie maken (ook met een schrijffout), verwijderen (de vraag, Escape, `.verwijderd`, terughalen, niet-opgeslagen werk), verwijderen dat niet lukt, het potlood in elke stijl en op papier, de lijst (wisselen, een taak wijzigen en toevoegen, het filter, fasen, een ander project, donker, Compact, papier, telefoonbreedte), de jaren kiezen (korter, ruimer, Automatisch, per project, afgeknipte balken gemeten, slepen naar een later jaar, papier, telefoonbreedte), zoeken, filteren en sorteren (typen in het zoekveld, de keuzelijsten, Filter wissen, een klik meteen na het typen, een taak die niet meer past, een ander project, slepen terwijl er gesorteerd is, papier, fasen, telefoonbreedte), slepen (een echte muis: verschuiven, begin en einde, de aanwijzer, Escape, een klik zonder slepen, de klik erna, de grenzen, een ruit, Kwartalen; een nagebootste vinger: lang indrukken, vegen, de lijn van vandaag), ongedaan maken (knoppen, Ctrl+Z, Ctrl+Y, Cmd, per project, na opslaan, na weggooien, de reservekopie), te laat en de statussen (etiket, rood einde, kleuren licht en donker, Compact, papier, het taakvenster), voorgangers (elk stuk lijn nagemeten van balk tot balk in beide weergaven en stijlen en op papier, de kleuren licht en donker, het taakvenster, hernoemen en verwijderen, fasen en telefoonbreedte), de volgorde (pijlen bij aanwijzen en met het toetsenbord, binnen een fase, een hele fase, een scherm zonder aanwijzer met de knop Volgorde, niet op papier), fasen (de koppen gemeten, in- en uitklappen, het taakvenster, hernoemen, telefoonbreedte), de tijdlijn meten, taken toevoegen, wijzigen en verwijderen, mijlpalen (de ruit gemeten, in beide stijlen en op papier; maken en omzetten in het taakvenster), opslaan, de reservekopie, een wijziging van buitenaf, de rem op leegmaken, een schrijffout, een nieuw project, onleesbare bestanden, tekst blijft tekst, telefoon, donker, afdrukken, de waarschuwing bij sluiten, en de gegevenslaag in de browser gelijk aan Node |

Hulpen in `tests/hulp/`: `laad.js` (de scripts uit het HTML-bestand, de kernen in Node, de nep-DOM, `pagina()` met de vaste klok), `browser.js` (de browser starten en aansturen: `evalJs`, `wachtTot`, `klik`, `cdp`), `nepmap.js` (de nagebootste map, `openMetNepMap`, `herlaadMetKiezer`, `nepReeks`), `schermafbeelding.js` (schermafbeeldingen in licht, donker en telefoonbreedte, in beide stijlen, en pdf's zoals de browser ze maakt). Sinds v16 vangt `browser.js` de `setInterval` van de pagina op: de bewaking loopt in een test alleen als de test `window.__tik()` aanroept (in `tests/tijdlijn.browser.test.js` doet `ronde(p, aantal)` dat en wacht tot elk bestand is opgevraagd).

**Bewijs dat de tests iets vangen (v1).** Er is geen vorige versie. In plaats daarvan is de volledige suite gedraaid op 14 kopieën van het HTML-bestand met elk één opzettelijke fout (stil overschrijven, een leesfout als leeg, niet teruglezen, geen rem op leegmaken, een naam zonder `esc`, een kwartaal een maand te kort, CRLF kwijt, geen reservekopie, een onveilige standaardkeuze, opslaan zonder basis, namen die meeschuiven, een losse lettergrootte, een netwerkverzoek, een release note zonder handmatige actie). Alle 14 werden gevangen, door 1 tot 7 tests per fout.

**Bewijs op de vorige versie (v2).** De nieuwe en gewijzigde tests (`zondermap.browser`, `tijdlijn`, `structuur`, `pagina.browser`) zijn gedraaid op een kopie van v1: 10 mislukt van 65, waaronder alle vier de tests voor werken zonder map, `opslagStand`, de structuurtest voor de download en de hulp.

**Bewijs op de vorige versie (v3).** De nieuwe en gewijzigde tests (`stijl.browser`, `structuur`, `tijdlijn`, `gouden`) zijn gedraaid op een kopie van v2: 17 mislukt van 71, waaronder alle acht de tests voor stijlen en afdrukken (ook die voor de lichte kleuren op papier vanaf een donker scherm), de twee nieuwe structuurtests, de hulp en `kiesStijl`. De vier gouden tests mislukken daar samen, omdat het script dat de uitkomsten berekent de nieuwe functie niet vindt.

**Bewijs op de vorige versie (v4 tot en met v17).** Per versie zijn de nieuwe en gewijzigde tests gedraaid op een kopie van de versie ervoor:

| Versie | Mislukt op de vorige versie | Waaronder |
| --- | --- | --- |
| v4 | 7 van 88 | de drie kerntests en de twee browsertests voor mijlpalen, `ontleed` (het nieuwe kenmerk) en de gouden uitkomst `model.json` |
| v9 | 8 van 127 | alle zeven de nieuwe tests (kern, browser, zonder map) en de hulp |
| v10 | 9 van 129 | alle zeven de nieuwe tests (vier in de kern, drie in de browser), de klassen `rand` en `sleept` en de hulp |
| v11 | 15 van 142 | alle negen de nieuwe tests (zes in de kern, drie in de browser), de grote invoer, de hulp en de gouden uitkomsten |
| v12 | 11 van 148 | alle zes de nieuwe tests (drie in de kern, drie in de browser), de hulp en de gouden uitkomsten |
| v13 | 10 van 152 | alle vier de nieuwe tests (twee in de kern, twee in de browser), de grote invoer, de hulp en de gouden uitkomsten |
| v14 | 7 van 113 | de twee nieuwe browsertests, de keuzelijst, telefoonbreedte in elke stijl, de structuurtest voor stijlen, de kerntest en de gouden uitkomst |
| v15 | 22 van 188 | alle nieuwe tests (vier voor de gegevenslaag, drie in de kern, zes in de browser), de reeks in de browser, de structuurtest, de hulp, de grote invoer en de gouden uitkomsten |
| v16 | 16 van 176 | alle nieuwe tests (drie in de kern, één in de structuur, zes in de browser), de aanvulling zonder map, de hulp en de gouden uitkomsten |
| v8 | 13 van 128 | alle vijf de nieuwe tests, vier bestaande tests die de statussen of de legenda opsommen, een kerntest met een taak die nu te laat is, de hulp, de klassen in de CSS, en twee gouden tests |
| v7 | 19 van 115 | alle negen de tests voor voorgangers, vier bestaande kerntests die nu ook `na` verwachten, de test voor grote invoer, de klassen in de CSS, en de gouden tests |
| v6 | 16 van 106 | alle acht de tests voor de volgorde, de fasetest die de pijlen in de kop verwacht, de test voor grote invoer (verplaatsen), de hulp, de lijst van omgevingen in de CSS, en de gouden tests |
| v5 | 19 van 98 | alle tien de tests voor fasen (vijf in de kern, vijf in de browser), de tests die het kenmerk `fase` verwachten, de hulp, en de gouden tests (die mislukken daar samen, omdat het script de nieuwe functies niet vindt) |

**De volledige suite vond bij v6 twee dingen die de nieuwe tests niet zagen:** een bestaande test die de onderdelen van het vak met de naam opsomt (bijgewerkt: de pijlen horen er nu bij), en de test voor fasen op telefoonbreedte, waar de pijlen in de kop de naam wegdrukten. Die test boots nu een scherm zonder aanwijzer na, zoals een telefoon is.

**Niet getest (v4 tot en met v6):** een echte telefoon of tablet. Het scherm zonder aanwijzer is nagebootst in de testbrowser (`Emulation.setTouchEmulationEnabled`); of elke telefoon zich zo meldt (`hover: none`) is niet vastgesteld. Meldt een apparaat zich als "met aanwijzer", dan ontbreekt de knop Volgorde en verschijnen de pijlen pas na een tik op de rij.

**Niet getest (v3):** het afdrukvenster van de browser zelf (de tests vangen de aanroep op, en maken de pdf met `Page.printToPDF`, dezelfde weg als Opslaan als pdf); een echte printer; afdrukken op een telefoon; andere browsers dan Brave. Of een gewone Chrome vanaf een donker scherm zonder het herstel al licht afdrukte, is niet vastgesteld: de fout is gezien met een nagebootst donker scherm in de testbrowser.

**Niet getest (v2):** een echte telefoon. De browsertests draaien in Brave op de Mac, zonder map-kiezer en op 400 px breed; of het kiezen van bestanden en het downloaden op Android of iOS precies zo werken (ook als de pagina vanaf een `content://`-adres is geopend), is niet vastgesteld.

## Git

- Tak `main`, remote `origin` op GitHub. Vastleggen gebeurt lokaal; pushen alleen op verzoek van de gebruiker (voor het eerst gedaan op 10 december 2026, na v1).
- Niet in git (`.gitignore`): `.tmp/`, `CLAUDE.md`, `CLAUDE.local.md` en `.DS_Store`. De twee `.DS_Store`-bestanden die erin stonden, zijn op 10 december 2026 uit git gehaald (akkoord van de gebruiker); op schijf blijven ze staan.

## Handmatige acties

- **v16:** geen.
- **v15:** geen.
- **v14:** geen.
- **v13:** geen.
- **v12:** geen.
- **v11:** geen.
- **v10:** geen. Slepen met een vinger is alleen nagebootst getest; probeer het één keer op een echte telefoon of tablet (balk even ingedrukt houden, dan slepen).
- **v9:** geen.
- **v8:** geen.
- **v7:** geen.
- **v6:** geen.
- **v5:** geen.
- **v4:** geen. Stond er in een bestand een regel met een leeg einde, dan is dat nu een mijlpaal (eerder: "niet te plaatsen").
- **v3:** geen. De stijl wordt niet onthouden: na opnieuw openen staat de pagina weer op Standaard.
- **v2:** geen eenmalige actie. Werk je zonder map, zet dan na elke keer Downloaden het bestand zelf op de plaats van het oude. Probeer het één keer op je telefoon: bestand kiezen, taak toevoegen, Downloaden.
- **11 dec 2026 (hernoemen):** open voortaan `index.html`; een snelkoppeling of bladwijzer naar `timeline.html` werkt niet meer.
- **v1:** bewerken werkt alleen in een browser met de File System Access API. Op deze computer is Brave de enige Chromium-browser; zet daar op `brave://flags` de instelling *File System Access API* aan en start Brave opnieuw, of gebruik Edge of Chrome.

## Backlog

Open punten (nog niet gebouwd):

- Wat in het plan voor v4 tot en met v17 staat, staat niet meer hier.
- De bewaking: ze leest elke 3 seconden alle projecten in de map helemaal (bij honderden grote bestanden is dat veel werk; een lichtere controle op wijzigingstijd en grootte is mogelijk, maar mist een wijziging binnen dezelfde milliseconde); ze werkt niet zonder map; de reservekopie van een ander tabblad of een ander programma (`.concept`) wordt niet gevolgd; twee tabbladen met dezelfde map zien elkaars opgeslagen werk, maar niet elkaars niet-opgeslagen werk; getest met de nagebootste map en een gestuurde timer, niet met een echte map en de echte timer (de echte timer en `visibilitychange` zijn alleen op hun bedrading gecontroleerd).
- Het project zelf: een verwijderd project terughalen kan niet vanuit de pagina (wel door `.verwijderd` van de bestandsnaam te halen); de bestandsnaam volgt een nieuwe projectnaam niet; een onleesbaar bestand is niet uit de lijst te halen; bij het verwijderen gaat niet-opgeslagen werk verloren (de vraag zegt dat), het wordt niet eerst opgeslagen; de bestanden `.verwijderd` ruimt de pagina nooit op.
- Presentatie: met het toetsenbord (Tab en Enter) open je nog een taak, en Ctrl+Z werkt nog (de stijl is alleen opmaak); geen volledig scherm vanuit de pagina (gebruik F11 of de browser); wisselen van project kan pas na terugkeren naar Standaard of Compact; de tooltip van een balk verschijnt niet (de balk reageert niet op de muis).
- De lijst: de volgorde wijzigen kan alleen in de tijdlijn (geen pijlen in de lijst); een fase hernoemen ook; sorteren door op een kolomkop te klikken kan niet (wel met de keuzelijst); de kolom Fase ontbreekt als er geen fasen zijn en is anders een tussenkop; op telefoonbreedte moet je de tabel opzij schuiven voor de status en de eigenaar.
- De jaren kiezen: alleen hele jaren (geen halfjaar of kwartaal als grens); de keuze wordt niet onthouden (na herladen Automatisch; komt deels met v17); de stippelrand van een afgeknipte balk valt weinig op (de rechte kant aan de rand van de tijdlijn wel); op een scherm van 1280 px staan de jaren op een eigen regel onder het filter.
- Zoeken en filteren: het filter wordt niet onthouden (na herladen is het leeg; komt deels met v17); geen sneltoets naar het zoekveld; zoeken op de voorganger kan niet; op telefoonbreedte is de tekst van de laatste keuzelijst afgekapt ("Volgorde van h…"); een ingeklapte fase klapt niet vanzelf uit als er een treffer in zit (de kop zegt wel hoeveel).
- Slepen: niet getest op een echte telefoon of tablet (alleen een nagebootste vinger in Chromium; iOS Safari kan bij lang indrukken anders doen). Slepen kan niet buiten de jaren die de tijdlijn toont (komt met de periodekeuze van v12), niet met het toetsenbord (het taakvenster blijft de weg), en tijdens het slepen schuift een brede tijdlijn niet vanzelf mee als je bij de rand komt.
- Ongedaan maken: de stappen zijn weg na herladen of sluiten (ze staan alleen in het geheugen; de reservekopie bewaart alleen de laatste werkversie). De titel van de knoppen noemt Ctrl, ook op een Mac (de hulp noemt Cmd).
- Een taak bewaren zonder iets te wijzigen schrijft een status met hoofdletters (`Bezig`) in kleine letters en een periode in de vaste vorm (`2027-1` wordt `2027-01`): het project geldt dan als gewijzigd. Dat was al zo sinds v1; gezien bij v8.
- Te laat: de regel onder de naam van het project loopt op een gewoon scherm over twee regels als er zowel taken te laat zijn als waarschuwingen.
- Voorgangers: één voorganger per taak (meer dan één kan niet); geen automatisch verschuiven (keuze van de gebruiker: alleen waarschuwen); hebben twee taken dezelfde naam, dan telt de eerste; wordt de voorganger verwijderd, dan blijft de verwijzing staan met de melding "niet gevonden".
- Voorgangers: bij heel veel jaren op een smal scherm kan de punt van een pijl een paar pixels naast de lijn staan (de knik is dan korter dan de punt).
- De volgorde: een taak slepen naar een andere plaats of een andere fase; na een klik met de muis staat de aanwijzer op de pijl van de taak die van plaats is gewisseld (de focus volgt wel de verplaatste taak).
- In een smal venster met een muis staan de pijlen in de kop van een fase er altijd; de naam van de fase heeft dan weinig ruimte.
- Fasen: een taak toevoegen vanuit de kop van een fase; een fase opheffen in één keer; het aantal fasen in de regel onder de naam van het project.
- Een mijlpaal op een dag in plaats van midden in haar maand of kwartaal (het bestand kent alleen maanden en kwartalen).
- Zonder map: het project delen met een andere app (Web Share) in plaats van downloaden, als dat op een telefoon blijkt te werken.
- Zonder map: merken dat het gekozen bestand intussen is gewijzigd.
- Een stand "alleen bekijken" (zonder knoppen) voor wie een tijdlijn alleen toont; vervallen in v2.
- De laatst gekozen map onthouden kan niet zonder browseropslag; je kiest de map bij elk bezoek opnieuw.
- De gekozen stijl onthouden. Kan niet in browseropslag; mogelijk wel in het adres van de pagina (`index.html#compact`, voor een bladwijzer) of als regel in het projectbestand.
- Op papier de kop met jaren en maanden herhalen op elke bladzijde (nu staat hij alleen op de eerste).
- Meer stijlen; de opzet is erop voorbereid (Presentatie kwam in v14).
- Na te kijken: in de voorvertoning van een pdf in de stijl Standaard ontbreekt soms één scheidingslijn tussen twee rijen in de kolom met namen. Op het scherm staat ze er; het kan aan de voorvertoning liggen. Bestond ook al in v2.

Bekende fouten: geen.

Voorstellen die op een besluit wachten:

- **Dode code in de testhulpen** (meegekomen uit het vorige project, door geen test gebruikt): `nieuwTab()` en `paginaDatum()` in `tests/hulp/browser.js`, `haal()` in de uitkomst van `kern()` in `tests/hulp/laad.js`, en de exports `PROFIELMAP` (browser.js), `NAAM`, `nepDom` en `minimaleOmgeving` (laad.js; alleen binnen het eigen bestand gebruikt).
- **CSS samenvoegen:** `button.tl-taak` kan bij `.tl-taak`, nu de naam van een taak altijd een knop is. Geen dode code; wel een verplaatsing, dus met meten vóór en na.
- **Voorbereid, nog niet gebruikt:** `verwijder` van de gegevenslaag met een `basis` (een projectbestand verwijderen); de pagina verwijdert nu alleen reservekopieën. Hoort bij "een project verwijderen" in de backlog.
