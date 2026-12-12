'use strict';
// De structuur van index.html: de offline-garanties, de opbouw in delen, de release notes, de CSS-afspraken en de
// klikacties. Deze test leest alleen de tekst van het bestand.
const test = require('node:test');
const assert = require('node:assert/strict');
const { html, scripts } = require('./hulp/laad');

const HTML = html();
const DELEN = scripts();
const deel = function (naam) { return DELEN.find(function (s) { return s.deel === naam; }).code; };
const CODE = DELEN.map(function (s) { return s.code; }).join('\n');
const CSS = (/<style>([\s\S]*?)<\/style>/.exec(HTML) || [])[1] || '';
// de opmaak zonder scripts en stijl (voor wat in de HTML zelf staat)
const OPMAAK = HTML.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
const alle = function (re, tekst, groep) { const uit = []; let m; while ((m = re.exec(tekst))) uit.push(m[groep === undefined ? 1 : groep]); return uit; };
const uniek = function (lijst) { return Array.from(new Set(lijst)).sort(); };

/* ---- offline en veiligheid ---- */
test('de Content-Security-Policy is precies de afgesproken', function () {
  const csp = alle(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g, HTML);
  assert.deepEqual(csp, ["default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'"]);
  assert.ok(HTML.indexOf('Content-Security-Policy') < HTML.indexOf('<style>'), 'de CSP staat voor de stijl en de scripts');
});

