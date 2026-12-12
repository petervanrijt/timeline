'use strict';
// De gouden uitkomsten: de volledige uitkomst van de belangrijkste berekening (het model en de HTML van de tijdlijn), van
// elke bewerking op het projectbestand en van de vaste reeks op de gegevenslaag. tests/gouden.test.js vergelijkt de
// uitkomst van nu met de vastgelegde bestanden in deze map.
//
//   node tests/gouden/maak.js            laat per bestand zien of het gelijk is, en zo niet hoeveel uitkomsten verschillen
//   node tests/gouden/maak.js --schrijf  legt de uitkomst van nu vast
//
// Opnieuw vastleggen mag alleen als een andere uitkomst de bedoeling is (dat staat dan in de release notes), nooit om een
// falende test te laten slagen.
const fs = require('node:fs');
const path = require('node:path');
const { kern, kernMetMap } = require('../hulp/laad');
const { nepReeks } = require('../hulp/nepmap');

const PROJECT = [
  '# Website vernieuwen', '', 'Vrije tekst van de gebruiker, die de pagina laat staan.', '',
  '| Taak | Begin | Einde | Status | Eigenaar | Toelichting |',
  '| --- | --- | --- | --- | --- | --- |',
  '| Onderzoek | 2026-10 | 2026-12 | klaar | Anna | Interviews met gebruikers |',
  '| Ontwerp | 2026-12 | 2027-03 | bezig | Anna | Eerste schetsen \\| tweede ronde |',
  '| Bouw | 2027-Q2 | 2027-Q3 | gepland | Bram | |',
  '| Testen | 2027-09 | 2027-Q4 | gepland | | Met <b>echte</b> gebruikers & "partners" |',
  '| Livegang | 2028-01 | 2028-01 | gepland | Carla | |',
  '| Nazorg | 2028-Q1 | 2027-12 | gepland | | Het einde ligt voor het begin |',
  '| | volgend jaar | 2028-06 | later | | Geen naam, geen geldig begin |',
  '', '## Notities', '', '- een eigen lijstje', ''
].join('\n');
const ANDERS = '﻿# Andere volgorde\r\n\r\n| Prio | Einde | Taak | Begin |\r\n|:--|--:|:-:|---|\r\n| 1 | 2027-06 | Een | 2027-04 | extra |\r\n| 2 | 2027-Q4 | Twee | 2027-Q3\r\n\r\nslot\r\n';
const ZONDER = '# Zonder tabel\n\nAlleen tekst.';
// alles wat er na v3 bij is gekomen: mijlpalen (v4: een begin en een leeg einde) en fasen (v5: de kolom Fase; de taken van
// een fase hoeven in het bestand niet bij elkaar te staan) en voorgangers (v7: de kolom Na; goed, te vroeg, voor een
// mijlpaal, en een voorganger die niet bestaat)
const UITGEBREID = [
  '# Kantoor verhuizen', '',
  '| Taak | Begin | Einde | Status | Eigenaar | Toelichting | Fase | Na |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  '| Locatie kiezen | 2026-09 | 2026-11 | klaar | Anna | | Voorbereiding | |',
  '| Besluit directie | 2026-12 | | klaar | Anna | Een mijlpaal in een maand | Voorbereiding | Locatie kiezen |',
  '| Verbouwing | 2027-Q1 | 2027-Q2 | bezig | Dirk | | Uitvoering <b> | Huurcontract |',
  '| Communicatie | 2026-10 | 2027-09 | bezig | Emre | Zonder fase | | |',
  '| Oplevering | 2027-Q3 |  | gepland | | Een mijlpaal in een kwartaal | Uitvoering <b> | Verbouwing |',
  '| Huurcontract | 2026-11 | 2027-01 | bezig | Bram | Staat los van de andere taken van haar fase | Voorbereiding | Besluit directie |',
  '| Zonder begin | | | gepland | | Geen begin en geen einde | Uitvoering <b> | Bestaat niet <i> |',
  ''
].join('\n');
// te laat en de statussen (v8): vandaag is 29 november 2026, dus wat tot en met oktober liep en niet klaar is, is te laat
const STANDEN = [
  '# Standen', '',
  '| Taak | Begin | Einde | Status | Na |',
  '| --- | --- | --- | --- | --- |',
  '| Op tijd | 2026-09 | 2026-11 | bezig | |',
  '| Te laat | 2026-08 | 2026-10 | bezig | |',
  '| Klaar | 2026-08 | 2026-10 | klaar | |',
  '| Vertraagd en te laat | 2026-Q3 | 2026-Q3 | Vertraagd | |',
  '| Vervallen | 2026-08 | 2026-09 | VERVALLEN | Op tijd |',
  '| Besluit te laat | 2026-10 | | gepland | |',
  '| Vertraagd | 2027-01 | 2027-02 | vertraagd | Te laat |',
  '| Vervallen mijlpaal | 2027-03 | | vervallen | |',
  ''
].join('\n');
const MIJLPAAL = { naam: 'Sleuteloverdracht', begin: '2027-10', einde: '', status: 'gepland', eigenaar: 'Anna', toelichting: '' };
const VANDAAG = { jaar: 2026, maand: 11, dag: 29, dagen: 30 };
const TAAK = { naam: 'Nieuwe taak', begin: '2027-5', einde: '2027-k3', status: 'bezig', eigenaar: 'Dana', toelichting: 'Een | streep\nen een nieuwe regel' };

async function bereken() {
  const K = kern().TIMELINE.kern.tijdlijn;
  const project = K.ontleed(PROJECT, 'website.md');
  const maanden = K.maakModel(project, { weergave: 'maanden', vandaag: VANDAAG });
  const kwartalen = K.maakModel(project, { weergave: 'kwartalen', vandaag: VANDAAG });
  const model = {
    ontleed: project,
    standaard: K.maakModel(project, { weergave: null, vandaag: VANDAAG }).weergave,
    maanden: maanden,
    kwartalen: kwartalen,
    htmlMaanden: K.tekenTijdlijn(maanden),
    htmlKwartalen: K.tekenTijdlijn(kwartalen),
    opslag: [K.opslagStand(false, false), K.opslagStand(false, true), K.opslagStand(true, false), K.opslagStand(true, true)],
    // de instellingen: wat de pagina leest uit een bestand, en wat ze schrijft
    instellingen: (function () {
      const bestanden = {
        'geen bestand': null, 'leeg object': '{}', 'geen JSON': '{ "stijl": ', 'een lijst': '[]',
        'alles': JSON.stringify({ versie: 1, stijl: 'compact', beeld: 'lijst', sorteer: 'einde', projecten: { 'plan.md': { weergave: 'kwartalen', van: '2026', tot: '2028', dicht: ['Fase <1>', 'Fase 2'] } } }),
        'eigen sleutels': JSON.stringify({ stijl: 'presentatie', eigen: { a: 1 }, projecten: { 'plan.md': { weergave: 'weken', kleur: 'rood' }, 'elders.md': { weergave: 'maanden' } } })
      };
      const keuzes = {
        'standaard': { stijl: 'standaard', beeld: 'tijdlijn', sorteer: '', projecten: { 'plan.md': { weergave: '', van: '', tot: '', dicht: [] } } },
        'gekozen': { stijl: 'compact', beeld: 'lijst', sorteer: 'naam', projecten: { 'plan.md': { weergave: 'maanden', van: '2027', tot: '', dicht: ['Fase 2'] } } },
        'presentatie': { stijl: 'presentatie', beeld: 'tijdlijn', sorteer: '', projecten: {} }
      };
      const uit = { naam: K.INSTELLINGEN, gelezen: {}, geschreven: {} };
      Object.keys(bestanden).forEach(function (b) {
        const i = K.leesInstellingen(bestanden[b]);
        uit.gelezen[b] = i;
        if (i.ok) Object.keys(keuzes).forEach(function (k) { uit.geschreven[b + ' + ' + k] = K.instellingenTekst(i.ruw, keuzes[k]); });
      });
      return uit;
    })(),
    // de bewaking op wijzigingen van buitenaf: elke combinatie van wat de pagina had en wat er nu in het bestand staat
    buiten: (function () {
      const uit = {}, teksten = [null, 'a', 'b', 'mijn'];
      const naam = function (x) { return x === null ? '-' : x; };
      teksten.forEach(function (basis) { ['a', 'mijn'].forEach(function (tekst) { teksten.forEach(function (schijf) { [null, 'b'].forEach(function (buiten) { [false, true].forEach(function (open) {
        const p = { basis: basis, tekst: tekst, leesfout: false, buiten: buiten, open: open };
        uit[['basis ' + naam(basis), 'tekst ' + tekst, 'schijf ' + naam(schijf), 'keuze ' + naam(buiten), open ? 'open' : 'dicht'].join(', ')] = [K.buitenaf(p, schijf === null ? { uitkomst: 'bestaat-niet' } : { uitkomst: 'gelezen', tekst: schijf }, 'plan.md'), K.buitenStand(p, 'plan.md', false)];
      }); }); }); }); });
      uit['onleesbaar, schijf a'] = K.buitenaf({ basis: null, tekst: null, leesfout: true, buiten: null, open: false }, { uitkomst: 'gelezen', tekst: 'a' }, 'plan.md');
      uit['onbekend, schijf a'] = K.buitenaf(null, { uitkomst: 'gelezen', tekst: 'a' }, 'plan.md');
      uit['leesfout'] = K.buitenaf({ basis: 'a', tekst: 'a', leesfout: false, buiten: null, open: false }, { uitkomst: 'leesfout', reden: 'onleesbaar' }, 'plan.md');
      return uit;
    })(),
    stijlen: { keuze: K.tekenStijlKeuze(), gekozen: ['standaard', 'compact', 'onbekend', null, 'presentatie'].map(function (s) { return K.kiesStijl(s); }) },
    uitgebreid: (function () {
      const u = K.ontleed(UITGEBREID, 'kantoor.md'), um = K.maakModel(u, { weergave: 'maanden', vandaag: VANDAAG }), uk = K.maakModel(u, { weergave: 'kwartalen', vandaag: VANDAAG });
      const dicht = K.maakModel(u, { weergave: 'kwartalen', vandaag: VANDAAG, dicht: ['Voorbereiding', '', 'bestaat niet'] });
      return { ontleed: u, maanden: um, kwartalen: uk, htmlMaanden: K.tekenTijdlijn(um), htmlKwartalen: K.tekenTijdlijn(uk), fasen: K.faseNamen(u), fasenDicht: dicht.fasen, htmlDicht: K.tekenTijdlijn(dicht), faseKeuze: K.tekenFaseKeuze(K.faseNamen(u)), naKeuze: [K.tekenNaKeuze(u, null, ''), K.tekenNaKeuze(u, 2, 'Huurcontract'), K.tekenNaKeuze(u, 6, 'Bestaat niet <i>')] };
    })(),
    standen: (function () {
      const u = K.ontleed(STANDEN, 'standen.md'), um = K.maakModel(u, { weergave: 'maanden', vandaag: VANDAAG }), later = K.maakModel(u, { weergave: 'kwartalen', vandaag: { jaar: 2027, maand: 4, dag: 1, dagen: 30 } });
      return { ontleed: u, maanden: um, htmlMaanden: K.tekenTijdlijn(um), later: later, htmlLater: K.tekenTijdlijn(later), statusKeuze: K.tekenStatusKeuze() };
    })(),
    // zoeken, filteren en sorteren (v11): wat er getoond wordt, per fase, en de HTML
    filter: (function () {
      const u = K.ontleed(UITGEBREID, 'kantoor.md'), s = K.ontleed(STANDEN, 'standen.md'), uit = {};
      const keuzes = {
        'zoek mijlpaal': { zoek: 'Mijlpaal' }, 'zoek twee woorden': { zoek: ' anna  2026 ' }, 'zoek niets': { zoek: 'bestaat <niet>' }, 'nog niet af': { status: 'open' }, 'te laat': { status: 'laat' },
        'eigenaar Anna': { eigenaar: '=Anna' }, 'zonder eigenaar': { eigenaar: '-' }, 'op begin': { sorteer: 'begin' }, 'op einde': { sorteer: 'einde' }, 'op naam': { sorteer: 'naam' }, 'op status': { sorteer: 'status' },
        'alles samen': { zoek: 'e', status: 'bezig', eigenaar: '=Bram', sorteer: 'naam' }, 'onbekende keuzes': { zoek: null, status: 'x', eigenaar: '=Niemand', sorteer: 'kleur' }
      };
      Object.keys(keuzes).forEach(function (naam) {
        [['uitgebreid', u], ['standen', s]].forEach(function (x) {
          const m = K.maakModel(x[1], { weergave: 'kwartalen', vandaag: VANDAAG, filter: keuzes[naam], dicht: ['Voorbereiding'] });
          uit[x[0] + ': ' + naam] = { filter: m.filter, toon: m.toon, samenvatting: m.samenvatting, fasen: m.fasen.map(function (f) { return [f.naam, f.toon, f.weg, f.aantal, f.op, f.neer, f.plaats]; }), plaats: m.rijen.map(function (r) { return r.plaats; }), lijnen: m.rijen.map(function (r) { return r.lijnen.length; }), html: K.tekenTijdlijn(m) };
        });
      });
      return { keuzes: [K.tekenFilterStatus(), K.tekenSorteerKeuze(), K.tekenEigenaarKeuze(u, '=Anna'), K.tekenEigenaarKeuze(s, '-'), K.tekenEigenaarKeuze(K.ontleed(ZONDER, 'z.md'), '')], gekozen: K.kiesFilter(u, keuzes['alles samen']), uitkomsten: uit };
    })(),
    // de lijst (v13): dezelfde modellen als tabel
    lijst: (function () {
      const u = K.ontleed(UITGEBREID, 'kantoor.md'), st = K.ontleed(STANDEN, 'standen.md'), m = function (project, opties) { return K.maakModel(project, Object.assign({ weergave: 'maanden', vandaag: VANDAAG }, opties || {})); };
      return {
        project: K.tekenLijst(m(K.ontleed(PROJECT, 'website.md'))), uitgebreid: K.tekenLijst(m(u)), standen: K.tekenLijst(m(st)), leeg: K.tekenLijst(m(K.ontleed(ZONDER, 'z.md'))),
        dicht: K.tekenLijst(m(u, { dicht: ['Voorbereiding', ''] })), gefilterd: K.tekenLijst(m(u, { filter: { status: 'open', sorteer: 'einde' } })), niets: K.tekenLijst(m(u, { filter: { zoek: 'bestaat niet' } })),
        beeld: [K.kiesBeeld('lijst'), K.kiesBeeld('x'), K.tekenBeeld('lijst', m(st)) === K.tekenLijst(m(st)), K.tekenBeeld('tijdlijn', m(st)) === K.tekenTijdlijn(m(st))]
      };
    })(),
    // de jaren kiezen (v12): korter en ruimer dan de taken (2026 en 2027); het model, de HTML, de keuzelijsten en het slepen
    jaren: (function () {
      const u = K.ontleed(UITGEBREID, 'kantoor.md'), uit = {};
      const keuzes = { 'vanaf 2027': { van: '2027' }, 'tot en met 2026': { tot: '2026' }, 'alleen 2027': { van: 2027, tot: 2027 }, 'ruim': { van: 2024, tot: 2029 }, 'omgekeerd': { van: 2028, tot: 2025 }, 'ongeldig': { van: 'x', tot: 1800 } };
      Object.keys(keuzes).forEach(function (naam) {
        const m = K.maakModel(u, { vandaag: VANDAAG, periode: keuzes[naam] }), sleep = {};
        u.taken.forEach(function (t) { ['schuif', 'begin', 'einde'].forEach(function (soort) { [-30, -1, 1, 30].forEach(function (k) { sleep[t.nr + ' ' + soort + ' ' + k] = K.versleep(u, m, t.nr, soort, k); }); }); });
        uit[naam] = { model: m, html: K.tekenTijdlijn(m), van: K.tekenJaarKeuze(m.periode, 'van'), tot: K.tekenJaarKeuze(m.periode, 'tot'), versleep: sleep };
      });
      uit.leeg = K.kiesJaren(K.ontleed(ZONDER, 'z.md'), VANDAAG, { van: 2030 });
      return uit;
    })(),
    // slepen (v10): elke taak van het voorbeeld, elke soort, een paar afstanden, in beide weergaven
    versleep: (function () {
      const u = K.ontleed(UITGEBREID, 'kantoor.md'), uit = {};
      ['maanden', 'kwartalen'].forEach(function (weergave) {
        const m = K.maakModel(u, { weergave: weergave, vandaag: VANDAAG });
        u.taken.forEach(function (t) {
          ['schuif', 'begin', 'einde'].forEach(function (soort) {
            [-20, -2, -1, 1, 2, 20].forEach(function (k) { uit[weergave + ' taak ' + t.nr + ' ' + soort + ' ' + k] = K.versleep(u, m, t.nr, soort, k); });
          });
        });
      });
      return uit;
    })(),
    projecten: K.tekenProjecten([{ naam: 'website.md', titel: 'Website vernieuwen', gewijzigd: true, leesfout: false }, { naam: 'stuk.md', titel: 'stuk.md', gewijzigd: false, leesfout: true }], 'website.md')
  };

  const bewerkingen = {};
  const teksten = { project: PROJECT, anders: ANDERS, zonder: ZONDER, leeg: '', nieuw: K.nieuwProject('Nieuw project'), uitgebreid: UITGEBREID };
  Object.keys(teksten).forEach(function (naam) {
    const t = teksten[naam], aantal = K.ontleed(t, naam + '.md').taken.length;
    bewerkingen[naam + ': toevoegen'] = K.zetTaak(t, null, TAAK);
    for (let nr = 0; nr < aantal; nr++) {
      bewerkingen[naam + ': wijzig ' + nr] = K.zetTaak(t, nr, TAAK);
      bewerkingen[naam + ': verwijder ' + nr] = K.verwijderTaak(t, nr);
    }
    // toevoegen, wijzigen en weer verwijderen: het bestand is terug bij het begin (op de tabel na die er eerst niet was)
    const erbij = K.zetTaak(t, null, TAAK);
    bewerkingen[naam + ': toevoegen en weer verwijderen'] = K.verwijderTaak(erbij, aantal);
  });

  // mijlpalen: toevoegen, van een taak een mijlpaal maken en omgekeerd
  bewerkingen['uitgebreid: mijlpaal toevoegen'] = K.zetTaak(UITGEBREID, null, MIJLPAAL);
  bewerkingen['uitgebreid: taak 0 wordt een mijlpaal'] = K.zetTaak(UITGEBREID, 0, MIJLPAAL);
  bewerkingen['uitgebreid: mijlpaal 1 wordt een taak'] = K.zetTaak(UITGEBREID, 1, TAAK);
  bewerkingen['anders: mijlpaal toevoegen'] = K.zetTaak(ANDERS, null, MIJLPAAL);
  // fasen: een taak in een fase zetten (de kolom komt erbij als ze er niet is), eruit halen, en een fase hernoemen
  const MET_FASE = Object.assign({}, TAAK, { fase: 'Nazorg' });
  bewerkingen['project: toevoegen met een fase'] = K.zetTaak(PROJECT, null, MET_FASE);
  bewerkingen['anders: wijzig 1 met een fase'] = K.zetTaak(ANDERS, 1, MET_FASE);
  bewerkingen['zonder: toevoegen met een fase'] = K.zetTaak(ZONDER, null, MET_FASE);
  bewerkingen['uitgebreid: toevoegen met een fase'] = K.zetTaak(UITGEBREID, null, MET_FASE);
  bewerkingen['uitgebreid: taak 0 uit haar fase'] = K.zetTaak(UITGEBREID, 0, Object.assign({}, TAAK, { fase: '' }));
  bewerkingen['uitgebreid: fase hernoemen'] = K.hernoemFase(UITGEBREID, 'Voorbereiding', 'Fase 1 | start');
  bewerkingen['uitgebreid: fase samenvoegen'] = K.hernoemFase(UITGEBREID, 'Uitvoering <b>', 'Voorbereiding');
  bewerkingen['project: fase hernoemen zonder kolom'] = K.hernoemFase(PROJECT, 'Voorbereiding', 'Anders');

  // de volgorde: een taak omhoog of omlaag (binnen haar fase), en een hele fase
  bewerkingen['project: taak 0 omlaag'] = K.verplaatsTaak(PROJECT, 0, 1);
  bewerkingen['project: taak 6 omhoog'] = K.verplaatsTaak(PROJECT, 6, -1);
  bewerkingen['project: taak 0 omhoog (kan niet)'] = K.verplaatsTaak(PROJECT, 0, -1);
  bewerkingen['anders: taak 1 omhoog'] = K.verplaatsTaak(ANDERS, 1, -1);
  bewerkingen['uitgebreid: taak 0 omlaag'] = K.verplaatsTaak(UITGEBREID, 0, 1);
  bewerkingen['uitgebreid: taak 5 omhoog'] = K.verplaatsTaak(UITGEBREID, 5, -1);
  bewerkingen['uitgebreid: fase Uitvoering omhoog'] = K.verplaatsFase(UITGEBREID, 'Uitvoering <b>', -1);
  bewerkingen['uitgebreid: zonder fase omhoog'] = K.verplaatsFase(UITGEBREID, '', -1);
  bewerkingen['uitgebreid: fase Voorbereiding omlaag'] = K.verplaatsFase(UITGEBREID, 'Voorbereiding', 1);

  // voorgangers: een voorganger kiezen (de kolom Na komt erbij als ze er niet is), weghalen, en een taak hernoemen
  const MET_NA = Object.assign({}, TAAK, { na: 'Ontwerp' });
  bewerkingen['project: taak 1 krijgt een voorganger'] = K.bewaarTaak(PROJECT, 1, MET_NA);
  bewerkingen['anders: taak 1 krijgt een voorganger'] = K.bewaarTaak(ANDERS, 1, Object.assign({}, TAAK, { na: 'Een' }));
  bewerkingen['zonder: toevoegen met een voorganger'] = K.bewaarTaak(ZONDER, null, MET_NA);
  bewerkingen['uitgebreid: toevoegen met een fase en een voorganger'] = K.bewaarTaak(UITGEBREID, null, Object.assign({}, MET_FASE, { na: 'Oplevering' }));
  bewerkingen['uitgebreid: taak 0 hernoemen, de kolom Na volgt'] = K.bewaarTaak(UITGEBREID, 0, Object.assign({}, TAAK, { naam: 'Pand | kiezen', fase: 'Voorbereiding' }));
  bewerkingen['uitgebreid: taak 5 hernoemen en haar voorganger houden'] = K.bewaarTaak(UITGEBREID, 5, Object.assign({}, TAAK, { fase: 'Voorbereiding', na: 'Besluit directie' }));
  bewerkingen['uitgebreid: taak 2 zonder voorganger'] = K.bewaarTaak(UITGEBREID, 2, Object.assign({}, TAAK, { naam: 'Verbouwing', fase: 'Uitvoering <b>', na: '' }));

  // de statussen: een taak vertraagd of vervallen zetten
  bewerkingen['standen: taak 0 wordt vertraagd'] = K.bewaarTaak(STANDEN, 0, Object.assign({}, TAAK, { status: 'vertraagd' }));
  bewerkingen['standen: taak 3 wordt vervallen'] = K.bewaarTaak(STANDEN, 3, Object.assign({}, TAAK, { status: 'vervallen' }));
  bewerkingen['standen: taak 4 wordt klaar en houdt haar voorganger'] = K.bewaarTaak(STANDEN, 4, Object.assign({}, TAAK, { status: 'klaar', na: 'Op tijd' }));
  bewerkingen['project: toevoegen als vervallen'] = K.bewaarTaak(PROJECT, null, Object.assign({}, TAAK, { status: 'vervallen' }));

  // het project een andere naam geven: alleen de titelregel verandert (of ze komt erbij)
  bewerkingen['project: hernoemen'] = K.hernoemProject(PROJECT, 'Website <2.0> | nieuw');
  bewerkingen['anders: hernoemen (BOM en CRLF)'] = K.hernoemProject(ANDERS, 'Anders');
  bewerkingen['zonder: hernoemen'] = K.hernoemProject(ZONDER, 'Met een naam');
  bewerkingen['uitgebreid: hernoemen'] = K.hernoemProject(UITGEBREID, 'Kantoor (kopie)');
  bewerkingen['zonder titel: de titel komt bovenaan'] = K.hernoemProject('| Taak | Begin | Einde |\r\n| --- | --- | --- |\r\n| A | 2027-01 | 2027-02 |\r\n', 'Nieuw');

  // slepen: het begin en het einde van één taak zetten
  bewerkingen['uitgebreid: taak 2 versleept'] = K.zetPeriode(UITGEBREID, 2, '2027-Q2', '2027-Q3');
  bewerkingen['uitgebreid: mijlpaal 4 versleept'] = K.zetPeriode(UITGEBREID, 4, '2027-Q4', null);
  bewerkingen['uitgebreid: taak 0 begin verzet'] = K.zetPeriode(UITGEBREID, 0, '2026-08', '2026-11');
  bewerkingen['anders: taak 1 versleept'] = K.zetPeriode(ANDERS, 1, '2027-Q2', '2027-Q3');
  bewerkingen['project: taak 0 dezelfde periode'] = K.zetPeriode(PROJECT, 0, K.ontleed(PROJECT, 'p.md').taken[0].begin, K.ontleed(PROJECT, 'p.md').taken[0].einde);

  const k = kernMetMap({}, {});
  const reeks = k.gewoon(await nepReeks(k.ctx.__maakNepMap, k.TIMELINE, k.ctx));
  return { 'model.json': model, 'bewerkingen.json': bewerkingen, 'gegevensreeks.json': reeks };
}