test('geen netwerk: geen fetch, XMLHttpRequest, WebSocket, import of extern adres', function () {
  [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /sendBeacon/, /\bimport\s*\(/, /\bimport\s+[\w{*]/, /importScripts/, /https?:/i, /\bsrc\s*=\s*["']?\/\//, /\burl\s*\(/i, /@import/, /navigator\.serviceWorker/, /new\s+Worker/].forEach(function (re) {
    assert.ok(!re.test(HTML), 'niet toegestaan in index.html: ' + re);
  });
  assert.deepEqual(alle(/<(link|iframe|object|embed|img|audio|video|source|base)\b/g, HTML), [], 'geen onderdelen die iets van buiten laden');
  assert.equal(DELEN.filter(function (s) { return /\bsrc\s*=/.test(s.attrs); }).length, 0, 'elk script staat in het bestand zelf');
});

test('niets in de browser bewaren: geen localStorage, sessionStorage, IndexedDB, cookies of caches', function () {
  [/localStorage/, /sessionStorage/, /indexedDB/i, /document\.cookie/, /\bcaches\b/, /navigator\.storage/, /openDatabase/].forEach(function (re) {
    assert.ok(!re.test(HTML), 'niet toegestaan in index.html: ' + re);
  });
});

test('geen alert, confirm of prompt, geen eval, en geen losse on-kenmerken', function () {
  [/\balert\s*\(/, /\bconfirm\s*\(/, /\bprompt\s*\(/, /\beval\s*\(/, /new\s+Function/, /document\.write/, /insertAdjacentHTML/, /outerHTML/].forEach(function (re) {
    assert.ok(!re.test(CODE), 'niet toegestaan in de scripts: ' + re);
  });
  assert.deepEqual(alle(/<[a-z][^>]*\s(on[a-z]+)\s*=/gi, OPMAAK), [], 'klikacties gaan via data-act, niet via on-kenmerken');
  assert.ok(!/javascript:/i.test(HTML));
});

test('innerHTML krijgt alleen HTML die de kern heeft opgebouwd (met esc)', function () {
  const toewijzingen = alle(/\.innerHTML\s*=\s*([^;]+);/g, CODE);
  assert.ok(toewijzingen.length >= 4);
  toewijzingen.forEach(function (t) { assert.match(t.trim(), /^teken[A-Z]\w*\(/, 'innerHTML = ' + t); });
  // de kern ontsnapt elke tekst die ze in HTML zet: in de teken-functies staat geen aaneenschakeling zonder esc van een veld
  // met tekst van de gebruiker
  const kern = deel('tijdlijn-kern');
  ['naam', 'eigenaar', 'toelichting', 'titel', 'tekst', 'fout', 'periode', 'label', 'sleutel'].forEach(function (veld) {
    const ruw = alle(new RegExp("'\\s*\\+\\s*((?:r|p|k)\\." + veld + ")\\s*\\+\\s*'", 'g'), kern);
    assert.deepEqual(ruw, [], 'tekst van de gebruiker zonder esc in de kern');
  });
});

/* ---- opbouw in delen ---- */
test('de delen: gedeeld, de kernen en het schermdeel, elk in strikte modus', function () {
  assert.deepEqual(DELEN.map(function (s) { return s.deel; }), ['gedeeld', 'gegevens-kern', 'tijdlijn-kern', 'tijdlijn']);
  DELEN.forEach(function (s) { assert.match(s.code, /^\s*'use strict';/, s.deel); });
});

test('de kernen zijn DOM-vrij', function () {
  ['gegevens-kern', 'tijdlijn-kern'].forEach(function (naam) {
    [/\bdocument\b/, /\bwindow\b/, /addEventListener/, /querySelector/, /getElementById/, /\bsetTimeout\b/, /\bsetInterval\b/, /\bnavigator\b/, /\blocation\b/].forEach(function (re) {
      assert.ok(!re.test(deel(naam)), naam + ' gebruikt ' + re);
    });
  });
  assert.equal(alle(/\bwindow\b/g, deel('gedeeld'), 0).length, 1, 'gedeeld zet alleen window.TIMELINE');
});

test('bestanden gaan alleen via de gegevenslaag', function () {
  const scherm = deel('tijdlijn');
  [/getFileHandle/, /getDirectoryHandle/, /createWritable/, /removeEntry/, /\.entries\s*\(/, /\.getFile\s*\(/, /arrayBuffer/, /FileReader/, /TextDecoder/, /\.text\s*\(/].forEach(function (re) {
    assert.ok(!re.test(scherm), 'het schermdeel gebruikt ' + re);
    assert.ok(!re.test(deel('tijdlijn-kern')), 'de kern van de tijdlijn gebruikt ' + re);
  });
  // in de gegevenslaag zelf is er één plek die schrijft en één die een bestand weghaalt
  const laag = deel('gegevens-kern');
  assert.equal(alle(/createWritable/g, laag, 0).length, 1);
  assert.equal(alle(/removeEntry\(/g, laag, 0).length, 1);
  assert.match(laag, /async function haalWeg\(naam\) \{ await map\.removeEntry\(naam\); \}/);
  // het schermdeel geeft een bestand alleen een andere naam via de laag (verwijderen van een project)
  assert.equal(alle(/laag\.hernoem\(/g, scherm, 0).length, 1);
});

test('de bewaking op wijzigingen van buitenaf: één timer, en ze leest alleen', function () {
  const scherm = deel('tijdlijn');
  // één timer in de hele pagina, met een vaste tussentijd, en ook als het tabblad weer in beeld komt
  assert.equal(alle(/\bsetInterval\s*\(/g, CODE, 0).length, 1);
  assert.match(scherm, /const KIJK_ELKE = 3000;/);
  assert.match(scherm, /setInterval\(function \(\) \{ voerUit\(kijk\); \}, KIJK_ELKE\);\s*document\.addEventListener\('visibilitychange', function \(\) \{ voerUit\(kijk\); \}\);/);
  // ze doet niets terwijl er iets anders loopt, een venster open staat of het tabblad niet in beeld is
  assert.match(scherm, /function magKijken\(\) \{ return !!staat\.laag && !zonderMap\(\) && !staat\.bezig && !sleep && !document\.hidden && !document\.querySelector\('dialog\[open\]'\); \}/);
  // de ronde zelf schrijft geen project en haalt er geen weg: ze leest, en houdt alleen de reservekopie bij
  const ronde = (/async function kijk\(\) \{[\s\S]*?\n  \}\n/.exec(scherm) || [''])[0];
  assert.ok(ronde.length > 500, 'de functie kijk is gevonden');
  [/\.schrijf\(/, /\.hernoem\(/, /\.verwijder\(/, /leverDownload/, /vraag\(/].forEach(function (re) { assert.ok(!re.test(ronde), 'de bewaking gebruikt ' + re); });
  assert.equal(alle(/await laag\.lees\(naam\);\s*if \(laag !== staat\.laag \|\| !magKijken\(\)\) break;/g, ronde, 0).length, 1, 'direct na het lezen wordt opnieuw gekeken of het nog mag');
});

test('instellingen: één bestand in de map, geschreven via de gegevenslaag op één plek; nog steeds niets in de browser', function () {
  const scherm = deel('tijdlijn'), kernTekst = deel('tijdlijn-kern');
  assert.match(kernTekst, /const INSTELLINGEN = 'timeline-instellingen\.json';/);
  // één plek die het bestand schrijft (als eigen bestand van de pagina) en één die het leest
  assert.deepEqual(alle(/laag\.(schrijf|lees|verwijder|hernoem)\(INSTELLINGEN[^)]*\)/g, scherm, 0), ["laag.schrijf(INSTELLINGEN, tekst, { eigen: true, magLeeg: true })", 'laag.lees(INSTELLINGEN)']);
  // zonder map wordt er niets gelezen of geschreven
  assert.match(scherm, /if \(laag\.alleenLezen\) return '';\s*const r = await laag\.lees\(INSTELLINGEN\)/);
  assert.match(scherm, /function bewaarKeuzes\(\) \{\s*const i = staat\.instellingen, laag = staat\.laag;\s*if \(i\.uit \|\| !laag\) return;/);
  // de kern ontleedt het bestand met JSON.parse binnen een try, en nergens anders wordt tekst van buiten uitgevoerd
  assert.equal(alle(/JSON\.parse\(/g, kernTekst, 0).length, 1);
  assert.match(kernTekst, /try \{ ruw = JSON\.parse\(String\(tekst\)\.replace\(\/\^\\uFEFF\/, ''\)\); \} catch \(e\) \{ ruw = null; \}/);
  [/\beval\s*\(/, /new Function\b/, /localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/].forEach(function (re) { assert.ok(!re.test(CODE), 'de pagina gebruikt ' + re); });
});

test('zonder map: een download komt van één plek, en het bestandsveld laat alle bestanden kiezen', function () {
  const scherm = deel('tijdlijn');
  assert.equal((CODE.match(/createObjectURL/g) || []).length, 1, 'één plek die een download maakt');
  assert.match(scherm, /function leverDownload\(naam, tekst\) \{\s*const adres = URL\.createObjectURL\(new Blob\(\[tekst\], \{ type: 'text\/markdown;charset=utf-8' \}\)\)/);
  assert.equal((scherm.match(/leverDownload\(/g) || []).length, 2, 'de functie en één aanroep (in opslaan)');
  assert.ok(!/createObjectURL|\.download\b/.test(deel('gegevens-kern') + deel('tijdlijn-kern')), 'de kernen maken geen download');
  // zonder accept: op een telefoon zijn .md-bestanden met een filter soms niet te kiezen; de pagina filtert zelf op .md
  assert.deepEqual(alle(/(<input type="file"[^>]*>)/g, OPMAAK), ['<input type="file" id="bestanden" multiple hidden>']);
  assert.match(scherm, /if \(!\/\\\.md\$\/i\.test\(naam\)\) continue;/);
});

test('namen die het schermdeel uit de kern ophaalt, worden ook gebruikt; en ze bestaan in de kern', function () {
  const scherm = deel('tijdlijn');
  const m = /const \{([^}]+)\} = TIMELINE\.kern\.tijdlijn;/.exec(scherm);
  assert.ok(m, 'het schermdeel haalt zijn namen op met const { … } = TIMELINE.kern.tijdlijn;');
  const namen = m[1].split(',').map(function (n) { return n.trim(); }).filter(Boolean);
  assert.ok(namen.length >= 10);
  const rest = scherm.replace(m[0], '');
  const geboden = alle(/(\w+):\s*\w+/g, /TIMELINE\.kern\.tijdlijn = \{([\s\S]*?)\};/.exec(deel('tijdlijn-kern'))[1]);
  namen.forEach(function (n) {
    assert.ok(new RegExp('\\b' + n + '\\b').test(rest), n + ' wordt opgehaald maar niet gebruikt');
    assert.ok(geboden.indexOf(n) >= 0, n + ' bestaat niet in TIMELINE.kern.tijdlijn');
  });
  // en omgekeerd: wat de kern aanbiedt, wordt door het schermdeel of door de kern zelf gebruikt
  geboden.forEach(function (n) {
    const inKern = alle(new RegExp('\\b' + n + '\\b', 'g'), deel('tijdlijn-kern'), 0).length;
    assert.ok(namen.indexOf(n) >= 0 || inKern > 3, n + ' wordt nergens gebruikt');
  });
});

/* ---- klikacties en elementen ---- */
function tabel(naam) {
  const m = new RegExp('const ' + naam + ' = \\{([\\s\\S]*?)\\n  \\};|const ' + naam + ' = \\{([^\\n]*)\\};').exec(deel('tijdlijn'));
  assert.ok(m, 'de tabel ' + naam + ' staat in het schermdeel');
  return alle(/'([a-z-]+)':/g, m[1] || m[2]);
}

test('elke klikactie (data-act) heeft een functie, en elke functie in de tabel wordt gebruikt', function () {
  const gebruikt = uniek(alle(/data-act="([^"]+)"/g, HTML));
  assert.deepEqual(uniek(tabel('ACTIES')), gebruikt);
  assert.ok(gebruikt.length >= 10);
});

test('elk formulier (data-indien) heeft een functie, en omgekeerd; een formulier heeft zelf geen data-act', function () {
  assert.deepEqual(uniek(tabel('INDIENEN')), uniek(alle(/data-indien="([^"]+)"/g, HTML)));
  assert.equal(alle(/<form\b[^>]*data-act=/g, HTML, 0).length, 0, 'anders zou elke klik in het formulier de actie starten');
  assert.equal(alle(/<form\b/g, HTML, 0).length, alle(/<form\b[^>]*data-indien=/g, HTML, 0).length);
});

test('elke id die het schermdeel opvraagt bestaat, en geen id komt twee keer voor', function () {
  const ids = alle(/\sid="([^"]+)"/g, OPMAAK);
  assert.deepEqual(ids.filter(function (id, i) { return ids.indexOf(id) !== i; }), [], 'dubbele id');
  const gevraagd = uniek(alle(/\bel\('([a-z0-9-]+)'\)/g, deel('tijdlijn')));
  assert.ok(gevraagd.length >= 20);
  assert.deepEqual(gevraagd.filter(function (id) { return ids.indexOf(id) < 0; }), [], 'opgevraagd maar niet in de HTML');
  // labels en aria-verwijzingen wijzen naar een bestaande id
  alle(/\s(?:for|aria-labelledby|aria-describedby)="([^"]+)"/g, OPMAAK).forEach(function (id) { assert.ok(ids.indexOf(id) >= 0, 'verwijzing naar ' + id); });
});

test('knoppen hebben een type, en elk invoerveld heeft een label', function () {
  alle(/<button\b([^>]*)>/g, OPMAAK).forEach(function (attrs) { assert.match(attrs, /\stype="(button|submit)"/, '<button' + attrs + '>'); });
  const labels = alle(/<label for="([^"]+)"/g, OPMAAK);
  alle(/<(?:input|select|textarea)\b([^>]*)>/g, OPMAAK).forEach(function (attrs) {
    const id = (/\sid="([^"]+)"/.exec(attrs) || [])[1];
    assert.ok(/aria-label="/.test(attrs) || /type="file"/.test(attrs) || labels.indexOf(id) >= 0, 'veld zonder label: ' + attrs);
  });
});

/* ---- stijlen en afdrukken ---- */
// de stijlen uit de kern: [{ sleutel, naam }]
function stijlen() {
  const m = /const STIJLEN = \[([^\n]+)\];/.exec(deel('tijdlijn-kern'));
  assert.ok(m, 'de kern heeft de lijst STIJLEN');
  const uit = [], re = /\{ sleutel: '([a-z]+)', naam: '([^']+)' \}/g;
  let s;
  while ((s = re.exec(m[1]))) uit.push({ sleutel: s[1], naam: s[2] });
  return uit;
}

test('stijlen: de eerste is de standaard zonder eigen regels; elke andere heeft regels in de opmaak, en geen andere stijl heeft die', function () {
  const lijst = stijlen();
  assert.deepEqual(lijst.map(function (s) { return s.sleutel; }), ['standaard', 'compact', 'presentatie']);
  assert.match(OPMAAK, /<body data-map="geen" data-browser="map" data-stijl="standaard"[ >]/, 'de pagina begint in de eerste stijl');
  const inOpmaak = uniek(alle(/body\[data-stijl="([a-z]+)"\]/g, CSS));
  assert.deepEqual(inOpmaak, uniek(lijst.slice(1).map(function (s) { return s.sleutel; })));
  // de stijl staat op één plek: op body. Het schermdeel zet haar daar en nergens anders, en bewaart haar nergens
  const scherm = deel('tijdlijn');
  assert.equal(alle(/dataset\.stijl\s*=/g, scherm, 0).length, 1);
  assert.match(scherm, /document\.body\.dataset\.stijl = staat\.stijl;/);
  assert.match(scherm, /staat\.stijl = kiesStijl\(e\.target\.value\)/, 'een keuze gaat eerst door kiesStijl');
  // een stijl verandert alleen maten en plaatsing: geen eigen kleuren, en lettergroottes uit de vaste schaal
  cssRegels().filter(function (r) { return /data-stijl/.test(r.selector); }).forEach(function (r) {
    assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(r.inhoud), 'een kleur in ' + r.selector);
    assert.ok(/^(body\[data-stijl="[a-z]+"\]( [^,]+)?)(, body\[data-stijl="[a-z]+"\] [^,]+)*$/.test(r.selector), 'elke selector van een stijl begint bij body: ' + r.selector);
  });
});

test('afdrukken: één plek die de browser om een afdruk vraagt; liggend, en donker alleen op het scherm', function () {
  const scherm = deel('tijdlijn');
  assert.equal(alle(/\bprint\s*\(/g, CODE, 0).length, 1, 'één aanroep van print');
  assert.match(scherm, /function afdrukken\(\) \{\s*if \(huidig\(\)\) window\.print\(\);\s*\}/);
  assert.ok(!/\bprint\b/.test(deel('gegevens-kern') + deel('tijdlijn-kern').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')), 'de kernen drukken niet af');
  assert.match(scherm, /window\.addEventListener\('beforeprint', afdrukTitel\);\s*window\.addEventListener\('afterprint', teken\);/);
  assert.deepEqual(alle(/@page \{([^}]*)\}/g, CSS).map(function (x) { return x.trim(); }), ['size: landscape;']);
  // de donkere kleuren gelden alleen op het scherm: op papier staan altijd de lichte
  assert.deepEqual(alle(/@media ([^{]*prefers-color-scheme[^{]*)\{/g, CSS).map(function (x) { return x.trim(); }), ['screen and (prefers-color-scheme: dark)']);
  const papier = cssRegels().filter(function (r) { return r.omgeving === '@media print'; });
  assert.deepEqual(papier.filter(function (r) { return r.selector === ':root'; }).map(function (r) { return r.inhoud.trim(); }), ['color-scheme: light;']);
  const weg = papier.filter(function (r) { return /display: none !important/.test(r.inhoud); }).map(function (r) { return r.selector.split(', '); });
  assert.equal(weg.length, 1, 'één regel die verbergt wat niet op papier komt');
  ['.balk', '.zijbalk', '.projectacties', 'dialog'].forEach(function (sel) { assert.ok(weg[0].indexOf(sel) >= 0, sel + ' komt niet op papier'); });
});

/* ---- release notes en hulp ---- */
test('de release notes: vaste vorm, nieuwste bovenaan, elke versie precies 1 hoger', function () {
  const sectie = /<dialog id="releasenotes"[\s\S]*?<\/dialog>/.exec(HTML);
  assert.ok(sectie, 'er is een onderdeel #releasenotes');
  const vorm = /<div class="release"><h2><span class="versie">v(\d+)<\/span> ([^<]+) <span class="datum">(\d{1,2}) (jan|feb|mrt|apr|mei|jun|jul|aug|sep|okt|nov|dec) (\d{4})<\/span><\/h2><ul>((?:<li>(?:(?!<\/li>).)*<\/li>)+)<\/ul><\/div>/g;
  const versies = [];
  let m;
  while ((m = vorm.exec(sectie[0]))) versies.push({ nr: +m[1], titel: m[2], punten: alle(/<li>((?:(?!<\/li>).)*)<\/li>/g, m[6]) });
  assert.equal(versies.length, alle(/class="release"/g, sectie[0], 0).length, 'elke vermelding heeft de vaste vorm');
  assert.ok(versies.length >= 1);
  versies.forEach(function (v, i) {
    assert.equal(v.nr, versies.length - i, 'de versies lopen af met stappen van 1, tot v1');
    assert.ok(v.titel.trim().length > 3, 'v' + v.nr + ' heeft een titel');
    const n = v.punten.length;
    assert.ok(n >= 3, 'v' + v.nr + ': minstens één wijziging, de tests en de handmatige actie');
    assert.match(v.punten[n - 1], /^Handmatige actie: .+/, 'v' + v.nr + ' eindigt met de handmatige actie');
    assert.match(v.punten[n - 2], /^Tests: .+/, 'v' + v.nr + ' noemt de tests');
    v.punten.slice(0, n - 2).forEach(function (p) { assert.match(p, /^<span class="soort (nieuw|herstel)">\1<\/span>.+/, 'v' + v.nr + ': ' + p); });
  });
});

test('de hulp staat in de pagina, in de je-vorm, en noemt elke knop', function () {
  const hulp = (/<dialog id="hulp"[\s\S]*?<\/dialog>/.exec(HTML) || [''])[0];
  assert.ok(hulp.length > 1000);
  assert.ok(!/\b(u|uw)\b/i.test(hulp.replace(/<[^>]+>/g, ' ')), 'de hulp spreekt je aan met je, niet met u');
  ['Map kiezen', 'Andere map kiezen', 'Nieuw project', 'Taak toevoegen', 'Opslaan', 'Wijzigingen weggooien', 'Maanden', 'Kwartalen', 'Bestanden kiezen', 'Andere bestanden kiezen', 'Downloaden', 'Werken zonder map', '.concept', '2027-Q2', 'Edge', 'Chrome', 'Rechtsboven kies je bij Stijl', 'Opslaan als pdf', 'Kop- en voetteksten', 'Mijlpaal', 'Zonder fase', 'potlood', '<code>Fase</code>', 'Omhoog en Omlaag', 'tik je eerst op Volgorde', 'Komt na', 'Te laat', 'Vertraagd', 'Vervallen', '<code>vertraagd</code>', 'Ctrl+Z', 'Ctrl+Y', 'Cmd', 'Slepen', 'ingedrukt', 'Escape annuleert', 'Zoek een taak', 'Filter wissen', 'Volgorde van het bestand', 'Nog niet af', 'verandert alleen wat je ziet', 'Bij <strong>Jaren</strong>', 'Automatisch', 'stippelrand', '<strong>Tijdlijn</strong> en <strong>Lijst</strong>', 'een tabel', 'het venster Project', 'Kopie maken', '(kopie)', '<code>.verwijderd</code>', 'alleen uit de pagina', 'Wijzigingen buiten de pagina', 'om de paar seconden', 'Versie uit het bestand laden', 'Mijn versie houden', 'Zonder map kan de pagina dit niet', 'Wat de pagina onthoudt', '<code>timeline-instellingen.json</code>', 'niet in de browser', 'Zonder map onthoudt de pagina niets'].forEach(function (woord) {
    assert.ok(hulp.indexOf(woord) >= 0, 'de hulp noemt ' + woord);
  });
  // de knop om af te drukken, en elke stijl uit de keuzelijst
  const afdruk = /<button type="button" class="knop" id="knop-afdrukken" data-act="afdrukken" title="([^"]+)" disabled><svg [^>]*aria-hidden="true">.*?<\/svg><span class="op-breed">([^<]+)<\/span><\/button>/.exec(OPMAAK);
  assert.ok(afdruk, 'de knop om af te drukken staat in de balk, met een pictogram en een tekst');
  assert.match(afdruk[1], /pdf/, 'ook zonder tekst (op een smal scherm) zegt de knop wat hij doet');
  assert.ok(hulp.indexOf(afdruk[2]) >= 0, 'de hulp noemt de knop ' + afdruk[2]);
  stijlen().forEach(function (s) { assert.ok(hulp.indexOf('<li>' + s.naam + ': ') >= 0, 'de hulp legt de stijl ' + s.naam + ' uit'); });
  // de knoppen met alleen een pictogram: hun naam (aria-label) staat in de hulp, en de titel noemt de sneltoets
  const vierkant = alle(/<button type="button" class="knop vierkant"[^>]*title="[^"]*\(Ctrl\+[ZY]\)" aria-label="([^"]+)" disabled>/g, OPMAAK);
  assert.deepEqual(vierkant, ['Ongedaan maken', 'Opnieuw']);
  vierkant.forEach(function (naam) { assert.ok(hulp.indexOf(naam) >= 0, 'de hulp noemt de knop ' + naam); });
  // elke knop met een vaste tekst in de werkbalken komt in de hulp voor
  alle(/<button type="button" class="knop[^"]*"[^>]*data-act="(?:map-kies|bestanden-kies|project-nieuw|taak-nieuw|weggooien|opslaan)"[^>]*>([^<]+)<\/button>/g, OPMAAK).forEach(function (tekst) {
    assert.ok(hulp.indexOf(tekst) >= 0, 'de hulp noemt de knop ' + tekst);
  });
});

/* ---- CSS ---- */
// de soorten stukken waaruit de kern een lijn van voorganger naar opvolger opbouwt (stuk('…') in maakModel)
function lijnSoorten() {
  const uit = [];
  alle(/stuk\(([^()]*)\)/g, deel('tijdlijn-kern')).forEach(function (argumenten) { alle(/'([a-z-]+)'/g, argumenten).forEach(function (x) { uit.push(x); }); });
  return uniek(uit);
}
// de regels van de stijl, per omgeving (buiten of binnen een @media): [{ omgeving, selector, inhoud }]
function cssRegels() {
  const tekst = CSS.replace(/\/\*[\s\S]*?\*\//g, ''), uit = [];
  let i = 0, omgeving = '';
  while (i < tekst.length) {
    const open = tekst.indexOf('{', i), dicht = tekst.indexOf('}', i);
    if (open < 0 || (dicht >= 0 && dicht < open)) { if (dicht < 0) break; omgeving = ''; i = dicht + 1; continue; }
    const kop = tekst.slice(i, open).trim().replace(/\s+/g, ' ');
    if (kop.charAt(0) === '@') { omgeving = kop; i = open + 1; continue; }
    const eind = tekst.indexOf('}', open);
    uit.push({ omgeving: omgeving, selector: kop, inhoud: tekst.slice(open + 1, eind) });
    i = eind + 1;
  }
  return uit;
}

test('CSS: geen dubbele selectors', function () {
  const regels = cssRegels(), gezien = {};
  assert.ok(regels.length > 80);
  regels.forEach(function (r) {
    const sleutel = r.omgeving + ' | ' + r.selector;
    assert.ok(!gezien[sleutel], 'dubbele selector: ' + sleutel);
    gezien[sleutel] = true;
  });
  assert.deepEqual(uniek(regels.map(function (r) { return r.omgeving; })), ['', '@media (hover: none)', '@media (max-width: 720px)', '@media print', '@media screen and (prefers-color-scheme: dark)']);
});

test('CSS: lettergroottes alleen via de vaste schaal', function () {
  const schaal = alle(/--tekst-(\d+):\s*(\d+)px;/g, CSS, 0);
  assert.deepEqual(schaal, ['--tekst-11: 11px;', '--tekst-12: 12px;', '--tekst-13: 13px;', '--tekst-14: 14px;', '--tekst-16: 16px;', '--tekst-18: 18px;', '--tekst-22: 22px;']);
  alle(/font-size:\s*([^;}]+)/g, CSS).forEach(function (waarde) { assert.match(waarde.trim(), /^var\(--tekst-(11|12|13|14|16|18|22)\)$/, 'font-size: ' + waarde); });
  alle(/[^-]font:\s*([^;}]+)/g, CSS).forEach(function (waarde) { assert.equal(waarde.trim(), 'inherit', 'font: ' + waarde); });
  assert.ok(!/font-size/.test(OPMAAK) && !/fontSize|font-size/.test(CODE), 'geen lettergrootte buiten de stijl');
  // elke maat van de schaal wordt gebruikt
  [11, 12, 13, 14, 16, 18, 22].forEach(function (n) { assert.ok(CSS.indexOf('var(--tekst-' + n + ')') >= 0, '--tekst-' + n + ' wordt gebruikt'); });
});

test('CSS: kleuren alleen via variabelen, met voor elke kleur een donkere variant', function () {
  const buiten = CSS.split('\n').filter(function (regel) { return !/^\s*--[\w-]+:/.test(regel); }).join('\n');
  assert.deepEqual(alle(/(#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\()/g, buiten), [], 'een losse kleur buiten de variabelen');
  assert.ok(!/(#[0-9a-fA-F]{3,8}\b|rgba?\()/.test(OPMAAK.replace(/&#\d+;/g, '')), 'geen kleur in de HTML');
  const blok = function (re) { return alle(/^\s*(--[\w-]+):\s*(?:#|rgba?\(|0 )/gm, (re.exec(CSS) || ['', ''])[1]); };
  const licht = blok(/^:root \{([\s\S]*?)\n\}/m), donker = blok(/prefers-color-scheme: dark\) \{\s*:root \{([\s\S]*?)\}/);
  assert.ok(licht.length >= 25);
  assert.deepEqual(uniek(donker), uniek(licht), 'licht en donker hebben dezelfde kleurvariabelen');
});

test('CSS: elke variabele die wordt gebruikt bestaat, en elke variabele wordt gebruikt', function () {
  const gezet = uniek(alle(/(--[\w-]+)\s*:/g, CSS).concat(alle(/(--tl-[\w-]+):/g, CODE)));
  const gebruikt = uniek(alle(/var\((--[\w-]+)\)/g, CSS));
  assert.deepEqual(gebruikt.filter(function (v) { return gezet.indexOf(v) < 0; }), [], 'gebruikt maar nergens gezet');
  assert.deepEqual(gezet.filter(function (v) { return gebruikt.indexOf(v) < 0; }), [], 'gezet maar nergens gebruikt');
});

test('CSS: elke klasse in de stijl komt voor in de pagina, en omgekeerd', function () {
  const inStijl = uniek(alle(/\.([a-z][\w-]*)/g, cssRegels().map(function (r) { return r.selector; }).join(' ')));
  const inPagina = uniek(alle(/class="([^"]*)"/g, OPMAAK).concat(alle(/class="([^"']*)["']/g, CODE)).join(' ').split(/\s+/).filter(Boolean)
    .concat(['fout', 'actief', 'onleesbaar', 'nu', 'met-vandaag', 'primair', 'gevaar', 'status-gepland', 'status-bezig', 'status-vertraagd', 'status-klaar', 'status-vervallen', 'laat', 'tl-vervallen', 'rand', 'sleept', 'knip-begin', 'knip-einde', 'tl-eerder', 'tl-later'].filter(function (k) { return CODE.indexOf(k) >= 0; }))
    .concat(lijnSoorten().map(function (x) { return 'tl-' + x; })));
  assert.deepEqual(inStijl.filter(function (k) { return inPagina.indexOf(k) < 0; }), [], 'klasse in de stijl die de pagina niet gebruikt');
  // 'status-' is het begin van een samengestelde naam ('status-' + status): elke status moet zijn eigen klasse hebben
  // en 'tl-' is het begin van de klasse van een stuk lijn ('tl-' + soort): elke soort heeft haar eigen klasse
  const zonderStijl = ['release', 'nieuw', 'herstel', 'versie', 'datum', 'projectkop-tekst', 'status-', 'tl-'];
  assert.deepEqual(lijnSoorten(), ['boven', 'door', 'in-boven', 'in-onder', 'onder', 'recht', 'stomp', 'terug']);
  lijnSoorten().forEach(function (x) { assert.ok(inStijl.indexOf('tl-' + x) >= 0, 'het stuk lijn ' + x + ' heeft een klasse in de stijl'); });
  assert.deepEqual(inPagina.filter(function (k) { return inStijl.indexOf(k) < 0 && zonderStijl.indexOf(k) < 0; }), [], 'klasse in de pagina zonder stijl');
  const statussen = alle(/'([a-z]+)'/g, /const STATUSSEN = \[([^\]]+)\]/.exec(CODE)[1]);
  assert.deepEqual(statussen, ['gepland', 'bezig', 'vertraagd', 'klaar', 'vervallen']);
  statussen.forEach(function (s) { assert.ok(inStijl.indexOf('status-' + s) >= 0, 'de status ' + s + ' heeft een klasse in de stijl'); });
});

/* ---- de bronbestanden ---- */
test('geen onzichtbare tekens in het HTML-bestand (een BOM schrijf je als \\uFEFF)', function () {
  assert.deepEqual(alle(/([\uFEFF\u200B\u200C\u200D\u2060\u00AD])/g, HTML).map(function (c) { return 'U+' + c.charCodeAt(0).toString(16); }), []);
  assert.ok(!/\t/.test(HTML), 'geen tabs');
  assert.ok(!/[ \t]+\n/.test(HTML), 'geen spaties aan het eind van een regel');
  assert.match(HTML, /^<!DOCTYPE html>\n<html lang="nl">/);
  assert.match(HTML, /<title>Timeline<\/title>/);
});