function lees(naam) {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, naam), 'utf8')); } catch (e) { return null; }
}
// de sleutels van het hoogste niveau die verschillen (bij gegevensreeks: per stap)
function verschillen(oud, nieuw) {
  if (!oud) return ['(nog niet vastgelegd)'];
  const lijst = function (o) { return Array.isArray(o.stappen) ? Object.assign({}, o, { stappen: undefined }, Object.fromEntries(o.stappen.map(function (s) { return ['stap: ' + s[0], s[1]]; }))) : o; };
  const a = lijst(oud), b = lijst(nieuw);
  return Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).filter(function (k) { return JSON.stringify(a[k]) !== JSON.stringify(b[k]); });
}

module.exports = { bereken: bereken, lees: lees, verschillen: verschillen };

if (require.main === module) {
  bereken().then(function (alles) {
    const schrijf = process.argv.indexOf('--schrijf') >= 0;
    Object.keys(alles).forEach(function (naam) {
      const v = verschillen(lees(naam), alles[naam]);
      console.log(naam + ': ' + (v.length ? v.length + ' verschil(len): ' + v.join('; ') : 'gelijk'));
      if (schrijf && v.length) fs.writeFileSync(path.join(__dirname, naam), JSON.stringify(alles[naam], null, 2) + '\n');
    });
    if (schrijf) console.log('vastgelegd');
  }).catch(function (e) { console.error(e); process.exit(1); });
}
