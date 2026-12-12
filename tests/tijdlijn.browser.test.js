'use strict';
// De tijdlijn in een echte browser, met de nagebootste map (tests/hulp/nepmap.js): de map kiezen, de tijdlijn meten, taken
// toevoegen, wijzigen en verwijderen, opslaan, de reservekopie van niet-opgeslagen werk en de vraag bij een wijziging van
// buitenaf. Alle gegevens zijn synthetisch; er wordt nooit een echt bestand gelezen of geschreven.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openPagina, browserPad } = require('./hulp/browser');
const { openMetNepMap, nepReeks } = require('./hulp/nepmap');
const gouden = require('./gouden/maak');

const overslaan = browserPad() ? false : 'geen Chromium-browser gevonden';

const KOP = '| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n';
const WEBSITE = '# Website vernieuwen\n\nVrije tekst van de gebruiker.\n\n' + KOP + '| Ontwerp | 2026-10 | 2027-01 | bezig | Anna | Eerste schetsen |\n| Bouw | 2027-Q1 | 2027-Q2 | gepland | Bram | |\n| Livegang | 2027-07 | 2027-07 | klaar | | |\n\nSlot.\n';
const KANTOOR = '# Kantoor verhuizen\n\n| Taak | Begin | Einde |\n| --- | --- | --- |\n| Zoeken | 2026-09 | 2029-02 |\n';

async function metMap(bestanden, f, breedte, hoogte, opties) {
  const p = await openPagina(breedte || 1280, hoogte || 800, opties);
  try {
    await openMetNepMap(p, bestanden);
    await f(p);
    assert.deepEqual(p.fouten, [], 'de pagina gaf fouten');
    assert.deepEqual(p.console.filter(function (c) { return c.soort === 'error' || c.soort === 'warning'; }), [], 'de console is schoon');
  } finally { await p.sluit(); }
}
const q = function (x) { return JSON.stringify(x); };
// een echte klik met de muis (zie klik in tests/hulp/browser.js)
const klik = function (p, sel) { return p.klik(sel); };
const tekst = function (p, sel) { return p.evalJs('document.querySelector(' + q(sel) + ').textContent'); };
const zichtbaar = function (p, sel) { return p.evalJs('(function () { const e = document.querySelector(' + q(sel) + '); return !!e && e.getClientRects().length > 0; })()'); };
const bestand = function (p, naam) { return p.evalJs('(function () { const b = window.__map.bestanden[' + q(naam) + ']; return b === undefined ? null : b; })()'); };
const melding = function (p) { return tekst(p, '#melding'); };
const namen = function (p) { return p.evalJs("Array.from(document.querySelectorAll('.tl-rij .tl-taak')).map(function (e) { return e.textContent; })"); };
const projecten = function (p) { return p.evalJs("Array.from(document.querySelectorAll('#projecten .projectknop')).map(function (e) { return e.textContent + (e.classList.contains('actief') ? ' *' : ''); })"); };
const open = function (p, id) { return p.evalJs('document.getElementById(' + q(id) + ').open'); };
// het taakvenster invullen (alleen de genoemde velden) en indienen
function vulTaak(p, velden) {
  return p.evalJs('(function (v) { for (const k in v) document.getElementById("taak-" + k).value = v[k]; document.querySelector("#taakvenster form").requestSubmit(); return 0; })(' + q(velden) + ')');
}
async function antwoord(p, sleutel) {
  await p.wachtTot("document.getElementById('vraag').open");
  await klik(p, '#vraag-' + sleutel);
  await p.wachtTot("!document.getElementById('vraag').open");
}
async function escape(p) {
  await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
}
// de vaste onderdelen van de tijdlijn, als losse getallen (een DOMRect komt niet terug uit de pagina)
const METING = `(function () {
  const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
  const spoor = document.querySelector('.tl-spoor');
  return {
    kolommen: Array.from(document.querySelectorAll('.tl-kolom')).map(r),
    jaren: Array.from(document.querySelectorAll('.tl-jaar')).map(r),
    balken: Array.from(document.querySelectorAll('.tl-balk')).map(r),
    sporen: Array.from(document.querySelectorAll('.tl-spoor')).map(r),
    namen: Array.from(document.querySelectorAll('.tl-naam')).map(r),
    vandaag: spoor && document.querySelector('.tl.met-vandaag') ? spoor.getBoundingClientRect().left + parseFloat(getComputedStyle(spoor, '::before').left) : null,
    rol: r(document.querySelector('.tl-rol')),
    schuift: document.querySelector('.tl-rol').scrollWidth - document.querySelector('.tl-rol').clientWidth,
    paginaBreder: document.documentElement.scrollWidth - window.innerWidth
  };
})()`;
const bijna = function (a, b, marge, wat) { assert.ok(Math.abs(a - b) <= marge, wat + ': ' + a + ' is niet ' + b + ' (±' + marge + ')'); };
// Sinds v17 schrijft de pagina wat je kiest om te zien (stijl, beeld, weergave, jaren, ingeklapte fasen) in één eigen bestand.
// ZONDER_INST: wat de pagina schreef zonder dat bestand, dus de projecten en hun reservekopieën.
const INST = 'timeline-instellingen.json';
const ZONDER_INST = 'window.__geschreven.filter(function (n) { return n !== "' + INST + '"; })';

test('map kiezen: de projecten in de zijbalk, het eerste geopend', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR, 'notitie.txt': 'geen project', 'website.md.concept.oud': 'x' }, async function (p) {
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Website vernieuwen']);
    assert.equal(await tekst(p, '#mapnaam'), 'Map: testmap');
    assert.equal(await melding(p), '2 projecten geopend.');
    assert.equal(await tekst(p, '#project-titel'), 'Kantoor verhuizen');
    assert.equal(await tekst(p, '#project-info'), '1 taak · 2026 – 2029');
    assert.equal(await p.evalJs('document.title'), 'Kantoor verhuizen – Timeline');
    // vier jaar: standaard in kwartalen
    assert.equal(await p.evalJs("document.getElementById('weergave-kwartalen').getAttribute('aria-pressed')"), 'true');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-kolom').length"), 16);
    for (const sel of ['#start', '#geen-project']) assert.equal(await zichtbaar(p, sel), false);
    for (const sel of ['#zijbalk', '#project', '#knop-taak-nieuw', '#knop-project-nieuw']) assert.equal(await zichtbaar(p, sel), true);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled && document.getElementById('knop-weggooien').disabled"), true);
    // een ander project openen: twee jaar, dus in maanden
    await klik(p, '#projecten [data-naam="website.md"]');
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen', 'Website vernieuwen *']);
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2026 – 2027');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    assert.equal(await p.evalJs("document.getElementById('weergave-maanden').getAttribute('aria-pressed')"), 'true');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-kolom').length"), 24);
    // er is niets geschreven door alleen te openen en te kijken
    assert.deepEqual(await p.evalJs('window.__geschreven'), []);
  });
});

test('de tijdlijn: balken liggen precies op hun kolommen, in maanden en in kwartalen', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    let m = await p.evalJs(METING);
    assert.equal(m.kolommen.length, 24);
    assert.equal(m.jaren.length, 2);
    assert.equal(m.balken.length, 3);
    assert.equal(m.paginaBreder <= 0, true, 'de pagina schuift niet opzij');
    assert.equal(m.schuift, 0, 'twee jaar in maanden past zonder schuiven op 1280 px');
    // de kolommen zijn even breed en sluiten aan; een jaar is twaalf kolommen breed
    const breed = m.kolommen[0][1] - m.kolommen[0][0];
    m.kolommen.forEach(function (k, i) { bijna(k[1] - k[0], breed, 0.6, 'kolom ' + i); if (i) bijna(k[0], m.kolommen[i - 1][1], 0.6, 'kolom ' + i + ' sluit aan'); });
    bijna(m.jaren[0][0], m.kolommen[0][0], 0.6, '2026 begint bij januari');
    bijna(m.jaren[1][0], m.kolommen[12][0], 0.6, '2027 begint bij de dertiende kolom');
    bijna(m.kolommen[0][0], m.sporen[0][0], 0.6, 'de schaal en het spoor beginnen op dezelfde plek');
    bijna(m.kolommen[23][1], m.sporen[0][1], 0.6, 'en eindigen op dezelfde plek');
    // Ontwerp: oktober 2026 t/m januari 2027; Bouw: Q1 t/m Q2 2027; Livegang: juli 2027 (2 px binnen de kolom)
    [[9, 12], [12, 17], [18, 18]].forEach(function (span, i) {
      bijna(m.balken[i][0], m.kolommen[span[0]][0] + 2, 1, 'balk ' + i + ' links');
      bijna(m.balken[i][1], m.kolommen[span[1]][1] - 2, 1, 'balk ' + i + ' rechts');
      assert.ok(m.balken[i][2] > m.sporen[i][2] && m.balken[i][3] < m.sporen[i][3], 'balk ' + i + ' ligt in zijn eigen rij');
    });
    // vandaag is 29 november 2026: de lijn staat aan het eind van de kolom van november
    bijna(m.vandaag, m.kolommen[10][0] + breed * 28.5 / 30, 1.5, 'de lijn van vandaag');
    assert.equal(await p.evalJs("document.querySelector('.tl-kolom.nu').textContent + ' ' + document.querySelector('.tl-kolom.nu').title"), 'nov november 2026');
    // dezelfde taken in kwartalen: acht kolommen, de balken op dezelfde maanden
    await klik(p, '#weergave-kwartalen');
    m = await p.evalJs(METING);
    assert.equal(m.kolommen.length, 8);
    const kw = m.kolommen[0][1] - m.kolommen[0][0];
    bijna(m.balken[0][0], m.kolommen[3][0] + 2, 1, 'Ontwerp begint bij Q4 2026');
    bijna(m.balken[0][1], m.kolommen[4][0] + kw / 3 - 2, 1, 'Ontwerp eindigt na de eerste maand van Q1 2027');
    bijna(m.balken[1][0], m.kolommen[4][0] + 2, 1, 'Bouw begint bij Q1 2027');
    bijna(m.balken[1][1], m.kolommen[5][1] - 2, 1, 'Bouw eindigt met Q2 2027');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-kolom')).map(function (e) { return e.textContent; })"), ['Q1', 'Q2', 'Q3', 'Q4', 'Q1', 'Q2', 'Q3', 'Q4']);
    // onder de naam: de status, de periode en de eigenaar; de toelichting eronder
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-naam')).map(function (e) { return Array.from(e.children).map(function (c) { return c.className.split(' ')[0] + '=' + Array.from(c.children).map(function (x) { return x.textContent; }).join('|') + (c.children.length ? '' : c.textContent); }); })"), [
      ['tl-taak=Ontwerp', 'tl-meta=Bezig|okt 2026 – jan 2027|Anna', 'tl-toelichting=Eerste schetsen', 'tl-schuif=|'],
      ['tl-taak=Bouw', 'tl-meta=Gepland|Q1 – Q2 2027|Bram', 'tl-schuif=|'],
      ['tl-taak=Livegang', 'tl-meta=Klaar|jul 2027', 'tl-schuif=|']
    ], 'en sinds v6 de twee pijlen voor de volgorde');
    // de status in kleur: gepland licht met een rand, bezig blauw, klaar groen
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-balk')).map(function (e) { return getComputedStyle(e).backgroundColor; })"), ['rgb(31, 95, 191)', 'rgb(230, 235, 242)', 'rgb(43, 122, 87)']);
  });
});

test('de periode staat alleen in een balk als ze past', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    // of de tekst binnen de balk valt (anders staat ze op een tweede regel, buiten de balk)
    const past = "Array.from(document.querySelectorAll('.tl-balk')).map(function (e) { const b = e.getBoundingClientRect(), s = e.querySelector('span').getBoundingClientRect(); return [s.top >= b.top && s.bottom <= b.bottom, s.left >= b.left && s.right <= b.right, Math.round(b.width) > Math.round(s.width) + 16]; })";
    const r = await p.evalJs(past);
    r.forEach(function (x, i) {
      assert.equal(x[0], x[2], 'balk ' + i + ': de tekst staat in de balk precies als er ruimte is (' + x + ')');
      if (x[0]) assert.equal(x[1], true, 'balk ' + i + ': de tekst wordt niet afgekapt');
    });
    // Ontwerp (vier maanden) is te smal voor 'okt 2026 – jan 2027', Bouw (zes maanden) toont 'Q1 – Q2 2027', Livegang (één maand) niets
    assert.deepEqual(r.map(function (x) { return x[0]; }), [false, true, false]);
    // in kwartalen op een breed scherm is er meer ruimte per maand: dan past ook de eerste
    await p.cdp('Emulation.setDeviceMetricsOverride', { width: 1900, height: 800, deviceScaleFactor: 1, mobile: false });
    const breed = await p.evalJs(past);
    breed.forEach(function (x, i) { assert.equal(x[0], x[2], 'breed, balk ' + i + ' (' + x + ')'); });
    assert.deepEqual(breed.map(function (x) { return x[0]; }), [true, true, false]);
    assert.equal(await p.evalJs("document.querySelector('.tl-balk').title"), 'Ontwerp\nokt 2026 – jan 2027\nBezig · Anna\nEerste schetsen');
  });
});

test('een taak toevoegen: eerst alleen in de pagina met een reservekopie, na Opslaan in het bestand', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#knop-taak-nieuw');
    assert.equal(await open(p, 'taakvenster'), true);
    assert.equal(await tekst(p, '#taakvenster-titel'), 'Taak toevoegen');
    assert.equal(await p.evalJs('document.activeElement.id'), 'taak-naam');
    assert.equal(await zichtbaar(p, '#taak-verwijder'), false);
    // de velden beginnen bij de maand van vandaag (de klok staat op 29 november 2026)
    assert.deepEqual(await p.evalJs("['naam', 'begin-deel', 'begin-jaar', 'einde-deel', 'einde-jaar', 'status', 'eigenaar', 'toelichting'].map(function (k) { return document.getElementById('taak-' + k).value; })"), ['', '11', '2026', '11', '2026', 'gepland', '', '']);
    assert.equal(await p.evalJs("document.getElementById('taak-begin-deel').options.length"), 16);
    await vulTaak(p, { naam: 'Testen | accepteren', 'begin-deel': '09', 'begin-jaar': '2027', 'einde-deel': 'Q4', 'einde-jaar': '2027', status: 'gepland', eigenaar: 'Carla', toelichting: 'Met\nklanten' });
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 4");
    assert.equal(await open(p, 'taakvenster'), false);
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang', 'Testen | accepteren']);
    assert.equal(await melding(p), 'Taak toegevoegd. Nog niet opgeslagen.');
    assert.equal(await tekst(p, '#project-info'), '4 taken · 2026 – 2027 · niet opgeslagen');
    assert.equal(await p.evalJs('document.title'), '● Website vernieuwen – Timeline');
    assert.deepEqual(await projecten(p), ['Website vernieuwen● *']);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled || document.getElementById('knop-weggooien').disabled"), false);
    // het bestand is nog niet gewijzigd; naast het bestand staat de reservekopie
    const nieuw = WEBSITE.replace('\n\nSlot.', '\n| Testen \\| accepteren | 2027-09 | 2027-Q4 | gepland | Carla | Met klanten |\n\nSlot.');
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    assert.equal(await bestand(p, 'website.md.concept'), nieuw);
    assert.deepEqual(await p.evalJs('window.__geschreven'), ['website.md.concept']);
    // opslaan: het bestand krijgt alleen de nieuwe regel erbij, de reservekopie verdwijnt
    await klik(p, '#knop-opslaan');
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden) && document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'website.md'), nieuw);
    assert.equal(await melding(p), 'Opgeslagen in website.md.');
    assert.equal(await tekst(p, '#project-info'), '4 taken · 2026 – 2027');
    assert.equal(await p.evalJs('document.title'), 'Website vernieuwen – Timeline');
    assert.deepEqual(await projecten(p), ['Website vernieuwen *']);
    assert.deepEqual(await p.evalJs('window.__geschreven'), ['website.md.concept', 'website.md']);
    assert.deepEqual(await p.evalJs("Object.keys(window.__map.bestanden)"), ['website.md']);
  });
});

test('een taak wijzigen: het venster toont de taak, en alleen haar regel verandert', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '.tl-taak[data-nr="1"]');
    assert.equal(await tekst(p, '#taakvenster-titel'), 'Taak wijzigen');
    assert.equal(await tekst(p, '#taak-bewaar'), 'Wijzigen');
    assert.equal(await zichtbaar(p, '#taak-verwijder'), true);
    assert.deepEqual(await p.evalJs("['naam', 'begin-deel', 'begin-jaar', 'einde-deel', 'einde-jaar', 'status', 'eigenaar', 'toelichting'].map(function (k) { return document.getElementById('taak-' + k).value; })"), ['Bouw', 'Q1', '2027', 'Q2', '2027', 'gepland', 'Bram', '']);
    // niets veranderen en toch op Wijzigen klikken: er verandert niets en er is niets op te slaan
    await vulTaak(p, {});
    assert.equal(await open(p, 'taakvenster'), false);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    assert.deepEqual(await p.evalJs('window.__geschreven'), []);
    // via de balk openen en de status en het einde wijzigen
    await klik(p, '.tl-balk[data-nr="1"]');
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value"), 'Bouw');
    await vulTaak(p, { status: 'bezig', 'einde-deel': '08', toelichting: 'Loopt uit' });
    await p.wachtTot("!document.getElementById('knop-opslaan').disabled");
    assert.equal(await melding(p), 'Taak gewijzigd. Nog niet opgeslagen.');
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"1\"] .tl-meta').textContent"), 'BezigQ1 – aug 2027Bram');
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"1\"] .tl-balk').className"), 'tl-balk status-bezig');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'website.md'), WEBSITE.replace('| Bouw | 2027-Q1 | 2027-Q2 | gepland | Bram | |', '| Bouw | 2027-Q1 | 2027-08 | bezig | Bram | Loopt uit |'));
  });
});

test('het taakvenster controleert de invoer en laat het venster open', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: '  ', 'begin-jaar': '', 'einde-jaar': '27' });
    assert.equal(await open(p, 'taakvenster'), true);
    assert.equal(await tekst(p, '#taak-fout'), 'Geef de taak een naam. Vul bij het begin een jaar in tussen 1900 en 2200. Vul bij het einde een jaar in tussen 1900 en 2200.');
    assert.deepEqual(await p.evalJs("['naam', 'begin-jaar', 'einde-jaar'].map(function (k) { return document.getElementById('taak-' + k).getAttribute('aria-invalid'); })"), ['true', 'true', 'true']);
    await vulTaak(p, { naam: 'Taak', 'begin-deel': 'Q3', 'begin-jaar': '2027', 'einde-deel': '06', 'einde-jaar': '2027' });
    assert.equal(await open(p, 'taakvenster'), true);
    assert.equal(await tekst(p, '#taak-fout'), 'Het einde ligt voor het begin.');
    assert.deepEqual(await p.evalJs("['naam', 'begin-jaar', 'einde-jaar'].map(function (k) { return document.getElementById('taak-' + k).getAttribute('aria-invalid'); })"), ['false', 'false', 'true']);
    // Annuleren sluit het venster zonder iets te wijzigen; opnieuw openen toont geen oude fout
    await klik(p, '#taakvenster [data-act="venster-sluit"]');
    assert.equal(await open(p, 'taakvenster'), false);
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    await klik(p, '#knop-taak-nieuw');
    assert.equal(await tekst(p, '#taak-fout'), '');
    // Enter in het naamveld dient het formulier in
    await p.evalJs("document.getElementById('taak-naam').value = 'Met Enter'; document.getElementById('taak-naam').focus(); 0");
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 4");
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang', 'Met Enter']);
    assert.deepEqual(await p.evalJs('window.__geschreven'), ['website.md.concept']);
  });
});

test('een taak verwijderen: eerst een vraag, met Annuleren voorop, in focus en onder Escape', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '.tl-taak[data-nr="0"]');
    await klik(p, '#taak-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Taak verwijderen?');
    assert.match(await tekst(p, '#vraag-uitleg'), /^‘Ontwerp’ verdwijnt van de tijdlijn/);
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + ':' + b.className; })"), ['Annuleren:knop', 'Verwijderen:knop gevaar']);
    assert.equal(await p.evalJs('document.activeElement.id'), 'vraag-annuleer');
    assert.equal(await p.evalJs("getComputedStyle(document.getElementById('vraag-weg')).backgroundColor"), 'rgb(179, 38, 30)', 'de knop die iets weggooit is rood');
    // Escape is annuleren: de vraag gaat dicht, het taakvenster blijft open, er verandert niets
    await escape(p);
    await p.wachtTot("!document.getElementById('vraag').open");
    assert.equal(await open(p, 'taakvenster'), true);
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    // Annuleren met de knop
    await klik(p, '#taak-verwijder');
    await antwoord(p, 'annuleer');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    assert.deepEqual(await p.evalJs('window.__geschreven'), []);
    // nu echt verwijderen
    await klik(p, '#taak-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 2");
    assert.equal(await open(p, 'taakvenster'), false);
    assert.deepEqual(await namen(p), ['Bouw', 'Livegang']);
    assert.equal(await melding(p), 'Taak verwijderd. Nog niet opgeslagen.');
    assert.equal(await tekst(p, '#project-info'), '2 taken · 2027 · niet opgeslagen', 'de tijdlijn krimpt mee naar één jaar');
    assert.equal(await bestand(p, 'website.md'), WEBSITE, 'het bestand verandert pas bij opslaan');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'website.md'), WEBSITE.replace('| Ontwerp | 2026-10 | 2027-01 | bezig | Anna | Eerste schetsen |\n', ''));
  });
});

test('wijzigingen weggooien: terug naar het bestand, na een vraag', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Tijdelijk' });
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    await klik(p, '#knop-weggooien');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Wijzigingen weggooien?');
    assert.equal(await p.evalJs('document.activeElement.id'), 'vraag-annuleer');
    await antwoord(p, 'annuleer');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang', 'Tijdelijk']);
    await klik(p, '#knop-weggooien');
    await antwoord(p, 'weg');
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    assert.equal(await melding(p), 'De wijzigingen zijn weggegooid.');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled && document.getElementById('knop-weggooien').disabled"), true);
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    assert.deepEqual(await p.evalJs('window.__geschreven'), ['website.md.concept'], 'het bestand zelf is nooit geschreven');
  });
});

test('niet-opgeslagen werk: bij het openen vraagt de pagina of het terug moet', { skip: overslaan }, async function () {
  const concept = WEBSITE.replace('| Livegang | 2027-07 | 2027-07 | klaar | | |', '| Livegang | 2027-09 | 2027-09 | gepland | Dana | Uitgesteld |');
  // terugzetten (de veilige keuze: in focus en onder Escape)
  await metMap({ 'website.md': WEBSITE, 'website.md.concept': concept }, async function (p) {
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Niet-opgeslagen werk gevonden');
    assert.match(await tekst(p, '#vraag-uitleg'), /^Van ‘Website vernieuwen’ staat er werk klaar/);
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + ':' + b.className; })"), ['Terugzetten:knop primair', 'Weggooien:knop gevaar']);
    assert.equal(await p.evalJs('document.activeElement.id'), 'vraag-terug');
    // achter de vraag staat nog de versie uit het bestand
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"2\"] .tl-meta').textContent"), 'Klaarjul 2027');
    await escape(p);
    await p.wachtTot("!document.getElementById('vraag').open");
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"2\"] .tl-meta').textContent"), 'Geplandsep 2027Dana');
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2026 – 2027 · niet opgeslagen');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), false);
    assert.equal(await bestand(p, 'website.md'), WEBSITE, 'terugzetten schrijft nog niets in het bestand');
    assert.equal(await bestand(p, 'website.md.concept'), concept, 'de reservekopie blijft tot er is opgeslagen');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    assert.equal(await bestand(p, 'website.md'), concept);
  });
  // weggooien
  await metMap({ 'website.md': WEBSITE, 'website.md.concept': concept }, async function (p) {
    await antwoord(p, 'weg');
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"2\"] .tl-meta').textContent"), 'Klaarjul 2027');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    assert.equal(await melding(p), 'Het niet-opgeslagen werk is weggegooid.');
  });
  // een reservekopie die gelijk is aan het bestand wordt zonder vraag opgeruimd; die van een ander project blijft liggen
  await metMap({ 'website.md': WEBSITE, 'website.md.concept': WEBSITE, 'kantoor.md': KANTOOR, 'kantoor.md.concept': KANTOOR + '| Extra | 2027-01 | 2027-02 |\n', 'weg.md.concept': 'los' }, async function (p) {
    // kantoor is het eerste project: daar komt de vraag
    await p.wachtTot("document.getElementById('vraag').open");
    assert.match(await tekst(p, '#vraag-uitleg'), /^Van ‘Kantoor verhuizen’/);
    await antwoord(p, 'terug');
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen● *', 'Website vernieuwen']);
    assert.deepEqual(await p.evalJs("Object.keys(window.__map.bestanden).sort()"), ['kantoor.md', 'kantoor.md.concept', 'website.md', 'weg.md.concept']);
    // van project wisselen: geen vraag bij website, en het niet-opgeslagen werk van kantoor blijft in de pagina
    await klik(p, '#projecten [data-naam="website.md"]');
    assert.equal(await open(p, 'vraag'), false);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true, 'Opslaan gaat over het project dat open staat');
    await klik(p, '#projecten [data-naam="kantoor.md"]');
    assert.deepEqual(await namen(p), ['Zoeken', 'Extra']);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), false);
  });
});

test('buiten de pagina gewijzigd: de pagina vraagt welke versie blijft en overschrijft nooit stil', { skip: overslaan }, async function () {
  const buiten = WEBSITE.replace('Vrije tekst van de gebruiker.', 'Door een collega aangepast.');
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Van mij' });
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    const mijn = await bestand(p, 'website.md.concept');
    await p.evalJs('window.__map.zetVanBuiten("website.md", ' + q(buiten) + '); 0');
    // annuleren: het bestand en de wijzigingen blijven zoals ze zijn
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Het bestand is buiten de pagina gewijzigd');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + ':' + b.className; })"), ['Annuleren:knop', 'Versie uit het bestand laden:knop gevaar', 'Mijn versie opslaan:knop gevaar']);
    assert.equal(await p.evalJs('document.activeElement.id'), 'vraag-annuleer');
    await escape(p);
    await p.wachtTot("!document.getElementById('vraag').open");
    assert.equal(await bestand(p, 'website.md'), buiten);
    assert.equal(await bestand(p, 'website.md.concept'), mijn);
    assert.equal(await melding(p), 'Niet opgeslagen. Je wijzigingen staan nog in de pagina.');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang', 'Van mij']);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), false);
    // mijn versie opslaan
    await klik(p, '#knop-opslaan');
    await antwoord(p, 'mijn');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled && !('website.md.concept' in window.__map.bestanden)");
    assert.equal(await bestand(p, 'website.md'), mijn);
    assert.equal(await melding(p), 'Opgeslagen in website.md.');
  });
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Van mij' });
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    await p.evalJs('window.__map.zetVanBuiten("website.md", ' + q(buiten + '| niet in de tabel |\n') + '); 0');
    // de versie uit het bestand laden: mijn wijziging verdwijnt, het bestand blijft zoals het van buiten kwam
    await klik(p, '#knop-opslaan');
    await antwoord(p, 'hun');
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    assert.equal(await bestand(p, 'website.md'), buiten + '| niet in de tabel |\n');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    assert.equal(await melding(p), 'De versie uit het bestand is geladen.');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    assert.deepEqual(await p.evalJs('window.__geschreven'), ['website.md.concept'], 'het bestand zelf is niet geschreven');
    // het bestand is buiten de pagina verwijderd: opnieuw aanmaken of annuleren
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Na het verwijderen' });
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    await p.evalJs('window.__map.removeEntry("website.md").then(function () { return 0; })');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Het bestand bestaat niet meer');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + ':' + b.className; })"), ['Annuleren:knop', 'Opnieuw aanmaken:knop primair']);
    await antwoord(p, 'annuleer');
    assert.equal(await bestand(p, 'website.md'), null);
    await klik(p, '#knop-opslaan');
    await antwoord(p, 'mijn');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.match(await bestand(p, 'website.md'), /\| Na het verwijderen \| 2026-11 \| 2026-11 \| gepland \| \| \|\n/);
  });
});

test('de rem op leegmaken: wordt het bestand bijna leeg, dan vraagt de pagina het eerst', { skip: overslaan }, async function () {
  const groot = '# Groot\n\n' + KOP + '| Alles | 2027-01 | 2027-02 | gepland | | ' + 'lange toelichting '.repeat(90).trim() + ' |\n';
  await metMap({ 'groot.md': groot }, async function (p) {
    await klik(p, '.tl-taak[data-nr="0"]');
    await klik(p, '#taak-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("'groot.md.concept' in window.__map.bestanden");
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Het bestand wordt bijna leeg');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + ':' + b.className; })"), ['Annuleren:knop', 'Toch opslaan:knop gevaar']);
    assert.equal(await p.evalJs('document.activeElement.id'), 'vraag-annuleer');
    await antwoord(p, 'annuleer');
    assert.equal(await bestand(p, 'groot.md'), groot);
    assert.equal(await melding(p), 'Niet opgeslagen. Je wijzigingen staan nog in de pagina.');
    await klik(p, '#knop-opslaan');
    await antwoord(p, 'ja');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'groot.md'), '# Groot\n\n' + KOP);
  });
});

test('lukt het schrijven niet, dan staat het bestand er nog en blijft het werk in de pagina', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Blijft' });
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    await p.evalJs('window.__schrijfFout = { "website.md": true }; 0');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').className === 'melding fout'");
    assert.equal(await melding(p), 'Opslaan is niet gelukt. Je wijzigingen staan nog in de pagina.');
    assert.equal(await p.evalJs("getComputedStyle(document.getElementById('melding')).color"), 'rgb(179, 38, 30)');
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang', 'Blijft']);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), false);
    assert.match(await bestand(p, 'website.md.concept'), /\| Blijft \|/, 'de reservekopie staat er nog');
    // daarna lukt het wel
    await p.evalJs('window.__schrijfFout = {}; 0');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled && !('website.md.concept' in window.__map.bestanden)");
    assert.equal(await p.evalJs("document.getElementById('melding').className"), 'melding');
    // lukt de reservekopie niet, dan zegt de pagina dat
    await p.evalJs('window.__schrijfFout = { "website.md.concept": true }; 0');
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Zonder reservekopie' });
    await p.wachtTot("document.getElementById('melding').className === 'melding fout'");
    assert.equal(await melding(p), 'Let op: de reservekopie van je niet-opgeslagen werk is niet bijgewerkt.');
    assert.equal(await bestand(p, 'website.md.concept'), null);
  });
});

test('een nieuw project: het bestand staat meteen in de map', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'nieuw-plan.md.concept': 'bezet' }, async function (p) {
    await klik(p, '#knop-project-nieuw');
    assert.equal(await open(p, 'projectvenster'), true);
    assert.equal(await p.evalJs('document.activeElement.id'), 'project-naam');
    await p.evalJs("document.querySelector('#projectvenster form').requestSubmit(); 0");
    assert.equal(await tekst(p, '#project-fout'), 'Geef het project een naam.');
    assert.equal(await open(p, 'projectvenster'), true);
    await p.evalJs("document.getElementById('project-naam').value = '  Nieuw   plan '; document.querySelector('#projectvenster form').requestSubmit(); 0");
    await p.wachtTot("!document.getElementById('projectvenster').open");
    // nieuw-plan.md.concept bestond al: de naam krijgt een volgnummer
    assert.equal(await bestand(p, 'nieuw-plan-2.md'), '# Nieuw plan\n\n' + KOP);
    assert.deepEqual(await projecten(p), ['Nieuw plan *', 'Website vernieuwen']);
    assert.equal(await tekst(p, '#project-titel'), 'Nieuw plan');
    assert.equal(await tekst(p, '#project-info'), '0 taken · 2026');
    assert.match(await tekst(p, '.tl-leeg'), /^Nog geen taken\. Klik op Taak toevoegen/);
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-kolom').length"), 12);
    assert.equal(await melding(p), 'Project aangemaakt in nieuw-plan-2.md.');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    // er meteen een taak in zetten en opslaan
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Eerste taak', 'einde-deel': 'Q1', 'einde-jaar': '2027' });
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 1");
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'nieuw-plan-2.md'), '# Nieuw plan\n\n' + KOP + '| Eerste taak | 2026-11 | 2027-Q1 | gepland | | |\n');
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
  });
  // een lege map: de uitleg, en het eerste project
  await metMap({}, async function (p) {
    assert.equal(await zichtbaar(p, '#geen-project'), true);
    assert.equal(await zichtbaar(p, '#project'), false);
    assert.equal(await tekst(p, '#projecten'), 'Nog geen projecten.');
    assert.equal(await melding(p), '0 projecten geopend.');
    await klik(p, '#knop-project-nieuw');
    await p.evalJs("document.getElementById('project-naam').value = 'Eerste'; document.querySelector('#projectvenster form').requestSubmit(); 0");
    await p.wachtTot("!document.getElementById('projectvenster').open");
    assert.equal(await zichtbaar(p, '#geen-project'), false);
    assert.equal(await tekst(p, '#project-titel'), 'Eerste');
    assert.deepEqual(await p.evalJs("Object.keys(window.__map.bestanden)"), ['eerste.md']);
  });
});

test('een bestand dat niet te lezen is, wordt niet geopend en nooit overschreven', { skip: overslaan }, async function () {
  const ansi = { bytes: [0x23, 0x20, 0x43, 0x61, 0x66, 0xE9, 0x0A] };
  await metMap({ 'ansi.md': ansi, 'bezet.md': 'BEZET', 'stuk.md': 'ONLEESBAAR', 'website.md': WEBSITE, 'ansi.md.concept': 'oud concept' }, async function (p) {
    assert.deepEqual(await projecten(p), ['ansi.md (niet te lezen)', 'bezet.md (niet te lezen)', 'stuk.md (niet te lezen)', 'Website vernieuwen *']);
    assert.equal(await melding(p), '4 projecten geopend.');
    assert.equal(await p.evalJs("document.querySelectorAll('#projecten button').length"), 1, 'alleen het leesbare project is te openen');
    assert.match(await p.evalJs("document.querySelector('#projecten .onleesbaar').title"), /niet te lezen of niet als UTF-8 opgeslagen/);
    // werken in het leesbare project raakt de andere niet
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Extra' });
    await p.wachtTot("!document.getElementById('knop-opslaan').disabled");
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.deepEqual(await bestand(p, 'ansi.md'), ansi);
    assert.equal(await bestand(p, 'bezet.md'), 'BEZET');
    assert.equal(await bestand(p, 'stuk.md'), 'ONLEESBAAR');
    assert.equal(await bestand(p, 'ansi.md.concept'), 'oud concept', 'een reservekopie van een onleesbaar bestand blijft liggen');
    assert.deepEqual(await p.evalJs('window.__geschreven'), ['website.md.concept', 'website.md']);
  });
  // een map die niet te doorlopen is
  const p = await openPagina(1280, 800);
  try {
    await openMetNepMap(p, { 'website.md': WEBSITE }, {}, { mapOnleesbaar: ['testmap'] });
    await p.wachtTot("document.getElementById('melding').className === 'melding fout'");
    assert.equal(await melding(p), 'De map is niet te lezen. Kies de map opnieuw.');
    assert.equal(await p.evalJs('document.body.dataset.map'), 'geen');
    assert.equal(await zichtbaar(p, '#start'), true);
    assert.deepEqual(p.fouten, []);
  } finally { await p.sluit(); }
});

test('tekst van de gebruiker blijft tekst: geen HTML uit een bestand of uit een veld', { skip: overslaan }, async function () {
  const vuil = '<img src=x onerror="window.__gekraakt=1"><b>vet</b>';
  await metMap({ 'vuil.md': '# ' + vuil + '\n\n' + KOP + '| ' + vuil + ' | 2027-01 | 2027-03 | bezig | ' + vuil + ' | ' + vuil + ' |\n| Fout | ' + vuil + ' | 2027-02 | | | |\n' }, async function (p) {
    assert.equal(await tekst(p, '#project-titel'), vuil);
    assert.deepEqual(await projecten(p), [vuil + ' *']);
    assert.deepEqual(await namen(p), [vuil, 'Fout']);
    assert.equal(await tekst(p, '.tl-eigenaar'), vuil);
    assert.equal(await tekst(p, '.tl-toelichting'), vuil);
    assert.match(await tekst(p, '.tl-fout'), /het begin ‘<img src=x onerror="window\.__gekraakt=1"…’ is geen maand of kwartaal/);
    await klik(p, '.tl-taak[data-nr="0"]');
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value"), vuil);
    await vulTaak(p, { toelichting: vuil + ' <script>window.__gekraakt=2</' + 'script>' });
    await p.wachtTot("!document.getElementById('knop-opslaan').disabled");
    await klik(p, '.tl-taak[data-nr="0"]');
    await klik(p, '#taak-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-uitleg'), '‘' + vuil + '’ verdwijnt van de tijdlijn. Het bestand verandert pas als je opslaat.');
    await antwoord(p, 'annuleer');
    assert.equal(await p.evalJs("document.querySelectorAll('main img, main b, main script, #zijbalk img, #zijbalk b, dialog img, dialog b').length"), 0, 'er is geen element uit de tekst ontstaan');
    assert.equal(await p.evalJs('window.__gekraakt === undefined'), true);
  });
});

test('telefoonbreedte: de tijdlijn schuift binnen haar vak, de namen blijven staan, de vensters passen', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    await klik(p, '#projecten [data-naam="website.md"]');
    let m = await p.evalJs(METING);
    assert.ok(m.paginaBreder <= 0, 'de pagina zelf schuift niet opzij');
    assert.ok(m.schuift > 300, 'de tijdlijn schuift binnen haar vak (' + m.schuift + ' px)');
    assert.ok(m.rol[0] >= 0 && m.rol[1] <= 400, 'het vak van de tijdlijn past: ' + m.rol);
    bijna(m.namen[0][1] - m.namen[0][0], 170, 0.6, 'de kolom met namen is smaller');
    assert.ok(m.kolommen[0][1] - m.kolommen[0][0] >= 29.5, 'een maand blijft minstens 30 px breed');
    // de zijbalk staat boven de tijdlijn
    const zijbalk = await p.evalJs("(function () { const z = document.getElementById('zijbalk').getBoundingClientRect(), h = document.querySelector('main').getBoundingClientRect(); return [z.left, z.right, z.bottom, h.top]; })()");
    assert.deepEqual([zijbalk[0], zijbalk[1]], [0, 400]);
    assert.ok(zijbalk[2] <= zijbalk[3] + 0.5, 'de zijbalk staat boven de inhoud');
    // schuiven: de balken schuiven mee, de namen blijven links staan
    const voor = m;
    await p.evalJs("document.querySelector('.tl-rol').scrollLeft = 240; 0");
    m = await p.evalJs(METING);
    bijna(m.balken[0][0], voor.balken[0][0] - 240, 0.6, 'de balk schuift mee');
    bijna(m.namen[0][0], voor.namen[0][0], 0.6, 'de naam blijft staan');
    assert.equal(await p.evalJs("(function () { const n = document.querySelector('.tl-naam').getBoundingClientRect(); const e = document.elementFromPoint(n.left + 20, n.top + 12); return !!e && !!e.closest('.tl-naam'); })()"), true, 'de naam ligt boven de balken');
    // de vensters passen op het scherm
    await klik(p, '.tl-taak[data-nr="0"]');
    for (const id of ['taakvenster']) {
      const v = await p.evalJs("(function () { const r = document.getElementById('" + id + "').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()");
      assert.ok(v[0] >= 0 && v[1] >= 0 && v[2] <= 400 && v[3] <= 800, id + ' past: ' + v);
    }
    await klik(p, '#taak-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    const v = await p.evalJs("(function () { const r = document.getElementById('vraag').getBoundingClientRect(), k = Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { const x = b.getBoundingClientRect(); return x.left >= r.left && x.right <= r.right; }); return [r.left, r.right, k.every(Boolean)]; })()");
    assert.ok(v[0] >= 0 && v[1] <= 400 && v[2], 'de vraag en haar knoppen passen: ' + v);
    await antwoord(p, 'annuleer');
    assert.ok(await p.evalJs('document.documentElement.scrollWidth <= window.innerWidth'));
  }, 400, 800);
});

test('donker: de tijdlijn gebruikt de donkere kleuren', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-balk')).map(function (e) { return getComputedStyle(e).backgroundColor; })"), ['rgb(47, 111, 214)', 'rgb(38, 52, 68)', 'rgb(35, 112, 79)']);
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.tl-naam')).backgroundColor"), 'rgb(24, 33, 43)');
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.tl-spoor'), '::before').backgroundColor"), 'rgb(255, 146, 43)');
    await klik(p, '.tl-taak[data-nr="0"]');
    assert.equal(await p.evalJs("getComputedStyle(document.getElementById('taakvenster')).backgroundColor"), 'rgb(24, 33, 43)');
    assert.equal(await p.evalJs("getComputedStyle(document.getElementById('taak-naam')).color"), 'rgb(230, 235, 241)');
  }, 1280, 800, { donker: true });
});

test('afdrukken: alleen de naam van het project, de tijdlijn en de legenda', { skip: overslaan }, async function () {
  await metMap({ 'kantoor.md': KANTOOR }, async function (p) {
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    for (const sel of ['.balk', '#zijbalk', '.projectacties']) assert.equal(await zichtbaar(p, sel), false, sel + ' komt niet op papier');
    for (const sel of ['#project-titel', '#project-info', '#tijdlijn .tl-balk', '.legenda']) assert.equal(await zichtbaar(p, sel), true, sel + ' komt op papier');
    const m = await p.evalJs(METING);
    assert.equal(m.schuift, 0, 'de tijdlijn past zonder schuiven op de breedte van het papier');
    assert.ok(m.paginaBreder <= 0);
  }, 700, 900);
});

test('sluiten met niet-opgeslagen werk: de browser waarschuwt', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    const sluit = "(function () { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()";
    assert.equal(await p.evalJs(sluit), false, 'zonder wijzigingen geen waarschuwing');
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Nog niet opgeslagen' });
    await p.wachtTot("!document.getElementById('knop-opslaan').disabled");
    assert.equal(await p.evalJs(sluit), true);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await p.evalJs(sluit), false);
  });
});

test('de gegevenslaag geeft in de browser precies dezelfde uitkomst als in Node', { skip: overslaan }, async function () {
  await metMap({}, async function (p) {
    const inBrowser = await p.evalJs('(' + nepReeks.toString() + ')(window.__maakNepMap, window.TIMELINE, window)', 60000);
    const vast = gouden.lees('gegevensreeks.json');
    assert.ok(vast && vast.stappen.length > 40);
    assert.deepEqual(gouden.verschillen(vast, inBrowser), []);
    assert.deepEqual(inBrowser, vast);
  });
});

/* ---- mijlpalen (v4) ---- */
const MIJLPALEN = '# Verhuizing\n\n' + KOP + '| Bouw | 2027-01 | 2027-06 | bezig | Bram | |\n| Besluit | 2027-03 | | klaar | Anna | Directie akkoord |\n| Oplevering | 2027-Q3 |  | gepland | | |\n';
// van elke ruit het midden en de maten (de ruit is een gedraaid vierkant: gemeten wordt het vak eromheen), en de kolommen
const RUITEN = `(function () {
  const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
  return {
    ruiten: Array.from(document.querySelectorAll('.tl-ruit')).map(function (e) {
      const b = e.getBoundingClientRect(), s = e.closest('.tl-spoor').getBoundingClientRect(), c = getComputedStyle(e);
      return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, breed: b.width, hoog: b.height, rijMidden: (s.top + s.bottom) / 2, rijBoven: s.top, rijOnder: s.bottom, vlak: c.backgroundColor, rand: c.borderTopColor, nr: e.dataset.nr, titel: e.title, druk: c.printColorAdjust };
    }),
    kolommen: Array.from(document.querySelectorAll('.tl-kolom')).map(r),
    balken: document.querySelectorAll('.tl-balk').length
  };
})()`;
const midden = function (k) { return (k[0] + k[1]) / 2; };

test('een mijlpaal is een ruit midden in haar maand of kwartaal, in de kleur van de status', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': MIJLPALEN }, async function (p) {
    assert.equal(await tekst(p, '#project-info'), '1 taak · 2 mijlpalen · 2027');
    let m = await p.evalJs(RUITEN);
    assert.equal(m.kolommen.length, 12);
    assert.equal(m.balken, 1, 'alleen de taak heeft een balk');
    assert.deepEqual(m.ruiten.map(function (r) { return r.nr; }), ['1', '2']);
    bijna(m.ruiten[0].x, midden(m.kolommen[2]), 1, 'Besluit staat midden in maart');
    bijna(m.ruiten[1].x, midden(m.kolommen[7]), 1, 'Oplevering staat midden in het derde kwartaal (augustus)');
    m.ruiten.forEach(function (r, i) {
      bijna(r.y, r.rijMidden, 1, 'ruit ' + i + ' staat midden in haar rij');
      // een vierkant van 0,7 × de balkhoogte (24 px), een kwartslag gedraaid: ongeveer zo hoog als een balk
      bijna(r.breed, 24 * 0.7 * Math.SQRT2, 1.5, 'ruit ' + i + ' breed');
      bijna(r.hoog, r.breed, 0.5, 'ruit ' + i + ' is even hoog als breed');
      assert.ok(r.y - r.hoog / 2 > r.rijBoven && r.y + r.hoog / 2 < r.rijOnder, 'ruit ' + i + ' past in haar rij');
    });
    assert.deepEqual(m.ruiten.map(function (r) { return [r.vlak, r.rand]; }), [['rgb(43, 122, 87)', 'rgb(43, 122, 87)'], ['rgb(230, 235, 242)', 'rgb(140, 159, 184)']], 'klaar is groen, gepland licht met een rand');
    assert.deepEqual(m.ruiten.map(function (r) { return r.titel; }), ['Besluit\nMijlpaal: mrt 2027\nKlaar · Anna\nDirectie akkoord', 'Oplevering\nMijlpaal: Q3 2027\nGepland']);
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-meta')).map(function (e) { return Array.from(e.children).map(function (x) { return x.textContent; }).join('|'); })"), ['Bezig|jan – jun 2027|Bram', 'Klaar|mrt 2027|Anna', 'Gepland|Q3 2027']);
    assert.match(await tekst(p, '.legenda'), /Klaar\s*Vervallen\s*Mijlpaal\s*Te laat\s*Vandaag/);
    assert.equal(await zichtbaar(p, '.legenda-ruit'), true);
    // in kwartalen staat ze op hetzelfde moment: maart is de derde maand van Q1
    await klik(p, '#weergave-kwartalen');
    m = await p.evalJs(RUITEN);
    assert.equal(m.kolommen.length, 4);
    bijna(m.ruiten[0].x, m.kolommen[0][0] + (m.kolommen[0][1] - m.kolommen[0][0]) * 2.5 / 3, 1, 'Besluit in kwartalen');
    bijna(m.ruiten[1].x, midden(m.kolommen[2]), 1, 'Oplevering midden in Q3');
    // Compact: een kleinere ruit, op dezelfde plek
    await p.evalJs('(function () { const s = document.getElementById("stijl"); s.value = "compact"; s.dispatchEvent(new Event("change", { bubbles: true })); return 0; })()');
    m = await p.evalJs(RUITEN);
    bijna(m.ruiten[0].breed, 16 * 0.7 * Math.SQRT2, 1.5, 'de ruit in Compact');
    bijna(m.ruiten[1].x, midden(m.kolommen[2]), 1, 'Oplevering in Compact');
    m.ruiten.forEach(function (r, i) {
      bijna(r.y, r.rijMidden, 1, 'ruit ' + i + ' in Compact midden in haar rij');
      assert.ok(r.y - r.hoog / 2 >= r.rijBoven && r.y + r.hoog / 2 <= r.rijOnder, 'ruit ' + i + ' past in haar rij in Compact');
    });
    // op papier houdt de ruit haar kleur, ook als de browser achtergronden weglaat
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    m = await p.evalJs(RUITEN);
    assert.deepEqual(m.ruiten.map(function (r) { return [r.druk, r.vlak]; }), [['exact', 'rgb(43, 122, 87)'], ['exact', 'rgb(230, 235, 242)']]);
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.legenda-ruit')).printColorAdjust"), 'exact');
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
  });
});

test('een mijlpaal maken in het taakvenster, openen via de ruit, en er weer een taak van maken', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': MIJLPALEN }, async function (p) {
    const einde = function () { return p.evalJs("[document.getElementById('taak-mijlpaal').checked, document.getElementById('taak-einde-deel').disabled, document.getElementById('taak-einde-jaar').disabled, document.getElementById('taak-einde-deel').value, document.getElementById('taak-einde-jaar').value]"); };
    await klik(p, '#knop-taak-nieuw');
    assert.deepEqual(await einde(), [false, false, false, '11', '2026'], 'een nieuwe taak is geen mijlpaal');
    await klik(p, '#taak-mijlpaal');
    assert.deepEqual((await einde()).slice(0, 3), [true, true, true], 'met het vinkje doen de velden van het einde niet mee');
    await vulTaak(p, { naam: 'Sleuteloverdracht', 'begin-deel': '10', 'begin-jaar': '2027' });
    await p.wachtTot("document.querySelectorAll('.tl-ruit').length === 3");
    assert.equal(await melding(p), 'Taak toegevoegd. Nog niet opgeslagen.');
    assert.equal(await tekst(p, '#project-info'), '1 taak · 3 mijlpalen · 2027 · niet opgeslagen');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'plan.md'), MIJLPALEN + '| Sleuteloverdracht | 2027-10 | | gepland | | |\n', 'in het bestand is het einde leeg');
    // de ruit opent het taakvenster; het einde staat klaar op het begin
    await klik(p, '.tl-ruit[data-nr="1"]');
    assert.equal(await tekst(p, '#taakvenster-titel'), 'Taak wijzigen');
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value"), 'Besluit');
    assert.deepEqual(await einde(), [true, true, true, '03', '2027']);
    // niets veranderen: de regel blijft zoals hij was
    await vulTaak(p, {});
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    // het vinkje uit en een einde erbij: het wordt een taak met een balk
    await klik(p, '.tl-taak[data-nr="1"]');
    await klik(p, '#taak-mijlpaal');
    assert.deepEqual(await einde(), [false, false, false, '03', '2027']);
    await vulTaak(p, { 'einde-deel': '05' });
    await p.wachtTot("document.querySelectorAll('.tl-balk').length === 2");
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"1\"] .tl-ruit')"), null);
    // en van een taak een mijlpaal
    await klik(p, '.tl-balk[data-nr="0"]');
    assert.deepEqual(await einde(), [false, false, false, '06', '2027']);
    await klik(p, '#taak-mijlpaal');
    await vulTaak(p, {});
    await p.wachtTot("!!document.querySelector('.tl-rij[data-nr=\"0\"] .tl-ruit')");
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'plan.md'), '# Verhuizing\n\n' + KOP + '| Bouw | 2027-01 | | bezig | Bram | |\n| Besluit | 2027-03 | 2027-05 | klaar | Anna | Directie akkoord |\n| Oplevering | 2027-Q3 |  | gepland | | |\n| Sleuteloverdracht | 2027-10 | | gepland | | |\n');
    // een fout in het begin van een mijlpaal houdt het venster open, zonder melding over het einde
    await klik(p, '#knop-taak-nieuw');
    await klik(p, '#taak-mijlpaal');
    await vulTaak(p, { naam: 'x', 'begin-jaar': '12' });
    assert.equal(await open(p, 'taakvenster'), true);
    assert.equal(await tekst(p, '#taak-fout'), 'Vul bij het begin een jaar in tussen 1900 en 2200.');
  });
});

/* ---- fasen (v5) ---- */
const KOP7 = '| Taak | Begin | Einde | Status | Eigenaar | Toelichting | Fase |\n| --- | --- | --- | --- | --- | --- | --- |\n';
const FASEN = '# Verbouwing\n\n' + KOP7 + '| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | Voorbereiding |\n| Bouwen | 2027-04 | 2027-09 | bezig | Bram | | Uitvoering |\n| Los | 2027-03 | 2027-03 | gepland | | | |\n| Contract | 2027-03 | | gepland | Anna | | Voorbereiding |\n';
// de rijen van de tijdlijn in de volgorde van het scherm, met de koppen van de fasen
const RIJEN = `(function () {
  const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
  return {
    rijen: Array.from(document.querySelectorAll('.tl-rij')).map(function (e) {
      const fase = e.classList.contains('tl-fase'), knop = e.querySelector(fase ? '.tl-fasenaam' : '.tl-taak'), balk = e.querySelector('.tl-fasebalk'), tel = e.querySelector('.tl-fasetel'), pen = e.querySelector('.tl-fasepen');
      return {
        fase: fase, naam: knop.textContent, open: fase ? knop.getAttribute('aria-expanded') : null, hoog: e.getBoundingClientRect().height, vak: r(e),
        naamVak: r(e.querySelector('.tl-naam')), knop: r(knop), tel: tel ? tel.textContent : null, telVak: tel ? r(tel) : null, pen: pen ? r(pen) : null, penZichtbaar: pen ? pen.getClientRects().length > 0 : null,
        balk: balk ? r(balk) : null, grond: getComputedStyle(e.querySelector('.tl-naam')).backgroundColor, spoorGrond: getComputedStyle(e.querySelector('.tl-spoor')).backgroundColor,
        druk: getComputedStyle(e.querySelector('.tl-naam')).printColorAdjust
      };
    }),
    kolommen: Array.from(document.querySelectorAll('.tl-kolom')).map(r),
    paginaBreder: document.documentElement.scrollWidth - window.innerWidth
  };
})()`;
const rijNamen = function (m) { return m.rijen.map(function (x) { return (x.fase ? '[' + x.naam + (x.open === 'false' ? ' dicht' : '') + '] ' + x.tel : x.naam); }); };
const kiesStijl = function (p, sleutel) { return p.evalJs('(function () { const s = document.getElementById("stijl"); s.value = ' + q(sleutel) + '; s.dispatchEvent(new Event("change", { bubbles: true })); return 0; })()'); };

test('fasen: een kop per fase met haar taken eronder en een balk over de hele fase', { skip: overslaan }, async function () {
  await metMap({ 'verbouwing.md': FASEN }, async function (p) {
    let m = await p.evalJs(RIJEN);
    assert.deepEqual(rijNamen(m), ['[Voorbereiding] 2 taken', 'Zoeken', 'Contract', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase] 1 taak', 'Los']);
    assert.equal(await tekst(p, '#project-info'), '3 taken · 1 mijlpaal · 2027');
    const koppen = m.rijen.filter(function (x) { return x.fase; }), taken = m.rijen.filter(function (x) { return !x.fase; });
    koppen.forEach(function (k) {
      bijna(k.hoog, 37, 1, 'de kop van ' + k.naam + ' is lager dan een taak (55 px)');
      assert.equal(k.grond, 'rgb(238, 242, 246)', 'de kop heeft een eigen achtergrond');
      assert.equal(k.spoorGrond, 'rgb(238, 242, 246)');
      assert.ok(k.knop[0] >= k.naamVak[0] && k.telVak[1] <= k.naamVak[1], 'naam en aantal passen in de kolom met namen');
      assert.ok(k.balk[2] > k.vak[2] && k.balk[3] < k.vak[3], 'de balk ligt in de kop');
      bijna(k.balk[3] - k.balk[2], 8, 0.5, 'de balk van een fase is dun');
    });
    taken.forEach(function (t) { assert.equal(t.grond, 'rgb(255, 255, 255)'); assert.ok(t.hoog >= 55, 'een taak is hoger dan de kop van een fase'); });
    // Voorbereiding: januari t/m maart (de mijlpaal in maart telt mee); Uitvoering: april t/m september; Zonder fase: maart
    [[0, 2], [3, 8], [2, 2]].forEach(function (span, i) {
      bijna(koppen[i].balk[0], m.kolommen[span[0]][0] + 2, 1, 'fasebalk ' + i + ' links');
      bijna(koppen[i].balk[1], m.kolommen[span[1]][1] - 2, 1, 'fasebalk ' + i + ' rechts');
    });
    assert.deepEqual(koppen.map(function (k) { return k.penZichtbaar; }), [true, true, null], 'Zonder fase is geen echte fase: geen potlood');
    assert.equal(await p.evalJs("document.querySelector('.tl-fasebalk').title"), 'Voorbereiding\njan – mrt 2027\n2 taken');
    assert.equal(m.paginaBreder <= 0, true);
    // Compact: een lagere kop, alles op één regel
    await kiesStijl(p, 'compact');
    m = await p.evalJs(RIJEN);
    m.rijen.filter(function (x) { return x.fase; }).forEach(function (k) { bijna(k.hoog, 27, 1, 'de kop van ' + k.naam + ' in Compact'); assert.ok(k.telVak[1] <= k.naamVak[1]); });
    // op papier: de kop houdt zijn achtergrond, het potlood is weg
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    m = await p.evalJs(RIJEN);
    assert.deepEqual(m.rijen.filter(function (x) { return x.fase; }).map(function (k) { return [k.druk, k.penZichtbaar]; }), [['exact', false], ['exact', false], ['exact', null]]);
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.tl-fasebalk')).printColorAdjust"), 'exact');
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
  });
});

test('fasen: in- en uitklappen verandert alleen de pagina, per project, en blijft bij een wijziging', { skip: overslaan }, async function () {
  await metMap({ 'verbouwing.md': FASEN, 'website.md': WEBSITE }, async function (p) {
    await klik(p, '.tl-fasenaam[data-fase="Voorbereiding"]');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Voorbereiding dicht] 2 taken', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase] 1 taak', 'Los']);
    assert.equal(await p.evalJs("document.querySelector('.tl-fasenaam').title"), 'Fase uitklappen');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-fasebalk').length"), 3, 'de balk van de ingeklapte fase blijft staan');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true, 'inklappen is geen wijziging');
    assert.deepEqual(await p.evalJs(ZONDER_INST), [], 'inklappen schrijft geen project');
    await klik(p, '.tl-fasenaam[data-fase=""]');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Voorbereiding dicht] 2 taken', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase dicht] 1 taak']);
    // een andere weergave, een wijziging en een ander project: de fasen blijven zoals ze stonden
    await klik(p, '#weergave-kwartalen');
    await klik(p, '.tl-taak[data-nr="1"]');
    await vulTaak(p, { status: 'klaar' });
    await p.wachtTot("!document.getElementById('knop-opslaan').disabled");
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Voorbereiding dicht] 2 taken', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase dicht] 1 taak']);
    await klik(p, '#projecten [data-naam="website.md"]');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-fase').length"), 0, 'een project zonder fasen heeft geen koppen');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    await klik(p, '#projecten [data-naam="verbouwing.md"]');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Voorbereiding dicht] 2 taken', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase dicht] 1 taak']);
    await klik(p, '.tl-fasenaam[data-fase="Voorbereiding"]');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Voorbereiding] 2 taken', 'Zoeken', 'Contract', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase dicht] 1 taak']);
    // met het toetsenbord: de naam van een fase is een knop
    await p.evalJs("document.querySelector('.tl-fasenaam[data-fase=\"Uitvoering\"]').focus(); 0");
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await p.wachtTot("document.querySelector('.tl-fasenaam[data-fase=\"Uitvoering\"]').getAttribute('aria-expanded') === 'false'");
  });
});

test('fasen: een taak in een fase zetten via het taakvenster; de kolom Fase komt er pas bij als ze nodig is', { skip: overslaan }, async function () {
  await metMap({ 'verbouwing.md': FASEN, 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#knop-taak-nieuw');
    assert.equal(await p.evalJs("document.getElementById('taak-fase').value + '|' + document.getElementById('taak-fase').getAttribute('list')"), '|fasen');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#fasen option')).map(function (o) { return o.value; })"), ['Voorbereiding', 'Uitvoering'], 'de fasen die er al zijn, als voorstel');
    await vulTaak(p, { naam: 'Schilderen', 'begin-deel': '10', 'begin-jaar': '2027', 'einde-deel': '11', 'einde-jaar': '2027', fase: '  Afwerking ' });
    await p.wachtTot("document.querySelectorAll('.tl-fase').length === 4");
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Voorbereiding] 2 taken', 'Zoeken', 'Contract', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase] 1 taak', 'Los', '[Afwerking] 1 taak', 'Schilderen']);
    // een bestaande taak naar een andere fase, en een taak uit haar fase
    await klik(p, '.tl-taak[data-nr="2"]');
    assert.equal(await p.evalJs("document.getElementById('taak-fase').value"), '');
    await vulTaak(p, { fase: 'Uitvoering' });
    await klik(p, '.tl-taak[data-nr="0"]');
    assert.equal(await p.evalJs("document.getElementById('taak-fase').value"), 'Voorbereiding');
    await vulTaak(p, { fase: '' });
    await p.wachtTot("document.querySelector('.tl-rij').textContent.indexOf('Zonder fase') === 0");
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Zonder fase] 1 taak', 'Zoeken', '[Uitvoering] 2 taken', 'Bouwen', 'Los', '[Voorbereiding] 1 taak', 'Contract', '[Afwerking] 1 taak', 'Schilderen']);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'verbouwing.md'), '# Verbouwing\n\n' + KOP7 + '| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | |\n| Bouwen | 2027-04 | 2027-09 | bezig | Bram | | Uitvoering |\n| Los | 2027-03 | 2027-03 | gepland | | | Uitvoering |\n| Contract | 2027-03 | | gepland | Anna | | Voorbereiding |\n| Schilderen | 2027-10 | 2027-11 | gepland | | | Afwerking |\n');
    // een project zonder de kolom Fase: zonder fase blijft de tabel zoals ze was, met een fase komt de kolom erbij
    await klik(p, '#projecten [data-naam="website.md"]');
    await klik(p, '.tl-taak[data-nr="2"]');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#fasen option')).map(function (o) { return o.value; })"), []);
    await vulTaak(p, { fase: 'Afronding' });
    await p.wachtTot("document.querySelectorAll('.tl-fase').length === 2");
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Zonder fase] 2 taken', 'Ontwerp', 'Bouw', '[Afronding] 1 taak', 'Livegang']);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'website.md'), WEBSITE.replace(KOP, KOP7).replace('| Livegang | 2027-07 | 2027-07 | klaar | | |', '| Livegang | 2027-07 | 2027-07 | klaar | | | Afronding |'), 'alleen de kop, de scheidingsregel en de regel van de taak veranderen');
  });
});

test('fasen: een fase hernoemen met het potlood, voor al haar taken tegelijk', { skip: overslaan }, async function () {
  await metMap({ 'verbouwing.md': FASEN }, async function (p) {
    await klik(p, '.tl-fasenaam[data-fase="Voorbereiding"]');
    await klik(p, '.tl-fasepen[data-fase="Voorbereiding"]');
    assert.equal(await open(p, 'fasevenster'), true);
    assert.equal(await tekst(p, '#fasevenster-titel'), 'Fase hernoemen');
    assert.equal(await p.evalJs("document.activeElement.id + '|' + document.getElementById('fase-naam').value"), 'fase-naam|Voorbereiding');
    // een lege naam houdt het venster open
    await p.evalJs("document.getElementById('fase-naam').value = '   '; document.querySelector('#fasevenster form').requestSubmit(); 0");
    assert.equal(await tekst(p, '#fase-fout'), 'Geef de fase een naam.');
    assert.equal(await open(p, 'fasevenster'), true);
    // Escape sluit zonder iets te wijzigen
    await escape(p);
    await p.wachtTot("!document.getElementById('fasevenster').open");
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    await klik(p, '.tl-fasepen[data-fase="Voorbereiding"]');
    assert.equal(await tekst(p, '#fase-fout'), '', 'de melding van de vorige keer is weg');
    await p.evalJs("document.getElementById('fase-naam').value = ' Fase 1: <b>start</b> '; document.querySelector('#fasevenster form').requestSubmit(); 0");
    await p.wachtTot("!document.getElementById('fasevenster').open && !document.getElementById('knop-opslaan').disabled");
    assert.equal(await melding(p), 'Fase hernoemd. Nog niet opgeslagen.');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Fase 1: <b>start</b> dicht] 2 taken', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase] 1 taak', 'Los'], 'de ingeklapte fase blijft ingeklapt onder haar nieuwe naam, en de naam blijft tekst');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl b').length"), 0);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'verbouwing.md'), FASEN.replace(/\| Voorbereiding \|/g, '| Fase 1: <b>start</b> |'));
    // dezelfde naam opnieuw: er verandert niets
    await klik(p, '.tl-fasepen[data-fase="Uitvoering"]');
    await p.evalJs("document.querySelector('#fasevenster form').requestSubmit(); 0");
    await p.wachtTot("!document.getElementById('fasevenster').open");
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
  });
});

test('fasen op telefoonbreedte: de kop past in de smalle kolom met namen', { skip: overslaan }, async function () {
  await metMap({ 'verbouwing.md': FASEN.replace(/Voorbereiding/g, 'Voorbereiding en vergunningen aanvragen') }, async function (p) {
    // een telefoon heeft geen aanwijzer: de pijlen voor de volgorde staan er pas na een tik op Volgorde
    await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    for (const stijl of ['standaard', 'compact']) {
      await kiesStijl(p, stijl);
      const m = await p.evalJs(RIJEN);
      assert.equal(m.paginaBreder <= 0, true, stijl + ': de pagina schuift niet opzij');
      m.rijen.filter(function (x) { return x.fase; }).forEach(function (k) {
        bijna(k.naamVak[1] - k.naamVak[0], stijl === 'compact' ? 150 : 170, 1, stijl + ': de kolom met namen');
        // op een smal scherm staat het aantal taken er niet bij: de ruimte is voor de naam
        assert.deepEqual(k.telVak, [0, 0, 0, 0], stijl + ': het aantal taken is verborgen');
        assert.ok(k.knop[0] >= k.naamVak[0] && k.knop[1] <= (k.pen || k.naamVak)[k.pen ? 0 : 1] + 0.5, stijl + ': de naam van ' + k.naam + ' loopt niet over het potlood');
        if (k.pen) assert.ok(k.pen[1] <= k.naamVak[1], stijl + ': het potlood past in de kolom');
        assert.ok(k.knop[1] - k.knop[0] >= 75, stijl + ': er blijft naam over om te lezen en op te klikken');
      });
    }
    await klik(p, '.tl-fasepen');
    assert.equal(await p.evalJs("(function () { const b = document.getElementById('fasevenster').getBoundingClientRect(); return b.left >= 0 && b.right <= window.innerWidth; })()"), true, 'het venster past op het scherm');
  }, 400, 800);
});

/* ---- de volgorde wijzigen (v6) ---- */
// per rij met pijlen: zijn ze te zien, waar staan ze, en welke kan
const PIJLEN = `(function () {
  const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
  return Array.from(document.querySelectorAll('.tl-schuif')).map(function (e) {
    const rij = e.closest('.tl-rij'), knoppen = Array.from(e.querySelectorAll('.tl-pijl')), naam = rij.querySelector('.tl-taak, .tl-fasenaam');
    return { naam: naam.textContent, fase: rij.classList.contains('tl-fase'), zicht: getComputedStyle(e).opacity, weer: getComputedStyle(e).display, vak: r(e), naamVak: r(rij.querySelector('.tl-naam')), tekst: r(naam),
      kan: knoppen.map(function (k) { return !k.disabled; }), titels: knoppen.map(function (k) { return k.title + '/' + k.getAttribute('aria-label'); }), maat: knoppen.map(function (k) { return k.getBoundingClientRect().width; }) };
  });
})()`;
const focus = function (p) { return p.evalJs("(function () { const a = document.activeElement; return a ? (a.dataset.act || a.id || a.tagName) + ':' + (a.dataset.nr !== undefined ? a.dataset.nr : a.dataset.fase) : ''; })()"); };
async function wijs(p, sel) {
  const m = await p.evalJs('(function () { const b = document.querySelector(' + q(sel) + ').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()');
  await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m[0], y: m[1] });
}
async function enter(p) {
  await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
}

test('de volgorde: de pijlen verschijnen bij de taak die je aanwijst; omhoog en omlaag wisselen de regels in het bestand', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    let m = await p.evalJs(PIJLEN);
    assert.deepEqual(m.map(function (x) { return [x.naam, x.zicht, x.kan]; }), [['Ontwerp', '0', [false, true]], ['Bouw', '0', [true, true]], ['Livegang', '0', [true, false]]], 'zonder aanwijzen zijn de pijlen niet te zien');
    assert.deepEqual(m[0].titels, ['Omhoog/Omhoog', 'Omlaag/Omlaag']);
    await wijs(p, '.tl-rij[data-nr="1"] .tl-naam');
    m = await p.evalJs(PIJLEN);
    assert.deepEqual(m.map(function (x) { return x.zicht; }), ['0', '1', '0'], 'alleen de pijlen van de aangewezen taak');
    m.forEach(function (x) {
      assert.ok(x.vak[0] >= x.naamVak[0] && x.vak[1] <= x.naamVak[1] && x.vak[2] >= x.naamVak[2] && x.vak[3] <= x.naamVak[3], 'de pijlen van ' + x.naam + ' staan in het vak met de naam');
      bijna(x.naamVak[1] - x.vak[1], 4, 1.5, 'rechts in het vak');
      x.maat.forEach(function (b) { bijna(b, 18, 1, 'een pijl is 18 px breed'); });
    });
    // omlaag: Ontwerp wisselt met Bouw; de focus blijft op dezelfde pijl van dezelfde taak
    await klik(p, '.tl-pijl[data-act="taak-omlaag"][data-nr="0"]');
    assert.deepEqual(await namen(p), ['Bouw', 'Ontwerp', 'Livegang']);
    assert.equal(await melding(p), 'Volgorde gewijzigd. Nog niet opgeslagen.');
    assert.equal(await focus(p), 'taak-omlaag:1');
    // met het toetsenbord verder: nog een plaats omlaag; lager kan niet, dus de focus gaat naar omhoog
    await enter(p);
    await p.wachtTot("document.querySelector('.tl-rij:last-child .tl-taak').textContent === 'Ontwerp'");
    assert.deepEqual(await namen(p), ['Bouw', 'Livegang', 'Ontwerp']);
    assert.equal(await focus(p), 'taak-omhoog:2');
    await enter(p);
    await p.wachtTot("document.querySelector('.tl-rij:last-child .tl-taak').textContent === 'Livegang'");
    assert.deepEqual(await namen(p), ['Bouw', 'Ontwerp', 'Livegang']);
    assert.equal(await focus(p), 'taak-omhoog:1');
    // wie er met het toetsenbord is, ziet de pijlen ook zonder aanwijzen
    await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
    assert.deepEqual((await p.evalJs(PIJLEN)).map(function (x) { return x.zicht; }), ['0', '1', '0']);
    // de balk van de taak verhuist mee, en de taak opent nog gewoon
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"0\"] .tl-balk').title.split('\\n')[0]"), 'Bouw');
    // het bestand: eerst nog niet gewijzigd, na Opslaan zijn alleen de twee regels van plaats gewisseld
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    const regels = WEBSITE.split('\n'), i = regels.findIndex(function (x) { return x.indexOf('| Ontwerp') === 0; });
    const verwacht = regels.slice();
    verwacht[i] = regels[i + 1];
    verwacht[i + 1] = regels[i];
    assert.equal(await bestand(p, 'website.md'), verwacht.join('\n'));
    // op papier staan de pijlen er niet
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    assert.deepEqual((await p.evalJs(PIJLEN)).map(function (x) { return x.weer; }), ['none', 'none', 'none']);
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
  });
});

test('de volgorde met fasen: een taak schuift binnen haar fase, en een fase schuift als geheel', { skip: overslaan }, async function () {
  await metMap({ 'verbouwing.md': FASEN }, async function (p) {
    let m = await p.evalJs(PIJLEN);
    assert.deepEqual(m.map(function (x) { return [x.naam, x.fase, x.kan]; }), [['Voorbereiding', true, [false, true]], ['Zoeken', false, [false, true]], ['Contract', false, [true, false]], ['Uitvoering', true, [true, true]], ['Zonder fase', true, [true, false]]], 'Bouwen en Los staan alleen in hun groep: geen pijlen');
    m.filter(function (x) { return x.fase; }).forEach(function (x) {
      assert.equal(x.zicht, '1', 'in de kop van een fase staan de pijlen er altijd');
      assert.ok(x.vak[1] <= x.naamVak[1] && x.tekst[1] <= x.vak[0], 'naast de naam van ' + x.naam);
    });
    await klik(p, '.tl-pijl[data-act="taak-omlaag"][data-nr="0"]');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Voorbereiding] 2 taken', 'Contract', 'Zoeken', '[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase] 1 taak', 'Los']);
    assert.equal(await focus(p), 'taak-omhoog:3', 'Zoeken is nu de laatste van haar fase: de focus staat op omhoog');
    // een ingeklapte fase verplaatsen: ze blijft ingeklapt, en de focus blijft op haar pijl
    await klik(p, '.tl-fasenaam[data-fase="Voorbereiding"]');
    await klik(p, '.tl-pijl[data-act="fase-omlaag"][data-fase="Voorbereiding"]');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Uitvoering] 1 taak', 'Bouwen', '[Voorbereiding dicht] 2 taken', '[Zonder fase] 1 taak', 'Los']);
    assert.equal(await focus(p), 'fase-omlaag:Voorbereiding');
    await enter(p);
    await p.wachtTot("document.querySelector('.tl-rij:last-child .tl-fasenaam') !== null");
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Uitvoering] 1 taak', 'Bouwen', '[Zonder fase] 1 taak', 'Los', '[Voorbereiding dicht] 2 taken']);
    assert.equal(await focus(p), 'fase-omhoog:Voorbereiding', 'lager kan niet');
    // de taken zonder fase zijn ook een groep die kan schuiven
    await klik(p, '.tl-pijl[data-act="fase-omhoog"][data-fase=""]');
    assert.deepEqual(rijNamen(await p.evalJs(RIJEN)), ['[Zonder fase] 1 taak', 'Los', '[Uitvoering] 1 taak', 'Bouwen', '[Voorbereiding dicht] 2 taken']);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    // in het bestand staan de regels nu per fase bij elkaar; elke regel is nog zoals hij was
    assert.equal(await bestand(p, 'verbouwing.md'), '# Verbouwing\n\n' + KOP7 + '| Los | 2027-03 | 2027-03 | gepland | | | |\n| Bouwen | 2027-04 | 2027-09 | bezig | Bram | | Uitvoering |\n| Contract | 2027-03 | | gepland | Anna | | Voorbereiding |\n| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | Voorbereiding |\n');
  });
});

test('de volgorde op een scherm zonder aanwijzer (telefoon): de knop Volgorde zet de pijlen aan en uit', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE.replace('| Bouw |', '| Bouw en inrichting van de nieuwe website |'), 'verbouwing.md': FASEN }, async function (p) {
    const knop = function () { return p.evalJs("(function () { const k = document.getElementById('knop-volgorde'); return [k.getClientRects().length > 0, k.getAttribute('aria-pressed'), document.body.dataset.schuif]; })()"); };
    assert.deepEqual(await knop(), [false, 'false', 'uit'], 'met een muis is de knop Volgorde er niet: de pijlen verschijnen bij aanwijzen');
    await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    assert.equal(await p.evalJs("matchMedia('(hover: none)').matches"), true);
    assert.deepEqual(await knop(), [true, 'false', 'uit']);
    await klik(p, '#projecten [data-naam="website.md"]');
    // zonder Volgorde: geen pijlen, en de namen hebben de hele kolom
    let m = await p.evalJs(PIJLEN);
    assert.deepEqual(m.map(function (x) { return x.weer; }), ['none', 'none', 'none']);
    const zonder = m.map(function (x) { return x.tekst[1] - x.tekst[0]; });
    await klik(p, '#knop-volgorde');
    assert.deepEqual(await knop(), [true, 'true', 'aan']);
    for (const stijl of ['standaard', 'compact']) {
      await kiesStijl(p, stijl);
      m = await p.evalJs(PIJLEN);
      assert.equal(m.length, 3);
      m.forEach(function (x) {
        assert.ok(x.weer !== 'none' && x.zicht === '1', stijl + ': de pijlen van ' + x.naam + ' zijn te zien');
        assert.ok(x.tekst[1] <= x.vak[0] + 0.5, stijl + ': de naam ' + x.naam + ' loopt niet onder de pijlen door');
        assert.ok(x.vak[1] <= x.naamVak[1] && x.vak[2] >= x.naamVak[2] && x.vak[3] <= x.naamVak[3], stijl + ': de pijlen passen in het vak');
      });
      assert.equal(await p.evalJs("document.documentElement.scrollWidth <= window.innerWidth"), true);
    }
    await kiesStijl(p, 'standaard');
    await klik(p, '.tl-pijl[data-act="taak-omhoog"][data-nr="2"]');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Livegang', 'Bouw en inrichting van de nieuwe website']);
    // de stand blijft bij een ander project; daar hebben ook de fasen hun pijlen
    await klik(p, '#projecten [data-naam="verbouwing.md"]');
    assert.deepEqual((await p.evalJs(PIJLEN)).map(function (x) { return x.naam + ':' + (x.weer !== 'none'); }), ['Voorbereiding:true', 'Zoeken:true', 'Contract:true', 'Uitvoering:true', 'Zonder fase:true']);
    // weer uit: de pijlen zijn weg en de namen hebben hun ruimte terug
    await klik(p, '#knop-volgorde');
    assert.deepEqual(await knop(), [true, 'false', 'uit']);
    assert.deepEqual((await p.evalJs(PIJLEN)).map(function (x) { return x.weer; }), ['none', 'none', 'none', 'none', 'none']);
    await klik(p, '#projecten [data-naam="website.md"]');
    assert.deepEqual((await p.evalJs(PIJLEN)).map(function (x) { return x.tekst[1] - x.tekst[0]; }).sort(), zonder.slice().sort(), 'de namen zijn weer zo breed als eerst');
  }, 400, 800);
});

/* ---- voorgangers (v7): de kolom Na, een lijn van voorganger naar opvolger, en een waarschuwing ---- */
const VOLGT = '# Website\n\n| Taak | Begin | Einde | Status | Na |\n| --- | --- | --- | --- | --- |\n| Ontwerp | 2027-01 | 2027-03 | klaar | |\n| Bouw | 2027-05 | 2027-06 | bezig | Ontwerp |\n| Testen | 2027-06 | 2027-07 | gepland | Bouw |\n| Live | 2027-07 | | gepland | Testen |\n| Nazorg | 2027-08 | 2027-09 | gepland | Bestaat niet |\n| Vooraf | 2027-02 | 2027-02 | gepland | Live |\n';
// per rij: de balk of de ruit, de stukken lijn (soort, vak, kleur) en het uitroepteken
const LIJNEN = `(function () {
  const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
  return Array.from(document.querySelectorAll('.tl-rij')).map(function (rij) {
    const spoor = rij.querySelector('.tl-spoor'), vorm = rij.querySelector('.tl-balk, .tl-ruit'), teken = rij.querySelector('.tl-let'), knop = rij.querySelector('.tl-taak, .tl-fasenaam');
    return {
      naam: knop.textContent, spoor: r(spoor), vorm: vorm ? r(vorm) : null, ruit: !!vorm && vorm.classList.contains('tl-ruit'),
      teken: teken ? { tekst: teken.textContent, titel: teken.title, label: teken.getAttribute('aria-label'), vak: r(teken), grond: getComputedStyle(teken).backgroundColor, druk: getComputedStyle(teken).printColorAdjust } : null,
      naamVak: r(rij.querySelector('.tl-naam')),
      lijnen: Array.from(rij.querySelectorAll('.tl-lijn')).map(function (l) {
        const s = getComputedStyle(l), soort = Array.from(l.classList).filter(function (k) { return k !== 'tl-lijn' && k !== 'fout'; })[0].slice(3);
        return { soort: soort, fout: l.classList.contains('fout'), vak: r(l), kleur: s.color, weer: s.display, raak: s.pointerEvents, punt: /^(in-|recht|terug)/.test(soort) ? parseFloat(getComputedStyle(l, '::after').borderTopWidth) + parseFloat(getComputedStyle(l, '::after').borderBottomWidth) : 0 };
      })
    };
  });
})()`;
const bij = function (a, b, ruimte, uitleg) { assert.ok(Math.abs(a - b) <= (ruimte === undefined ? 1 : ruimte), uitleg + ': ' + a + ' tegenover ' + b); };
const stuk = function (rij, soort, nr) { const x = rij.lijnen.filter(function (l) { return l.soort === soort; })[nr || 0]; assert.ok(x, rij.naam + ' heeft een stuk ' + soort); return x; };
// de lijnen van VOLGT nameten: elk stuk sluit aan op het volgende, van de voorganger tot de opvolger
function meetLijnen(m, waar) {
  const [ontwerp, bouw, testen, live, nazorg, vooraf] = m;
  assert.deepEqual(m.map(function (x) { return x.lijnen.map(function (l) { return l.soort + (l.fout ? '!' : ''); }); }),
    [['stomp', 'onder'], ['boven', 'recht', 'stomp!', 'onder!'], ['in-boven!', 'stomp', 'onder'], ['boven', 'terug', 'stomp!', 'onder!'], ['door!'], ['boven!', 'terug!']], waar);
  const hart = function (rij) { return (rij.spoor[2] + rij.spoor[3]) / 2; };
  // Ontwerp naar Bouw: een stukje uit het einde van de balk, omlaag, en met een knik naar het begin van Bouw
  let s = stuk(ontwerp, 'stomp'), o = stuk(ontwerp, 'onder'), b = stuk(bouw, 'boven'), k = stuk(bouw, 'recht');
  bij(s.vak[0], ontwerp.vorm[1], 1, waar + ': de lijn begint aan het einde van de balk van Ontwerp');
  bij(s.vak[1], o.vak[0], 1.5, waar + ': het stukje uit de balk raakt de lijn omlaag');
  bij((s.vak[2] + s.vak[3]) / 2, hart(ontwerp), 1, waar + ': op het midden van de rij');
  bij(o.vak[2], hart(ontwerp), 1, waar + ': omlaag vanaf het midden van de rij');
  bij(o.vak[3], b.vak[2], 0.6, waar + ': de lijn loopt zonder gat door naar de rij eronder');
  bij(o.vak[0], b.vak[0], 0.1, waar + ': recht onder elkaar');
  bij(b.vak[3], hart(bouw), 1, waar + ': tot het midden van de rij van Bouw');
  bij(k.vak[0], b.vak[0], 0.1, waar + ': de knik begint bij de lijn');
  bij(k.vak[1], bouw.vorm[0], 1, waar + ': en eindigt bij het begin van de balk van Bouw');
  bij((k.vak[2] + k.vak[3]) / 2, hart(bouw), 1, waar + ': de knik ligt op het midden van de rij');
  assert.ok(k.vak[1] - k.vak[0] > 20, waar + ': de knik is te zien');
  // Bouw naar Testen: Testen begint voordat Bouw klaar is, dus de lijn komt van boven in de balk, met de punt op de rand
  const i = stuk(testen, 'in-boven');
  assert.ok(i.vak[0] > testen.vorm[0] && i.vak[0] < testen.vorm[1], waar + ': de lijn komt binnen de balk van Testen aan');
  bij(i.vak[0], stuk(bouw, 'onder').vak[0], 0.1, waar + ': recht onder het einde van Bouw');
  bij(i.vak[2], testen.spoor[2], 0.6, waar + ': vanaf de bovenkant van de rij');
  bij(i.vak[3] + 5, testen.vorm[2], 1.5, waar + ': de punt van de pijl raakt de bovenkant van de balk');
  // Testen naar Live: de mijlpaal ligt links van het einde van Testen, de pijl loopt terug tot de punt van de ruit
  const t = stuk(live, 'terug');
  bij(t.vak[1], stuk(live, 'boven').vak[0], 1.5, waar + ': terug vanaf de lijn');
  assert.ok(t.vak[0] >= live.vorm[1] - 4 && t.vak[0] <= live.vorm[1] + 3, waar + ': tot de punt van de ruit: ' + t.vak[0] + ' bij ' + live.vorm[1]);
  // Live naar Vooraf: vanaf de ruit, door de rij van Nazorg heen, en terug naar het einde van Vooraf
  s = stuk(live, 'stomp'); o = stuk(live, 'onder');
  assert.ok(s.vak[0] >= (live.vorm[0] + live.vorm[1]) / 2 && s.vak[0] <= live.vorm[1], waar + ': het stukje begint in de ruit');
  const d = stuk(nazorg, 'door');
  bij(d.vak[0], o.vak[0], 0.1, waar + ': door de rij ertussen, recht eronder');
  bij(d.vak[2], o.vak[3], 0.6, waar + ': sluit aan op de rij erboven');
  bij(d.vak[3], stuk(vooraf, 'boven').vak[2], 0.6, waar + ': en op de rij eronder');
  bij(stuk(vooraf, 'terug').vak[0], vooraf.vorm[1], 1, waar + ': de pijl eindigt aan het einde van de balk van Vooraf');
  bij(stuk(vooraf, 'terug').vak[1], d.vak[0], 1.5, waar + ': en begint bij de lijn');
  m.forEach(function (rij) { rij.lijnen.forEach(function (l) {
    assert.equal(l.weer, 'block', waar + ': elk stuk is te zien');
    assert.equal(l.raak, 'none', waar + ': een lijn vangt geen klik weg');
    assert.equal(l.punt > 0, /^(in-|recht|terug)/.test(l.soort), waar + ': een punt waar de lijn aankomt');
    assert.ok(l.vak[0] >= rij.spoor[0] - 3 && l.vak[1] <= rij.spoor[1] + 15, waar + ': binnen het spoor');
  }); });
}

test('voorgangers: een lijn met een pijl van de voorganger naar de taak; rood met een uitroepteken als de taak te vroeg begint', { skip: overslaan }, async function () {
  await metMap({ 'website.md': VOLGT }, async function (p) {
    assert.equal(await tekst(p, '#project-info'), '5 taken · 1 mijlpaal · 2027 · 3 waarschuwingen');
    for (const weergave of ['maanden', 'kwartalen']) {
      await klik(p, '#weergave-' + weergave);
      for (const stijl of ['standaard', 'compact']) {
        await kiesStijl(p, stijl);
        meetLijnen(await p.evalJs(LIJNEN), weergave + ', ' + stijl);
      }
    }
    await kiesStijl(p, 'standaard');
    const m = await p.evalJs(LIJNEN);
    // de kleuren: grijs als het klopt, rood als de taak te vroeg begint; het uitroepteken is rood met de uitleg erbij
    const rood = await p.evalJs("getComputedStyle(document.getElementById('taak-verwijder')).backgroundColor");
    assert.equal(rood, 'rgb(179, 38, 30)');
    m.forEach(function (rij) { rij.lijnen.forEach(function (l) { assert.equal(l.kleur === rood, l.fout, rij.naam + ': ' + l.soort); }); });
    assert.deepEqual(m.map(function (x) { return x.teken ? x.teken.tekst + x.teken.titel : ''; }), ['', '', '!Begint voordat ‘Bouw’ klaar is.', '', '!De voorganger ‘Bestaat niet’ is niet gevonden.', '!Begint voor de mijlpaal ‘Live’.']);
    m.filter(function (x) { return x.teken; }).forEach(function (x) {
      assert.equal(x.teken.grond, rood);
      assert.equal(x.teken.label, 'Let op: ' + x.teken.titel);
      assert.ok(x.teken.vak[0] >= x.naamVak[0] && x.teken.vak[1] <= x.naamVak[1] && x.teken.vak[1] - x.teken.vak[0] >= 14, x.naam + ': het uitroepteken past in het vak met de naam');
    });
    // de uitleg van de balk noemt de voorganger en de waarschuwing
    assert.equal(await p.evalJs("document.querySelector('.tl-balk[data-nr=\"2\"]').title"), 'Testen\njun – jul 2027\nGepland\nNa: Bouw\nLet op: Begint voordat ‘Bouw’ klaar is.');
    // een klik op de plek van een lijn gaat naar wat eronder ligt, en een klik op de balk opent nog steeds de taak
    const lijn = stuk(m[4], 'door');
    assert.equal(await p.evalJs('document.elementFromPoint(' + ((lijn.vak[0] + lijn.vak[1]) / 2) + ', ' + ((lijn.vak[2] + lijn.vak[3]) / 2) + ').className'), 'tl-spoor');
    await klik(p, '.tl-balk[data-nr="2"]');
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value + '<' + document.getElementById('taak-na').value"), 'Testen<Bouw');
    await klik(p, '#taakvenster [data-act="venster-sluit"]');
    // op papier: dezelfde lijnen, in beide stijlen; donker: de lijn heeft de donkere kleuren
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    for (const stijl of ['standaard', 'compact']) {
      await kiesStijl(p, stijl);
      const papier = await p.evalJs(LIJNEN);
      meetLijnen(papier, 'op papier, ' + stijl);
      assert.deepEqual(papier.filter(function (x) { return x.teken; }).map(function (x) { return x.teken.druk + ' ' + x.teken.grond; }), ['exact ' + rood, 'exact ' + rood, 'exact ' + rood], 'het uitroepteken is ook op papier rood');
    }
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
    assert.deepEqual(await p.evalJs(ZONDER_INST), [], 'kijken schrijft geen project');
  });
  await metMap({ 'website.md': VOLGT }, async function (p) {
    const m = await p.evalJs(LIJNEN), kleuren = Array.from(new Set(m.flatMap(function (x) { return x.lijnen.map(function (l) { return l.kleur + (l.fout ? '!' : ''); }); }))).sort();
    assert.deepEqual(kleuren, ['rgb(154, 168, 184)', await p.evalJs("getComputedStyle(document.querySelector('.tl-let')).backgroundColor") + '!'].sort());
    assert.notEqual(kleuren[1].slice(0, -1), 'rgb(179, 38, 30)', 'donker heeft een eigen rood');
  }, 1280, 800, { donker: true });
});

test('voorgangers: kiezen in het taakvenster; de kolom Na komt erbij, volgt een nieuwe naam, en meldt een verwijderde voorganger', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-lijn, .tl-let').length"), 0, 'zonder voorgangers geen lijnen');
    await klik(p, '.tl-taak[data-nr="1"]');
    assert.equal(await tekst(p, 'label[for="taak-na"]'), 'Komt na');
    const keuze = function () { return p.evalJs("Array.from(document.getElementById('taak-na').options).map(function (o) { return o.value + '=' + o.textContent; }).join('|') + ' > ' + document.getElementById('taak-na').value"); };
    assert.equal(await keuze(), '=Geen|Ontwerp=Ontwerp|Livegang=Livegang > ', 'elke andere taak, en nog geen voorganger');
    // Bouw (Q1 – Q2 2027) komt na Ontwerp (tot en met januari 2027): dat is te vroeg, dus een waarschuwing
    await vulTaak(p, { na: 'Ontwerp' });
    await p.wachtTot("document.querySelectorAll('.tl-lijn').length > 0");
    assert.equal(await melding(p), 'Taak gewijzigd. Nog niet opgeslagen.');
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2026 – 2027 · 1 waarschuwing · niet opgeslagen');
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"1\"] .tl-let').title"), 'Begint voordat ‘Ontwerp’ klaar is.');
    assert.equal(await p.evalJs("Array.from(document.querySelectorAll('.tl-lijn')).every(function (l) { return l.classList.contains('fout'); })"), true);
    // de pagina verschuift niets: Bouw staat waar ze stond, en in de werkversie is alleen de kolom Na erbij gekomen
    assert.equal(await bestand(p, 'website.md'), WEBSITE, 'het bestand verandert pas bij opslaan');
    const verwacht = WEBSITE.replace('| Toelichting |\n| --- |', '| Toelichting | Na |\n| --- | --- |').replace('| Bouw | 2027-Q1 | 2027-Q2 | gepland | Bram | |', '| Bouw | 2027-Q1 | 2027-Q2 | gepland | Bram | | Ontwerp |');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'website.md'), verwacht);
    // de taak later laten beginnen lost het op: de lijn wordt grijs en het uitroepteken verdwijnt
    await klik(p, '.tl-taak[data-nr="1"]');
    assert.equal(await keuze(), '=Geen|Ontwerp=Ontwerp|Livegang=Livegang > Ontwerp');
    await vulTaak(p, { 'begin-deel': '02', 'begin-jaar': '2027' });
    await p.wachtTot("document.querySelectorAll('.tl-let').length === 0");
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-lijn').length > 0 && document.querySelectorAll('.tl-lijn.fout').length === 0"), true);
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2026 – 2027 · niet opgeslagen');
    // Ontwerp krijgt een andere naam: de kolom Na van Bouw volgt
    await klik(p, '.tl-taak[data-nr="0"]');
    assert.equal(await keuze(), '=Geen|Bouw=Bouw|Livegang=Livegang > ');
    await vulTaak(p, { naam: 'Ontwerp | definitief' });
    await p.wachtTot("document.querySelector('.tl-taak[data-nr=\"0\"]').textContent === 'Ontwerp | definitief'");
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-let').length"), 0);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    const opgeslagen = await bestand(p, 'website.md');
    assert.ok(opgeslagen.indexOf('| Ontwerp \\| definitief | 2026-10 | 2027-01 | bezig | Anna | Eerste schetsen | |\n| Bouw | 2027-02 | 2027-Q2 | gepland | Bram | | Ontwerp \\| definitief |\n| Livegang | 2027-07 | 2027-07 | klaar | | |\n') >= 0, opgeslagen);
    await klik(p, '.tl-taak[data-nr="1"]');
    assert.equal(await keuze(), '=Geen|Ontwerp | definitief=Ontwerp | definitief|Livegang=Livegang > Ontwerp | definitief');
    await klik(p, '#taakvenster [data-act="venster-sluit"]');
    // de voorganger verwijderen: Bouw meldt dat ze niet is gevonden, en het taakvenster laat de oude keuze zien
    await klik(p, '.tl-taak[data-nr="0"]');
    await klik(p, '#taak-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 2");
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"0\"] .tl-let').title"), 'De voorganger ‘Ontwerp | definitief’ is niet gevonden.');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-lijn').length"), 0);
    await klik(p, '.tl-taak[data-nr="0"]');
    assert.equal(await keuze(), '=Geen|Livegang=Livegang|Ontwerp | definitief=Ontwerp | definitief (niet gevonden) > Ontwerp | definitief');
    // Geen kiezen maakt de cel leeg
    await vulTaak(p, { na: '' });
    await p.wachtTot("document.querySelectorAll('.tl-let').length === 0");
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.ok((await bestand(p, 'website.md')).indexOf('| Bouw | 2027-02 | 2027-Q2 | gepland | Bram | | |\n') >= 0, await bestand(p, 'website.md'));
    // een nieuwe taak kan na elke taak komen
    await klik(p, '#knop-taak-nieuw');
    assert.equal(await keuze(), '=Geen|Bouw=Bouw|Livegang=Livegang > ');
  });
});

test('voorgangers met fasen en op telefoonbreedte: de lijn loopt door de kop van een fase en verdwijnt als een fase dicht is', { skip: overslaan }, async function () {
  const tekstMetFasen = '# Verbouwing\n\n' + KOP7.replace('| Fase |', '| Fase | Na |').replace(/\| --- \|\n$/, '| --- | --- |\n') +
    '| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | Voorbereiding | |\n| Bouwen | 2027-04 | 2027-09 | bezig | Bram | | Uitvoering | Zoeken |\n| Inrichten | 2027-08 | 2027-10 | gepland | Carla | Te vroeg | Uitvoering | Bouwen |\n';
  for (const breedte of [1280, 400]) {
    await metMap({ 'verbouwing.md': tekstMetFasen }, async function (p) {
      for (const stijl of ['standaard', 'compact']) {
        await kiesStijl(p, stijl);
        const waar = breedte + ' px, ' + stijl, m = await p.evalJs(LIJNEN);
        // kop Voorbereiding, Zoeken, kop Uitvoering, Bouwen, Inrichten
        assert.deepEqual(m.map(function (x) { return x.naam + ':' + x.lijnen.map(function (l) { return l.soort + (l.fout ? '!' : ''); }).join(','); }),
          ['Voorbereiding:', 'Zoeken:stomp,onder', 'Uitvoering:door', 'Bouwen:boven,recht,stomp!,onder!', 'Inrichten:in-boven!'], waar);
        const door = stuk(m[2], 'door');
        bij(door.vak[2], stuk(m[1], 'onder').vak[3], 0.6, waar + ': door de kop van de fase, aansluitend boven');
        bij(door.vak[3], stuk(m[3], 'boven').vak[2], 0.6, waar + ': en onder');
        bij(stuk(m[3], 'recht').vak[1], m[3].vorm[0], 1, waar + ': tot het begin van Bouwen');
        assert.ok(m[4].teken && m[4].teken.vak[1] <= m[4].naamVak[1] && m[4].teken.vak[0] >= m[4].naamVak[0], waar + ': het uitroepteken past in het vak met de naam');
        assert.equal(await p.evalJs("document.documentElement.scrollWidth <= window.innerWidth"), true, waar + ': de pagina wordt niet breder');
      }
      // de fase Uitvoering inklappen: haar taken zijn weg, en de lijn uit Zoeken ook; de waarschuwing telt nog mee
      await klik(p, '.tl-fasenaam[data-fase="Uitvoering"]');
      assert.equal(await p.evalJs("document.querySelectorAll('.tl-lijn').length"), 0);
      assert.match(await tekst(p, '#project-info'), /· 1 waarschuwing$/);
      await klik(p, '.tl-fasenaam[data-fase="Uitvoering"]');
      assert.equal(await p.evalJs("document.querySelectorAll('.tl-lijn').length"), 8);
    }, breedte, 800);
  }
});

/* ---- te laat, en de statussen vertraagd en vervallen (v8). De klok staat op 29 november 2026. ---- */
const STANDEN = '# Standen\n\n| Taak | Begin | Einde | Status | Eigenaar |\n| --- | --- | --- | --- | --- |\n| Op tijd | 2026-09 | 2026-11 | bezig | Anna |\n| Te laat | 2026-08 | 2026-10 | bezig | Bram |\n| Klaar | 2026-08 | 2026-10 | klaar | |\n| Vertraagd | 2026-Q3 | 2026-Q3 | Vertraagd | Carla |\n| Vervallen | 2026-08 | 2026-09 | vervallen | |\n| Besluit | 2026-10 | | gepland | |\n| Gepland | 2027-01 | 2027-02 | gepland | |\n';
const STAND = `(function () {
  const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
  return {
    info: document.getElementById('project-info').textContent,
    legenda: Array.from(document.querySelectorAll('.legenda > span')).map(function (e) { const s = getComputedStyle(e); return e.textContent + ':' + (e.classList.contains('status') ? s.backgroundColor + ' ' + s.borderTopStyle + ' ' + s.textDecorationLine : getComputedStyle(e, '::before').borderRightColor); }),
    rijen: Array.from(document.querySelectorAll('.tl-rij')).map(function (rij) {
      const status = rij.querySelector('.status'), etiket = rij.querySelector('.tl-laat'), vorm = rij.querySelector('.tl-balk, .tl-ruit'), naam = rij.querySelector('.tl-taak');
      const s = getComputedStyle(status), v = getComputedStyle(vorm), e = etiket ? getComputedStyle(etiket) : null;
      return {
        naam: naam.textContent, streep: getComputedStyle(naam).textDecorationLine, klasse: rij.className, naamVak: r(rij.querySelector('.tl-naam')),
        status: status.textContent, statusGrond: s.backgroundColor, statusTekst: s.color, statusRand: s.borderTopStyle, statusBreed: status.getBoundingClientRect().width, ring: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor,
        etiket: etiket ? { tekst: etiket.textContent, titel: etiket.title, kleur: e.color, rand: e.borderTopColor, weer: e.display, vak: r(etiket), groot: e.fontSize } : null,
        vorm: { klasse: vorm.className, grond: v.backgroundColor, rand: v.borderTopStyle, rechts: v.borderRightWidth + ' ' + v.borderRightColor, boven: v.borderTopWidth + ' ' + v.borderTopColor, druk: v.printColorAdjust, vak: r(vorm), titel: vorm.title },
        balkTekst: vorm.querySelector('span') ? getComputedStyle(vorm.querySelector('span')).textDecorationLine : null
      };
    })
  };
})()`;

test('te laat: een rood etiket bij de naam en een rood einde aan de balk; vertraagd en vervallen hebben hun eigen kleur', { skip: overslaan }, async function () {
  await metMap({ 'standen.md': STANDEN }, async function (p) {
    const rood = await p.evalJs("getComputedStyle(document.getElementById('taak-verwijder')).backgroundColor");
    let m = await p.evalJs(STAND);
    assert.equal(m.info, '6 taken · 1 mijlpaal · 2026 – 2027 · 3 te laat');
    assert.deepEqual(m.rijen.map(function (x) { return x.naam + ':' + x.status + (x.etiket ? ':' + x.etiket.tekst : ''); }),
      ['Op tijd:Bezig', 'Te laat:Bezig:Te laat', 'Klaar:Klaar', 'Vertraagd:Vertraagd:Te laat', 'Vervallen:Vervallen', 'Besluit:Gepland:Te laat', 'Gepland:Gepland']);
    const [opTijd, teLaat, klaar, vertraagd, vervallen, besluit, gepland] = m.rijen;
    // het etiket: rood, met de uitleg, in het vak met de naam
    [teLaat, vertraagd, besluit].forEach(function (x) {
      assert.deepEqual([x.etiket.kleur, x.etiket.rand, x.etiket.groot], [rood, rood, '11px'], x.naam);
      assert.ok(x.etiket.vak[0] >= x.naamVak[0] && x.etiket.vak[1] <= x.naamVak[1], x.naam + ': het etiket past in het vak met de naam');
    });
    assert.equal(teLaat.etiket.titel, 'Het einde (okt 2026) is voorbij en de status is niet Klaar.');
    assert.equal(besluit.etiket.titel, 'De mijlpaal (okt 2026) is voorbij en de status is niet Klaar.');
    assert.equal(teLaat.vorm.titel, 'Te laat\naug – okt 2026\nBezig · Bram\nTe laat: Het einde (okt 2026) is voorbij en de status is niet Klaar.');
    // de balk: een rood einde van 4 px; een mijlpaal een rode rand; wie op tijd, klaar of vervallen is, heeft dat niet
    assert.deepEqual([teLaat.vorm.rechts, vertraagd.vorm.rechts], ['4px ' + rood, '4px ' + rood]);
    assert.deepEqual([besluit.vorm.rechts, besluit.vorm.boven], ['2px ' + rood, '2px ' + rood]);
    [opTijd, klaar, vervallen, gepland].forEach(function (x) { assert.ok(x.vorm.rechts.indexOf('1px ') === 0 && x.vorm.rechts.indexOf(rood) < 0 && !x.etiket, x.naam + ': niet te laat'); });
    // het rode einde maakt de balk niet breder of smaller: Te laat en Klaar lopen over dezelfde maanden
    assert.deepEqual([teLaat.vorm.vak[0], teLaat.vorm.vak[1]], [klaar.vorm.vak[0], klaar.vorm.vak[1]]);
    // vijf statussen, vijf kleuren; de balk heeft de kleur van haar status
    const gronden = [gepland, opTijd, vertraagd, klaar, vervallen].map(function (x) { return x.statusGrond; });
    assert.equal(new Set(gronden).size, 5, gronden.join(' | '));
    assert.deepEqual(gronden.slice(2, 3).concat(gronden.slice(4)), ['rgb(180, 83, 9)', 'rgb(239, 237, 235)']);
    m.rijen.forEach(function (x) { assert.equal(x.vorm.grond, x.statusGrond, x.naam + ': de balk heeft de kleur van de status'); });
    // vervallen: gestreepte rand, naam en periode doorgestreept; de andere niet
    assert.deepEqual([vervallen.klasse, vervallen.statusRand, vervallen.vorm.rand, vervallen.streep, vervallen.balkTekst], ['tl-rij tl-vervallen', 'dashed', 'dashed', 'line-through', 'line-through']);
    [opTijd, teLaat, klaar, vertraagd, gepland].forEach(function (x) { assert.deepEqual([x.klasse, x.statusRand, x.vorm.rand, x.streep], ['tl-rij', 'solid', 'solid', 'none'], x.naam); });
    // de legenda noemt alle vijf en het teken voor te laat
    assert.deepEqual(m.legenda, ['Gepland:' + gepland.statusGrond + ' solid none', 'Bezig:' + opTijd.statusGrond + ' solid none', 'Vertraagd:' + vertraagd.statusGrond + ' solid none', 'Klaar:' + klaar.statusGrond + ' solid none', 'Vervallen:' + vervallen.statusGrond + ' dashed line-through',
      m.legenda[5], 'Te laat:' + rood, m.legenda[7]]);
    assert.match(m.legenda[5] + m.legenda[7], /^Mijlpaal:.*Vandaag:/);

    // Compact: geen etiket (er is één regel per taak), wel een rode ring om de stip van de status
    await kiesStijl(p, 'compact');
    m = await p.evalJs(STAND);
    assert.deepEqual(m.rijen.map(function (x) { return x.etiket ? x.etiket.weer : '-'; }), ['-', 'none', '-', 'none', '-', 'none', '-']);
    assert.deepEqual(m.rijen.map(function (x) { return x.ring.indexOf('solid 2px ' + rood) === 0; }), [false, true, false, true, false, true, false]);
    m.rijen.forEach(function (x) { assert.ok(x.statusBreed <= 9.5, x.naam + ': de status is een stip'); });
    assert.deepEqual([m.rijen[1].vorm.rechts, m.rijen[4].vorm.rand, m.rijen[4].streep], ['4px ' + rood, 'dashed', 'line-through']);
    assert.equal(await p.evalJs("document.documentElement.scrollWidth <= window.innerWidth"), true);
    // op papier: de kleuren worden precies zo gedrukt, in beide stijlen
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    for (const stijl of ['compact', 'standaard']) {
      await kiesStijl(p, stijl);
      const papier = await p.evalJs(STAND);
      papier.rijen.forEach(function (x) { assert.equal(x.vorm.druk, 'exact', stijl + ', ' + x.naam); });
      assert.deepEqual([papier.rijen[1].vorm.rechts, papier.rijen[5].vorm.boven, papier.rijen[3].statusGrond, papier.rijen[4].vorm.rand], ['4px ' + rood, '2px ' + rood, 'rgb(180, 83, 9)', 'dashed'], stijl);
      assert.equal(papier.rijen[1].etiket.weer, stijl === 'compact' ? 'none' : 'block', stijl);
    }
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
    assert.deepEqual(await p.evalJs(ZONDER_INST), []);
  });
  // donker: eigen kleuren voor de twee statussen en voor het rood
  await metMap({ 'standen.md': STANDEN }, async function (p) {
    const m = await p.evalJs(STAND);
    assert.deepEqual([m.rijen[3].statusGrond, m.rijen[4].statusGrond, m.rijen[4].statusTekst], ['rgb(168, 84, 8)', 'rgb(42, 40, 38)', 'rgb(185, 176, 167)']);
    assert.notEqual(m.rijen[1].etiket.kleur, 'rgb(179, 38, 30)');
    assert.equal(m.rijen[1].vorm.rechts, '4px ' + m.rijen[1].etiket.kleur);
  }, 1280, 800, { donker: true });
});

test('de status kiezen in het taakvenster: vijf statussen; Klaar haalt te laat weg, Vervallen streept de taak door', { skip: overslaan }, async function () {
  await metMap({ 'standen.md': STANDEN }, async function (p) {
    await klik(p, '.tl-taak[data-nr="1"]');
    assert.deepEqual(await p.evalJs("Array.from(document.getElementById('taak-status').options).map(function (o) { return o.value + '=' + o.textContent; })"), ['gepland=Gepland', 'bezig=Bezig', 'vertraagd=Vertraagd', 'klaar=Klaar', 'vervallen=Vervallen']);
    assert.equal(await p.evalJs("document.getElementById('taak-status').value"), 'bezig');
    await vulTaak(p, { status: 'klaar' });
    await p.wachtTot("document.querySelectorAll('.tl-laat').length === 2");
    assert.equal(await tekst(p, '#project-info'), '6 taken · 1 mijlpaal · 2026 – 2027 · 2 te laat · niet opgeslagen');
    assert.equal(await p.evalJs("document.querySelector('.tl-balk[data-nr=\"1\"]').className"), 'tl-balk status-klaar');
    // een later einde haalt het teken ook weg
    await klik(p, '.tl-taak[data-nr="3"]');
    assert.equal(await p.evalJs("document.getElementById('taak-status').value"), 'vertraagd', 'Vertraagd met een hoofdletter in het bestand');
    await vulTaak(p, { 'einde-deel': '12', 'einde-jaar': '2026' });
    await p.wachtTot("document.querySelectorAll('.tl-laat').length === 1");
    assert.equal(await p.evalJs("document.querySelector('.tl-balk[data-nr=\"3\"]').className"), 'tl-balk status-vertraagd');
    // de mijlpaal vervalt: niet meer te laat, doorgestreept
    await klik(p, '.tl-ruit[data-nr="5"]');
    await vulTaak(p, { status: 'vervallen' });
    await p.wachtTot("document.querySelectorAll('.tl-laat').length === 0");
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"5\"]').className + '|' + document.querySelector('.tl-ruit[data-nr=\"5\"]').className + '|' + getComputedStyle(document.querySelector('.tl-ruit[data-nr=\"5\"]')).borderTopStyle"), 'tl-rij tl-vervallen|tl-ruit status-vervallen|dashed');
    assert.equal(await tekst(p, '#project-info'), '6 taken · 1 mijlpaal · 2026 – 2027 · niet opgeslagen');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'standen.md'), STANDEN.replace('| Te laat | 2026-08 | 2026-10 | bezig | Bram |', '| Te laat | 2026-08 | 2026-10 | klaar | Bram |').replace('| Vertraagd | 2026-Q3 | 2026-Q3 | Vertraagd | Carla |', '| Vertraagd | 2026-Q3 | 2026-12 | vertraagd | Carla |').replace('| Besluit | 2026-10 | | gepland | |', '| Besluit | 2026-10 | | vervallen | |'));
  });
});

/* ---- ongedaan maken en opnieuw (v9) ---- */
const STAPPEN = "(function () { const a = document.getElementById('knop-ongedaan'), b = document.getElementById('knop-opnieuw'); return [a.disabled ? '-' : a.title, b.disabled ? '-' : b.title]; })()";
// een toets met Ctrl (2), Cmd (4) of Shift (8) erbij
async function toets(p, key, code, modifiers) {
  const basis = { key: key, code: 'Key' + key.toUpperCase(), windowsVirtualKeyCode: code, modifiers: modifiers };
  await p.cdp('Input.dispatchKeyEvent', Object.assign({ type: 'rawKeyDown' }, basis));
  await p.cdp('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, basis));
}
const werk = function (p, naam) { return p.evalJs('(function () { const b = window.__map.bestanden; return ' + q(naam + '.concept') + ' in b ? b[' + q(naam + '.concept') + '] : null; })()'); };

test('ongedaan maken: elke wijziging is een stap, met de knoppen en met Ctrl+Z en Ctrl+Y; de reservekopie volgt elke stap', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    assert.deepEqual(await p.evalJs(STAPPEN), ['-', '-'], 'nog niets te doen');
    assert.deepEqual(await p.evalJs("[document.getElementById('knop-ongedaan').getAttribute('aria-label'), document.getElementById('knop-opnieuw').getAttribute('aria-label'), document.getElementById('knop-ongedaan').getBoundingClientRect().width, document.getElementById('knop-ongedaan').getBoundingClientRect().height]"), ['Ongedaan maken', 'Opnieuw', 32, 32]);
    // drie wijzigingen: een taak erbij, de volgorde, een taak weg
    await klik(p, '#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Testen', 'begin-deel': '09', 'begin-jaar': '2027', 'einde-deel': '10', 'einde-jaar': '2027' });
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 4");
    const metTesten = await werk(p, 'website.md');
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak toegevoegd (Ctrl+Z)', '-']);
    await wijs(p, '.tl-rij[data-nr="3"] .tl-naam');
    await klik(p, '.tl-pijl[data-act="taak-omhoog"][data-nr="3"]');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Testen', 'Livegang']);
    const verplaatst = await werk(p, 'website.md');
    await klik(p, '.tl-taak[data-nr="0"]');
    await klik(p, '#taak-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 3");
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak verwijderd (Ctrl+Z)', '-']);
    // terug met de knop: de taak staat er weer, en de reservekopie is die van voor het verwijderen
    await klik(p, '#knop-ongedaan');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Testen', 'Livegang']);
    assert.equal(await melding(p), 'Ongedaan gemaakt: taak verwijderd. Nog niet opgeslagen.');
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: volgorde gewijzigd (Ctrl+Z)', 'Opnieuw: taak verwijderd (Ctrl+Y)']);
    await p.wachtTot('window.__map.bestanden["website.md.concept"] === ' + q(verplaatst));
    // terug met Ctrl+Z, en nog eens met Cmd+Z: het project is weer zoals in het bestand, en de reservekopie is weg
    await toets(p, 'z', 90, 2);
    await p.wachtTot('window.__map.bestanden["website.md.concept"] === ' + q(metTesten));
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang', 'Testen']);
    assert.equal(await melding(p), 'Ongedaan gemaakt: volgorde gewijzigd. Nog niet opgeslagen.');
    await toets(p, 'z', 90, 4);
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    assert.equal(await melding(p), 'Ongedaan gemaakt: taak toegevoegd.');
    assert.deepEqual(await p.evalJs(STAPPEN), ['-', 'Opnieuw: taak toegevoegd (Ctrl+Y)']);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled && document.getElementById('knop-weggooien').disabled && document.title"), 'Website vernieuwen – Timeline');
    await toets(p, 'z', 90, 2);
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang'], 'verder terug kan niet');
    // opnieuw: Ctrl+Y, Shift+Cmd+Z en de knop
    await toets(p, 'y', 89, 2);
    await p.wachtTot('window.__map.bestanden["website.md.concept"] === ' + q(metTesten));
    assert.equal(await melding(p), 'Opnieuw gedaan: taak toegevoegd. Nog niet opgeslagen.');
    await toets(p, 'z', 90, 12);
    await p.wachtTot('window.__map.bestanden["website.md.concept"] === ' + q(verplaatst));
    await klik(p, '#knop-opnieuw');
    assert.deepEqual(await namen(p), ['Bouw', 'Testen', 'Livegang']);
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak verwijderd (Ctrl+Z)', '-']);
    // een nieuwe wijziging na een stap terug: Opnieuw vervalt
    await klik(p, '#knop-ongedaan');
    await klik(p, '.tl-taak[data-nr="1"]');
    await vulTaak(p, { eigenaar: 'Dana' });
    await p.wachtTot("document.querySelector('.tl-rij[data-nr=\"1\"] .tl-eigenaar') && document.querySelector('.tl-rij[data-nr=\"1\"] .tl-eigenaar').textContent === 'Dana'");
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak gewijzigd (Ctrl+Z)', '-']);
    assert.deepEqual(await p.evalJs('window.__geschreven.filter(function (n) { return n !== "website.md.concept"; })'), [], 'het bestand zelf is nog niet aangeraakt');
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
  });
});

test('ongedaan maken: niet met een venster open of in een tekstveld; wel na opslaan en na Wijzigingen weggooien', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '.tl-taak[data-nr="1"]');
    await vulTaak(p, { eigenaar: 'Dana' });
    await p.wachtTot("!document.getElementById('knop-ongedaan').disabled");
    const gewijzigd = await werk(p, 'website.md');
    // het taakvenster open, de cursor in het veld Naam: Ctrl+Z is daar van het veld, het project blijft zoals het is
    await klik(p, '.tl-taak[data-nr="0"]');
    await klik(p, '#taak-naam');
    await toets(p, 'z', 90, 2);
    await toets(p, 'y', 89, 2);
    assert.equal(await open(p, 'taakvenster'), true);
    assert.equal(await werk(p, 'website.md'), gewijzigd);
    // ook met de focus op een knop van het venster doet de toets niets aan het project
    await p.evalJs("document.getElementById('taak-bewaar').focus()");
    await toets(p, 'z', 90, 2);
    assert.equal(await werk(p, 'website.md'), gewijzigd);
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak gewijzigd (Ctrl+Z)', '-']);
    await klik(p, '#taakvenster [data-act="venster-sluit"]');
    // opslaan: de stappen blijven; een stap terug maakt het project weer gewijzigd, en opslaan schrijft dan de oude tekst
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'website.md'), gewijzigd);
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak gewijzigd (Ctrl+Z)', '-']);
    await toets(p, 'z', 90, 2);
    await p.wachtTot("!document.getElementById('knop-opslaan').disabled");
    assert.equal(await melding(p), 'Ongedaan gemaakt: taak gewijzigd. Nog niet opgeslagen.');
    assert.equal(await werk(p, 'website.md'), WEBSITE);
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2026 – 2027 · niet opgeslagen');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('knop-opslaan').disabled");
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    // Wijzigingen weggooien is ook een stap: de vraag zegt dat, en Ongedaan maken haalt de wijzigingen terug
    await klik(p, '#knop-opnieuw');
    await p.wachtTot("!document.getElementById('knop-weggooien').disabled");
    await klik(p, '#knop-weggooien');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.match(await tekst(p, '#vraag-uitleg'), /Met Ongedaan maken haal je de wijzigingen terug, zolang de pagina open is\.$/);
    await toets(p, 'z', 90, 2);
    assert.equal(await open(p, 'vraag'), true, 'de toets doet niets terwijl de vraag open staat');
    await antwoord(p, 'weg');
    await p.wachtTot("document.getElementById('knop-weggooien').disabled");
    assert.equal(await melding(p), 'De wijzigingen zijn weggegooid.');
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: wijzigingen weggegooid (Ctrl+Z)', '-']);
    await klik(p, '#knop-ongedaan');
    assert.equal(await melding(p), 'Ongedaan gemaakt: wijzigingen weggegooid. Nog niet opgeslagen.');
    await p.wachtTot('window.__map.bestanden["website.md.concept"] === ' + q(gewijzigd));
    assert.equal(await p.evalJs("document.querySelector('.tl-rij[data-nr=\"1\"] .tl-eigenaar').textContent"), 'Dana');
  });
});

test('ongedaan maken: elk project heeft zijn eigen stappen, en herladen begint opnieuw', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    await klik(p, '#projecten [data-naam="website.md"]');
    await klik(p, '.tl-taak[data-nr="0"]');
    await klik(p, '#taak-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 2");
    await klik(p, '#projecten [data-naam="kantoor.md"]');
    assert.deepEqual(await p.evalJs(STAPPEN), ['-', '-'], 'het andere project heeft nog geen stappen');
    await toets(p, 'z', 90, 2);
    assert.equal(await werk(p, 'website.md') !== null && await werk(p, 'kantoor.md') === null, true, 'Ctrl+Z in het ene project raakt het andere niet');
    await klik(p, '.tl-taak[data-nr="0"]');
    await vulTaak(p, { naam: 'Pand zoeken' });
    await p.wachtTot("document.querySelector('.tl-taak').textContent === 'Pand zoeken'");
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak gewijzigd (Ctrl+Z)', '-']);
    await klik(p, '#projecten [data-naam="website.md"]');
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak verwijderd (Ctrl+Z)', '-']);
    await klik(p, '#knop-ongedaan');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    await klik(p, '#projecten [data-naam="kantoor.md"]');
    assert.deepEqual(await namen(p), ['Pand zoeken'], 'het andere project houdt zijn wijziging');
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak gewijzigd (Ctrl+Z)', '-']);
  });
  // de pagina opnieuw geopend: de reservekopie komt terug, de stappen niet (ze staan alleen in het geheugen)
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR, 'kantoor.md.concept': KANTOOR.replace('| Zoeken |', '| Pand zoeken |') }, async function (p) {
    // kantoor.md is het eerste project: de vraag over de reservekopie staat meteen open
    await antwoord(p, 'terug');
    assert.deepEqual(await namen(p), ['Pand zoeken']);
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: niet-opgeslagen werk teruggezet (Ctrl+Z)', '-'], 'alleen het terugzetten zelf is een stap');
    await klik(p, '#knop-ongedaan');
    assert.deepEqual(await namen(p), ['Zoeken']);
    assert.equal(await melding(p), 'Ongedaan gemaakt: niet-opgeslagen werk teruggezet.');
  });
});

/* ---- slepen (v10): een balk verschuiven of haar begin of einde verzetten, met een echte muis en een nagebootste vinger ---- */
const vak = function (p, sel) { return p.evalJs('(function () { const b = document.querySelector(' + q(sel) + ').getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; })()'); };
const kolomBreedte = function (p) { return p.evalJs("document.querySelector('.tl-kolom').getBoundingClientRect().width"); };
const muis = function (p, type, x, y, knop) { return p.cdp('Input.dispatchMouseEvent', { type: type, x: x, y: y, button: knop ? 'left' : 'none', buttons: knop ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }); };
const sleepStand = function (p) { return p.evalJs("(function () { const s = document.querySelector('.sleept'); return [document.body.dataset.sleep || '-', s ? s.dataset.nr : '-', document.getElementById('melding').textContent]; })()"); };
// de balk vastpakken (waar: 'midden', 'begin' of 'einde') en zoveel pixels naar rechts bewegen, zonder los te laten
async function pak(p, sel, waar, dx) {
  const v = await vak(p, sel), x = waar === 'begin' ? v[0] + 3 : waar === 'einde' ? v[1] - 3 : (v[0] + v[1]) / 2, y = (v[2] + v[3]) / 2;
  await muis(p, 'mouseMoved', x, y, false);
  await muis(p, 'mousePressed', x, y, true);
  for (let i = 1; i <= 4; i++) await muis(p, 'mouseMoved', x + dx * i / 4, y, true);
  return [x + dx, y];
}
async function sleepMuis(p, sel, waar, dx) {
  const naar = await pak(p, sel, waar, dx);
  await muis(p, 'mouseReleased', naar[0], naar[1], true);
}
const regel = async function (p, naam, taak) { const t = await werk(p, naam) || await bestand(p, naam); return t.split('\n').filter(function (r) { return r.indexOf('| ' + taak + ' |') === 0; })[0]; };

test('slepen met de muis: een balk verschuift per kolom; loslaten bewaart, en de klik daarna opent het taakvenster niet', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#weergave-maanden');
    const kolom = await kolomBreedte(p), voor = await vak(p, '.tl-balk[data-nr="1"]');
    // Bouw (Q1 – Q2 2027) drie maanden naar rechts: tijdens het slepen beweegt de balk mee en zegt de pagina waarheen
    const naar = await pak(p, '.tl-balk[data-nr="1"]', 'midden', kolom * 3 + 4);
    assert.deepEqual(await sleepStand(p), ['schuif', '1', 'Verschuiven naar Q2 – Q3 2027. Laat los om het te bewaren; Escape annuleert.']);
    const tijdens = await vak(p, '.tl-balk[data-nr="1"]');
    assert.ok(Math.abs(tijdens[0] - voor[0] - kolom * 3) < 1 && Math.abs(tijdens[1] - voor[1] - kolom * 3) < 1, 'de balk is drie kolommen opgeschoven: ' + (tijdens[0] - voor[0]) + ' bij een kolom van ' + kolom);
    assert.equal(await tekst(p, '.tl-balk[data-nr="1"] span'), 'Q2 – Q3 2027');
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.tl-balk[data-nr=\"1\"]')).cursor"), 'grabbing');
    assert.equal(await werk(p, 'website.md'), null, 'tijdens het slepen verandert er nog niets');
    await muis(p, 'mouseReleased', naar[0], naar[1], true);
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    assert.deepEqual(await sleepStand(p), ['-', '-', 'Taak verschoven. Nog niet opgeslagen.']);
    assert.equal(await regel(p, 'website.md', 'Bouw'), '| Bouw | 2027-Q2 | 2027-Q3 | gepland | Bram | |', 'drie maanden verder is weer een kwartaal');
    assert.equal(await open(p, 'taakvenster'), false, 'de klik na het loslaten opent het taakvenster niet');
    assert.deepEqual(await p.evalJs(STAPPEN), ['Ongedaan maken: taak verschoven (Ctrl+Z)', '-']);
    // twee maanden terug: geen kwartaal meer, dus maanden; de andere regels blijven zoals ze zijn
    await sleepMuis(p, '.tl-balk[data-nr="1"]', 'midden', -kolom * 2);
    await p.wachtTot("window.__map.bestanden['website.md.concept'].indexOf('| Bouw | 2027-02 | 2027-07 |') > 0");
    assert.equal(await werk(p, 'website.md'), WEBSITE.replace('| Bouw | 2027-Q1 | 2027-Q2 | gepland | Bram | |', '| Bouw | 2027-02 | 2027-07 | gepland | Bram | |'));
    // een klik zonder slepen (de muis beweegt twee pixels) opent gewoon het taakvenster
    await sleepMuis(p, '.tl-balk[data-nr="1"]', 'midden', 2);
    await p.wachtTot("document.getElementById('taakvenster').open");
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value"), 'Bouw');
    await klik(p, '#taakvenster [data-act="venster-sluit"]');
    // slepen en terug naar de eigen plek: er verandert niets, en er opent niets
    const eigen = await werk(p, 'website.md'), plek = await pak(p, '.tl-balk[data-nr="1"]', 'midden', kolom * 2);
    await muis(p, 'mouseMoved', plek[0] - kolom * 2, plek[1], true);
    assert.equal((await sleepStand(p))[2], 'Laat los om de taak te laten staan; Escape annuleert.');
    await muis(p, 'mouseReleased', plek[0] - kolom * 2, plek[1], true);
    assert.deepEqual([await werk(p, 'website.md'), await open(p, 'taakvenster'), (await sleepStand(p))[0]], [eigen, false, '-']);
    assert.equal(await melding(p), 'Taak verschoven. Nog niet opgeslagen.', 'de melding van voor het slepen staat er weer');
    // Escape tijdens het slepen annuleert; ook het loslaten daarna opent niets
    const weg = await pak(p, '.tl-balk[data-nr="1"]', 'midden', kolom * 4);
    assert.equal((await sleepStand(p))[0], 'schuif');
    await escape(p);
    assert.deepEqual(await sleepStand(p), ['-', '-', 'Het slepen is geannuleerd.']);
    await muis(p, 'mouseReleased', weg[0], weg[1], true);
    assert.deepEqual([await werk(p, 'website.md'), await open(p, 'taakvenster')], [eigen, false]);
    const terug = await vak(p, '.tl-balk[data-nr="1"]');
    assert.ok(Math.abs(terug[0] - voor[0] - kolom) < 1, 'de balk staat waar ze stond');
    // niet verder dan de jaren van de tijdlijn (2026 en 2027): Livegang (juli 2027) kan hooguit naar december
    await sleepMuis(p, '.tl-balk[data-nr="2"]', 'midden', kolom * 30);
    await p.wachtTot("window.__map.bestanden['website.md.concept'].indexOf('| Livegang | 2027-12 | 2027-12 |') > 0");
    // ongedaan maken zet de taak terug
    await klik(p, '#knop-ongedaan');
    await p.wachtTot("window.__map.bestanden['website.md.concept'].indexOf('| Livegang | 2027-07 | 2027-07 |') > 0");
    assert.equal(await melding(p), 'Ongedaan gemaakt: taak verschoven. Nog niet opgeslagen.');
    assert.deepEqual(await p.evalJs(ZONDER_INST + '.filter(function (n) { return n !== "website.md.concept"; })'), [], 'slepen schrijft alleen de reservekopie');
  });
});

test('slepen aan het begin of het einde van een balk maakt de taak langer of korter; in Kwartalen per kwartaal; een ruit als geheel', { skip: overslaan }, async function () {
  await metMap({ 'verhuizing.md': MIJLPALEN }, async function (p) {
    // Bouw (jan – jun 2027), Besluit (mijlpaal mrt 2027), Oplevering (mijlpaal Q3 2027)
    await klik(p, '#weergave-maanden');
    let kolom = await kolomBreedte(p);
    // de aanwijzer boven het einde van de balk: een pijl naar links en rechts; boven het midden niet
    const v = await vak(p, '.tl-balk[data-nr="0"]');
    await muis(p, 'mouseMoved', v[1] - 3, (v[2] + v[3]) / 2, false);
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.tl-balk[data-nr=\"0\"]')).cursor"), 'ew-resize');
    await muis(p, 'mouseMoved', (v[0] + v[1]) / 2, (v[2] + v[3]) / 2, false);
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.tl-balk[data-nr=\"0\"]')).cursor"), 'pointer');
    // het einde twee maanden later
    const naar = await pak(p, '.tl-balk[data-nr="0"]', 'einde', kolom * 2);
    assert.deepEqual(await sleepStand(p), ['einde', '0', 'Het einde verzetten: jan – aug 2027. Laat los om het te bewaren; Escape annuleert.']);
    const tijdens = await vak(p, '.tl-balk[data-nr="0"]');
    assert.ok(Math.abs(tijdens[0] - v[0]) < 0.5 && Math.abs(tijdens[1] - v[1] - kolom * 2) < 1, 'alleen het einde beweegt');
    assert.equal(await p.evalJs("getComputedStyle(document.querySelector('.tl-balk[data-nr=\"0\"]')).cursor"), 'ew-resize');
    await muis(p, 'mouseReleased', naar[0], naar[1], true);
    await p.wachtTot("'verhuizing.md.concept' in window.__map.bestanden");
    assert.equal(await melding(p), 'Einde verzet. Nog niet opgeslagen.');
    assert.equal(await regel(p, 'verhuizing.md', 'Bouw'), '| Bouw | 2027-01 | 2027-08 | bezig | Bram | |');
    // het begin drie maanden later
    await sleepMuis(p, '.tl-balk[data-nr="0"]', 'begin', kolom * 3);
    await p.wachtTot("window.__map.bestanden['verhuizing.md.concept'].indexOf('| Bouw | 2027-04 | 2027-08 |') > 0");
    assert.equal(await melding(p), 'Begin verzet. Nog niet opgeslagen.');
    // het begin voorbij het einde slepen: de taak blijft één maand lang
    await sleepMuis(p, '.tl-balk[data-nr="0"]', 'begin', kolom * 11);
    await p.wachtTot("window.__map.bestanden['verhuizing.md.concept'].indexOf('| Bouw | 2027-08 | 2027-08 |') > 0");
    // de ruit van Besluit twee maanden verder; ze houdt haar lege einde
    await sleepMuis(p, '.tl-ruit[data-nr="1"]', 'midden', kolom * 2);
    await p.wachtTot("window.__map.bestanden['verhuizing.md.concept'].indexOf('| Besluit | 2027-05 | | klaar |') > 0");
    assert.equal(await melding(p), 'Taak verschoven. Nog niet opgeslagen.');
    assert.equal(await open(p, 'taakvenster'), false);
    // Kwartalen: een kolom is een kwartaal. Het einde van Bouw (aug) een kwartaal verder is het einde van Q4.
    // (De eerste klik na het slepen van een ruit moet gewoon werken: na een ruit volgt er geen klik van de browser.)
    await klik(p, '#weergave-kwartalen');
    assert.equal(await p.evalJs("document.getElementById('weergave-kwartalen').getAttribute('aria-pressed')"), 'true', 'de klik na het slepen is niet ingeslikt');
    kolom = await kolomBreedte(p);
    await sleepMuis(p, '.tl-balk[data-nr="0"]', 'einde', kolom);
    await p.wachtTot("window.__map.bestanden['verhuizing.md.concept'].indexOf('| Bouw | 2027-08 | 2027-12 |') > 0");
    // de mijlpaal in Q3 een kwartaal verder blijft een kwartaal
    await sleepMuis(p, '.tl-ruit[data-nr="2"]', 'midden', kolom);
    await p.wachtTot("window.__map.bestanden['verhuizing.md.concept'].indexOf('| Oplevering | 2027-Q4 |') > 0");
    assert.equal(await p.evalJs("document.querySelectorAll('.sleept, .rand').length + (document.body.dataset.sleep ? 1 : 0)"), 0, 'na het slepen is alles weer gewoon');
  });
});

test('slepen met een vinger: pas na lang indrukken; meteen vegen laat de taak staan', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    await klik(p, '#weergave-kwartalen');
    const raak = function (type, punten) { return p.cdp('Input.dispatchTouchEvent', { type: type, touchPoints: punten.map(function (x) { return { x: x[0], y: x[1], id: 1 }; }) }); };
    const kolom = await kolomBreedte(p);
    // lang indrukken: de balk komt los, en dan sleept de vinger haar een kolom verder; de tijdlijn schuift niet mee
    let v = await vak(p, '.tl-balk[data-nr="1"]'), x = (v[0] + v[1]) / 2, y = (v[2] + v[3]) / 2;
    const schuif = await p.evalJs("document.querySelector('.tl-rol').scrollLeft");
    await raak('touchStart', [[x, y]]);
    await p.wachtTot("document.body.dataset.sleep === 'schuif'", 5000);
    assert.equal(await p.evalJs("document.querySelector('.sleept').dataset.nr"), '1');
    // een echte vinger beweegt in kleine stappen; een eerste sprong van tientallen pixels neemt de browser meteen over
    for (let d = 4; d < kolom + 3; d += 8) await raak('touchMove', [[x + d, y]]);
    await raak('touchMove', [[x + kolom + 3, y]]);
    assert.equal((await sleepStand(p))[2], 'Verschuiven naar Q2 – Q3 2027. Laat los om het te bewaren; Escape annuleert.');
    await raak('touchEnd', []);
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    assert.equal(await regel(p, 'website.md', 'Bouw'), '| Bouw | 2027-Q2 | 2027-Q3 | gepland | Bram | |');
    assert.equal(await melding(p), 'Taak verschoven. Nog niet opgeslagen.');
    assert.equal(await p.evalJs("document.querySelector('.tl-rol').scrollLeft"), schuif, 'de tijdlijn is niet meegeschoven');
    assert.equal(await open(p, 'taakvenster'), false);
    // even ingedrukt houden en loslaten zonder te bewegen: er verandert niets. Het midden van Ontwerp ligt precies op de
    // lijn van vandaag (29 november 2026); die lijn laat de vinger en de klik door (herstel in v10)
    const zo = await werk(p, 'website.md');
    v = await vak(p, '.tl-balk[data-nr="0"]');
    assert.equal(await p.evalJs("(function () { const s = document.querySelector('.tl-spoor'), b = s.getBoundingClientRect(), x = b.left + b.width * parseFloat(getComputedStyle(document.querySelector('.tl')).getPropertyValue('--tl-vandaag')) / 100; const e = document.elementFromPoint(x, " + ((v[2] + v[3]) / 2) + "); return (x > " + v[0] + " && x < " + v[1] + ") + ' ' + (e.closest('.tl-balk') ? e.closest('.tl-balk').dataset.nr : e.className); })()"), 'true 0', 'op de lijn van vandaag raak je de balk');
    await raak('touchStart', [[(v[0] + v[1]) / 2, (v[2] + v[3]) / 2]]);
    await p.wachtTot("document.body.dataset.sleep === 'schuif'", 5000);
    await raak('touchEnd', []);
    assert.deepEqual([(await sleepStand(p))[0], await werk(p, 'website.md')], ['-', zo]);
    // meteen vegen: geen slepen, de taak blijft staan
    v = await vak(p, '.tl-balk[data-nr="1"]'); x = (v[0] + v[1]) / 2; y = (v[2] + v[3]) / 2;
    await raak('touchStart', [[x, y]]);
    for (let d = 6; d <= 60; d += 6) await raak('touchMove', [[x - d, y]]);
    await raak('touchEnd', []);
    assert.deepEqual([(await sleepStand(p))[0], await werk(p, 'website.md')], ['-', zo]);
  }, 900, 700);
});

/* ---- zoeken, filteren en sorteren (v11): alleen wat je ziet; het bestand verandert er niet door ---- */
// vandaag is 29 november 2026: 'Testen 10' (tot en met september 2026, gepland) is te laat
const ZOEKPLAN = '# Plan\n\n' + KOP + '| Ontwerp website | 2027-03 | 2027-05 | klaar | Anna | Eerste schetsen |\n| Bouw | 2027-01 | 2027-06 | bezig | bram | |\n| Testen 10 | 2026-08 | 2026-09 | gepland | Anna | Met de website van Bram |\n| Testen 2 | 2027-02 | 2027-02 | vertraagd | | |\n| Livegang | 2027-07 | | gepland | Étienne | |\n';
const ALLE = ['Ontwerp website', 'Bouw', 'Testen 10', 'Testen 2', 'Livegang'];
// een keuze maken in een keuzelijst geeft in de browser eerst 'input' en dan 'change'
const kies = function (p, id, waarde) { return p.evalJs('(function () { const s = document.getElementById(' + q(id) + '); s.value = ' + q(waarde) + '; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); return s.value; })()'); };
const typ = function (p, tekst) { return p.cdp('Input.insertText', { text: tekst }); };
const FILTER = "(function () { const w = function (id) { return document.getElementById(id).value; }, a = document.activeElement; return { zoek: w('zoek'), status: w('filter-status'), eigenaar: w('filter-eigenaar'), sorteer: w('sorteer'), wis: !document.getElementById('knop-filter-wis').hidden, focus: a ? a.id : '', info: document.getElementById('project-info').textContent, pijlen: document.querySelectorAll('.tl-schuif').length, volgorde: document.getElementById('knop-volgorde').disabled }; })()";
const keuzes = function (p, id) { return p.evalJs("Array.from(document.getElementById(" + q(id) + ").options).map(function (o) { return o.value + '|' + o.textContent; })"); };

test('zoeken en filteren boven de tijdlijn: je ziet alleen wat past, het bestand verandert niet, en Filter wissen toont alles weer', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': ZOEKPLAN, 'website.md': WEBSITE }, async function (p) {
    assert.deepEqual(await namen(p), ALLE);
    assert.deepEqual(await p.evalJs(FILTER), { zoek: '', status: '', eigenaar: '', sorteer: '', wis: false, focus: '', info: '4 taken · 1 mijlpaal · 2026 – 2027 · 1 te laat', pijlen: 5, volgorde: false });
    assert.deepEqual(await keuzes(p, 'filter-status'), ['|Alle statussen', 'open|Nog niet af', 'laat|Te laat', 'gepland|Gepland', 'bezig|Bezig', 'vertraagd|Vertraagd', 'klaar|Klaar', 'vervallen|Vervallen']);
    assert.deepEqual(await keuzes(p, 'filter-eigenaar'), ['|Iedereen', '=Anna|Anna', '=bram|bram', '=Étienne|Étienne', '-|Zonder eigenaar']);
    assert.deepEqual(await keuzes(p, 'sorteer'), ['|Volgorde van het bestand', 'begin|Op begin', 'einde|Op einde', 'naam|Op naam', 'status|Op status']);
    // typen in het zoekveld: bij elke letter de taken die passen; het veld houdt de focus en wat je typte
    await klik(p, '#zoek');
    await typ(p, 'web');
    assert.deepEqual(await namen(p), ['Ontwerp website', 'Testen 10']);
    assert.deepEqual(await p.evalJs(FILTER), { zoek: 'web', status: '', eigenaar: '', sorteer: '', wis: true, focus: 'zoek', info: '4 taken · 1 mijlpaal · 2026 – 2027 · 1 te laat · 2 van 5 getoond', pijlen: 0, volgorde: true });
    await typ(p, ' ');
    assert.equal((await p.evalJs(FILTER)).zoek, 'web ', 'een spatie aan het eind blijft staan terwijl je typt');
    await typ(p, 'BRAM');
    assert.deepEqual(await namen(p), ['Testen 10']);
    // de balk van een taak die past staat waar ze stond: de schaal verandert niet door het filter
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-jaar').length + ' ' + document.querySelector('.tl-balk[data-nr=\"2\"]').getAttribute('style')"), '2 left:calc(29.1667% + 2px);width:calc(8.3333% - 4px)');
    // Filter wissen: alles weer, en de focus in het zoekveld
    await klik(p, '#knop-filter-wis');
    assert.deepEqual(await namen(p), ALLE);
    assert.deepEqual(await p.evalJs(FILTER), { zoek: '', status: '', eigenaar: '', sorteer: '', wis: false, focus: 'zoek', info: '4 taken · 1 mijlpaal · 2026 – 2027 · 1 te laat', pijlen: 5, volgorde: false });
    // de keuzelijsten: een status, nog niet af, te laat, een eigenaar; ook samen
    await kies(p, 'filter-status', 'open');
    assert.deepEqual(await namen(p), ['Bouw', 'Testen 10', 'Testen 2', 'Livegang']);
    await kies(p, 'filter-eigenaar', '=Anna');
    assert.deepEqual(await namen(p), ['Testen 10']);
    await kies(p, 'filter-status', 'laat');
    assert.deepEqual(await namen(p), ['Testen 10']);
    await kies(p, 'filter-status', '');
    assert.deepEqual(await namen(p), ['Ontwerp website', 'Testen 10']);
    await kies(p, 'filter-eigenaar', '-');
    assert.deepEqual(await namen(p), ['Testen 2']);
    // niets gevonden: dat staat er, met een knop
    await klik(p, '#zoek');
    await typ(p, 'bestaat niet');
    assert.deepEqual(await namen(p), []);
    assert.equal(await tekst(p, '.tl-leeg'), 'Geen enkele taak past bij wat je zoekt. Filter wissen');
    assert.match((await p.evalJs(FILTER)).info, / · 0 van 5 getoond$/);
    // (de klik komt aan terwijl het zoekveld de focus verliest: de tijdlijn wordt op dat moment niet opnieuw getekend)
    await klik(p, '.tl-leeg [data-act="filter-wis"]');
    assert.deepEqual(await namen(p), ALLE);
    // en een klik op een taak meteen na het typen opent gewoon het taakvenster
    await typ(p, 'bouw');
    await klik(p, '.tl-taak[data-nr="1"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await klik(p, '#taakvenster [data-act="venster-sluit"]');
    await klik(p, '#knop-filter-wis');
    assert.equal((await p.evalJs(FILTER)).eigenaar, '');
    // er is niets geschreven en niets gewijzigd
    assert.deepEqual(await p.evalJs('[window.__geschreven.length, Object.keys(window.__map.bestanden).length, document.getElementById("knop-opslaan").disabled, document.title]'), [0, 2, true, 'Plan – Timeline']);
    // een taak wijzigen terwijl je filtert: past ze daarna niet meer, dan zegt de pagina dat
    await kies(p, 'filter-eigenaar', '=Anna');
    await klik(p, '.tl-taak[data-nr="0"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { eigenaar: 'Carla' });
    await p.wachtTot("'plan.md.concept' in window.__map.bestanden");
    assert.equal(await melding(p), 'Taak gewijzigd, maar ze past niet bij je filter en staat daarom niet in beeld. Nog niet opgeslagen.');
    assert.deepEqual(await namen(p), ['Testen 10']);
    assert.deepEqual(await keuzes(p, 'filter-eigenaar'), ['|Iedereen', '=Anna|Anna', '=bram|bram', '=Carla|Carla', '=Étienne|Étienne', '-|Zonder eigenaar']);
    assert.equal((await p.evalJs(FILTER)).eigenaar, '=Anna');
    // een taak toevoegen die niet past
    await klik(p, '#knop-taak-nieuw');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { naam: 'Nazorg', 'begin-jaar': '2027', 'begin-deel': '08', 'einde-jaar': '2027', 'einde-deel': '09', eigenaar: 'Dirk' });
    await p.wachtTot("window.__map.bestanden['plan.md.concept'].indexOf('| Nazorg |') > 0");
    assert.equal(await melding(p), 'Taak toegevoegd, maar ze past niet bij je filter en staat daarom niet in beeld. Nog niet opgeslagen.');
    assert.match((await p.evalJs(FILTER)).info, / · 1 van 6 getoond · niet opgeslagen$/);
    // een taak die wel past: de gewone melding
    await klik(p, '.tl-taak[data-nr="2"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { toelichting: 'Nieuw' });
    await p.wachtTot("window.__map.bestanden['plan.md.concept'].indexOf('| Nieuw |') > 0");
    assert.equal(await melding(p), 'Taak gewijzigd. Nog niet opgeslagen.');
    // de laatste taak van een eigenaar krijgt een andere eigenaar: die keuze bestaat niet meer, en het filter vervalt
    await klik(p, '.tl-taak[data-nr="2"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { eigenaar: 'Carla' });
    await p.wachtTot("window.__map.bestanden['plan.md.concept'].indexOf('| Anna |') < 0");
    assert.deepEqual(await namen(p), ALLE.concat(['Nazorg']));
    assert.deepEqual([(await p.evalJs(FILTER)).eigenaar, (await p.evalJs(FILTER)).wis, await melding(p)], ['', false, 'Taak gewijzigd. Nog niet opgeslagen.']);
    // een ander project: het filter begint leeg
    await klik(p, '#zoek');
    await typ(p, 'bouw');
    await kies(p, 'filter-status', 'bezig');
    assert.deepEqual(await namen(p), ['Bouw']);
    await klik(p, '.projectknop[data-naam="website.md"]');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
    assert.deepEqual(await p.evalJs(FILTER), { zoek: '', status: '', eigenaar: '', sorteer: '', wis: false, focus: '', info: '3 taken · 2026 – 2027', pijlen: 3, volgorde: false });
    assert.deepEqual(await keuzes(p, 'filter-eigenaar'), ['|Iedereen', '=Anna|Anna', '=Bram|Bram', '-|Zonder eigenaar']);
  });
});

test('sorteren op begin, einde, naam of status: de rijen wisselen van plaats, de pijlen voor de volgorde verdwijnen, slepen kan nog; op papier staat wat je ziet', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': ZOEKPLAN, 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#weergave-maanden');
    await kies(p, 'sorteer', 'begin');
    assert.deepEqual(await namen(p), ['Testen 10', 'Bouw', 'Testen 2', 'Ontwerp website', 'Livegang']);
    assert.deepEqual(await p.evalJs(FILTER), { zoek: '', status: '', eigenaar: '', sorteer: 'begin', wis: false, focus: 'weergave-maanden', info: '4 taken · 1 mijlpaal · 2026 – 2027 · 1 te laat · gesorteerd op begin', pijlen: 0, volgorde: true });
    await kies(p, 'sorteer', 'einde');
    assert.deepEqual(await namen(p), ['Testen 10', 'Testen 2', 'Ontwerp website', 'Bouw', 'Livegang']);
    await kies(p, 'sorteer', 'naam');
    assert.deepEqual(await namen(p), ['Bouw', 'Livegang', 'Ontwerp website', 'Testen 2', 'Testen 10']);
    await kies(p, 'sorteer', 'status');
    assert.deepEqual(await namen(p), ['Testen 10', 'Livegang', 'Bouw', 'Testen 2', 'Ontwerp website']);
    // de rijen staan echt in die volgorde onder elkaar, en elke balk staat nog op haar eigen rij
    assert.deepEqual(await p.evalJs("(function () { let vorig = -1, goed = true; document.querySelectorAll('.tl-rij[data-nr]').forEach(function (r) { const v = r.getBoundingClientRect(), b = r.querySelector('.tl-balk, .tl-ruit').getBoundingClientRect(); if (v.top < vorig || b.top < v.top || b.bottom > v.bottom) goed = false; vorig = v.bottom - 1; }); return goed; })()"), true);
    // slepen terwijl er gesorteerd is: de taak verandert, en de rij verhuist mee naar haar nieuwe plaats
    await kies(p, 'sorteer', 'begin');
    const kolom = await kolomBreedte(p);
    await sleepMuis(p, '.tl-balk[data-nr="1"]', 'midden', kolom * 3);
    await p.wachtTot("'plan.md.concept' in window.__map.bestanden");
    assert.equal(await regel(p, 'plan.md', 'Bouw'), '| Bouw | 2027-04 | 2027-09 | bezig | bram | |');
    assert.deepEqual(await namen(p), ['Testen 10', 'Testen 2', 'Ontwerp website', 'Bouw', 'Livegang']);
    assert.equal(await werk(p, 'plan.md'), ZOEKPLAN.replace('| Bouw | 2027-01 | 2027-06 |', '| Bouw | 2027-04 | 2027-09 |'), 'de regels in het bestand staan in hun eigen volgorde');
    // de sortering blijft bij een ander project (zoals de stijl); het filter niet
    await kies(p, 'filter-status', 'open');
    await klik(p, '.projectknop[data-naam="website.md"]');
    assert.deepEqual([await namen(p), (await p.evalJs(FILTER)).sorteer, (await p.evalJs(FILTER)).status], [['Ontwerp', 'Bouw', 'Livegang'], 'begin', '']);
    await kies(p, 'sorteer', 'naam');
    assert.deepEqual(await namen(p), ['Bouw', 'Livegang', 'Ontwerp']);
    // terug naar de volgorde van het bestand: de pijlen zijn er weer
    await kies(p, 'sorteer', '');
    assert.deepEqual([await namen(p), (await p.evalJs(FILTER)).pijlen, (await p.evalJs(FILTER)).volgorde], [['Ontwerp', 'Bouw', 'Livegang'], 3, false]);
    // op papier: het zoekveld en de keuzelijsten niet, de gefilterde tijdlijn en de regel eronder wel
    await kies(p, 'filter-status', 'klaar');
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    assert.deepEqual([await zichtbaar(p, '#filter'), await zichtbaar(p, '#zoek'), await zichtbaar(p, '#project-info'), await namen(p)], [false, false, true, ['Livegang']]);
    assert.match(await tekst(p, '#project-info'), / · 1 van 3 getoond$/);
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
  });
});

test('zoeken en filteren met fasen, en op telefoonbreedte: de fasen blijven staan, een fase zonder treffer niet; het filter past in beeld', { skip: overslaan }, async function () {
  await metMap({ 'verbouwing.md': FASEN }, async function (p) {
    await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    const koppen = function () { return p.evalJs("Array.from(document.querySelectorAll('.tl-fasenaam')).map(function (e) { return e.textContent + ': ' + e.parentNode.querySelector('.tl-fasetel').textContent; })"); };
    const voor = await koppen();
    assert.equal(voor.length, 3);
    await kies(p, 'filter-eigenaar', '=Anna');
    assert.deepEqual(await koppen(), ['Voorbereiding: 2 van 2 taken']);
    assert.deepEqual(await namen(p), ['Zoeken', 'Contract']);
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-schuif, .tl-pijl').length"), 0);
    // de knop Volgorde (op een aanraakscherm) kan nu niets en staat uit
    assert.deepEqual(await p.evalJs("[getComputedStyle(document.getElementById('knop-volgorde')).display !== 'none', document.getElementById('knop-volgorde').disabled]"), [true, true]);
    // alles past in beeld: het zoekveld over de volle breedte, de drie keuzelijsten ernaast op één rij
    const maten = await p.evalJs("(function () { const m = function (id) { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right), Math.round(b.top)]; }; return { breed: document.documentElement.scrollWidth, zoek: m('zoek'), status: m('filter-status'), eigenaar: m('filter-eigenaar'), sorteer: m('sorteer'), wis: m('knop-filter-wis') }; })()");
    assert.equal(maten.breed, 400, 'de pagina is niet breder dan het scherm');
    ['zoek', 'status', 'eigenaar', 'sorteer', 'wis'].forEach(function (k) { assert.ok(maten[k][0] >= 0 && maten[k][1] <= 400, k + ' past: ' + maten[k]); });
    assert.ok(maten.zoek[1] - maten.zoek[0] > 300, 'het zoekveld is breed: ' + maten.zoek);
    assert.ok(maten.status[2] === maten.eigenaar[2] && maten.eigenaar[2] === maten.sorteer[2] && maten.status[2] > maten.zoek[2], 'de keuzelijsten staan samen op de rij eronder');
    await klik(p, '#knop-filter-wis');
    assert.deepEqual(await koppen(), voor);
    // sorteren binnen de fasen
    await kies(p, 'sorteer', 'naam');
    assert.deepEqual(await namen(p), ['Contract', 'Zoeken', 'Bouwen', 'Los']);
    assert.deepEqual(await koppen(), voor);
  }, 400, 800);
});

/* ---- de jaren kiezen (v12): korter om een deel van dichtbij te zien, ruimer om naar een ander jaar te slepen ---- */
const JARENPLAN = '# Plan\n\n| Taak | Begin | Einde | Status | Na |\n| --- | --- | --- | --- | --- |\n| Vroeg | 2025-03 | 2025-06 | klaar | |\n| Lang | 2025-11 | 2027-02 | bezig | Vroeg |\n| Midden | 2026-04 | 2026-09 | klaar | Lang |\n| Mijlpaal | 2027-Q3 | | gepland | Midden |\n| Laat | 2028-01 | 2028-12 | gepland | Mijlpaal |\n';
const JAREN = "(function () { const k = function (id) { const s = document.getElementById(id); return s.value + '|' + s.options[s.selectedIndex].textContent + '|' + s.options.length; }; return { van: k('periode-van'), tot: k('periode-tot'), jaren: Array.from(document.querySelectorAll('.tl-jaar')).map(function (e) { return e.textContent; }).join(' '), kolommen: document.querySelectorAll('.tl-kolom').length, info: document.getElementById('project-info').textContent, lijnen: document.querySelectorAll('.tl-lijn.tl-stomp').length }; })()";
// waar iets staat binnen zijn spoor: [afstand tot de linkerrand, afstand tot de rechterrand] in px
const inSpoor = function (p, sel) { return p.evalJs('(function () { const e = document.querySelector(' + q(sel) + '), b = e.getBoundingClientRect(), s = e.closest(".tl-spoor").getBoundingClientRect(); return [Math.round(b.left - s.left), Math.round(s.right - b.right)]; })()'); };

test('de jaren kiezen: korter knipt balken af en zet taken buiten beeld aan de rand; Automatisch toont alles weer; per project', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': JARENPLAN, 'website.md': WEBSITE }, async function (p) {
    await klik(p, '#weergave-maanden');
    assert.deepEqual(await p.evalJs(JAREN), { van: '|Automatisch (2025)|15', tot: '|Automatisch (2028)|15', jaren: '2025 2026 2027 2028', kolommen: 48, info: '4 taken · 1 mijlpaal · 2025 – 2028 · 1 waarschuwing', lijnen: 4 });
    // vanaf 2026: Vroeg valt ervoor (alleen haar periode, links), Lang is aan het begin afgeknipt
    await kies(p, 'periode-van', '2026');
    assert.deepEqual(await p.evalJs(JAREN), { van: '2026|2026|15', tot: '|Automatisch (2028)|15', jaren: '2026 2027 2028', kolommen: 36, info: '4 taken · 1 mijlpaal · 2026 – 2028 · 1 waarschuwing · 1 buiten de gekozen jaren', lijnen: 3 });
    assert.equal(await tekst(p, '.tl-rij[data-nr="0"] .tl-buiten'), '‹ mrt – jun 2025');
    assert.ok((await inSpoor(p, '.tl-rij[data-nr="0"] .tl-buiten'))[0] < 16, 'de periode van een eerdere taak staat links in het spoor');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-rij[data-nr=\"0\"] .tl-balk').length"), 0);
    assert.deepEqual(await p.evalJs("(function () { const b = document.querySelector('.tl-balk[data-nr=\"1\"]'), c = getComputedStyle(b); return [b.className, c.borderLeftStyle, c.borderTopLeftRadius, c.borderRightStyle, c.borderTopRightRadius]; })()"), ['tl-balk status-bezig knip-begin', 'dashed', '0px', 'solid', '5px']);
    assert.equal((await inSpoor(p, '.tl-balk[data-nr="1"]'))[0], 2, 'de afgeknipte balk begint aan de rand');
    // alleen 2026: ook de mijlpaal en Laat vallen erbuiten (rechts); er lopen geen lijnen meer van of naar buiten
    await kies(p, 'periode-tot', '2026');
    assert.deepEqual(await p.evalJs(JAREN), { van: '2026|2026|15', tot: '2026|2026|15', jaren: '2026', kolommen: 12, info: '4 taken · 1 mijlpaal · 2026 · 1 waarschuwing · 3 buiten de gekozen jaren', lijnen: 0 });
    assert.equal(await tekst(p, '.tl-rij[data-nr="4"] .tl-buiten'), 'jan – dec 2028 ›');
    assert.ok((await inSpoor(p, '.tl-rij[data-nr="4"] .tl-buiten'))[1] < 16, 'de periode van een latere taak staat rechts in het spoor');
    assert.equal(await p.evalJs("document.querySelectorAll('.tl-ruit').length"), 0);
    assert.equal(await p.evalJs("document.querySelector('.tl-balk[data-nr=\"1\"]').className"), 'tl-balk status-bezig knip-begin knip-einde');
    assert.deepEqual(await inSpoor(p, '.tl-balk[data-nr="1"]'), [2, 2]);
    // Midden (apr – sep 2026) staat precies op haar kolommen
    const kolom = await kolomBreedte(p), midden = await inSpoor(p, '.tl-balk[data-nr="2"]');
    bijna(midden[0], kolom * 3 + 2, 1, 'het begin van Midden');
    bijna(midden[1], kolom * 3 + 2, 1, 'het einde van Midden');
    assert.deepEqual(await namen(p), ['Vroeg', 'Lang', 'Midden', 'Mijlpaal', 'Laat'], 'elke taak houdt haar rij');
    // een balk die aan beide kanten is afgeknipt, versleep je niet: er verandert niets
    await sleepMuis(p, '.tl-balk[data-nr="1"]', 'midden', kolom * 2);
    assert.deepEqual([await werk(p, 'plan.md'), await open(p, 'taakvenster')], [null, false]);
    // het zoekveld en het filter werken er gewoon naast
    await kies(p, 'filter-status', 'gepland');
    assert.deepEqual([await namen(p), (await p.evalJs(JAREN)).info], [['Mijlpaal', 'Laat'], '4 taken · 1 mijlpaal · 2026 · 1 waarschuwing · 3 buiten de gekozen jaren · 2 van 5 getoond']);
    await klik(p, '#knop-filter-wis');
    assert.equal((await p.evalJs(JAREN)).van, '2026|2026|15', 'Filter wissen laat de jaren staan');
    // een ander project heeft zijn eigen jaren; terug bij dit project staat de keuze er nog
    await klik(p, '.projectknop[data-naam="website.md"]');
    assert.deepEqual([(await p.evalJs(JAREN)).van, (await p.evalJs(JAREN)).jaren], ['|Automatisch (2026)|13', '2026 2027']);
    await klik(p, '.projectknop[data-naam="plan.md"]');
    assert.deepEqual([(await p.evalJs(JAREN)).van, (await p.evalJs(JAREN)).tot, (await p.evalJs(JAREN)).jaren], ['2026|2026|15', '2026|2026|15', '2026']);
    // het laatste jaar voor het eerste kiezen kan niet: het eerste jaar wint
    await kies(p, 'periode-tot', '2022');
    assert.deepEqual([(await p.evalJs(JAREN)).van, (await p.evalJs(JAREN)).tot, (await p.evalJs(JAREN)).jaren], ['2026|2026|15', '2026|2026|15', '2026']);
    // op papier: de keuzelijsten niet, de gekozen jaren wel
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    assert.deepEqual([await zichtbaar(p, '#periode-van'), (await p.evalJs(JAREN)).jaren, await zichtbaar(p, '.tl-rij[data-nr="4"] .tl-buiten')], [false, '2026', true]);
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
    // Automatisch: alles weer
    await kies(p, 'periode-van', '');
    await kies(p, 'periode-tot', '');
    // (sinds v17 blijft Maanden bij dit project, ook na het wisselen van project: vier jaar is 48 kolommen)
    assert.deepEqual(await p.evalJs(JAREN), { van: '|Automatisch (2025)|15', tot: '|Automatisch (2028)|15', jaren: '2025 2026 2027 2028', kolommen: 48, info: '4 taken · 1 mijlpaal · 2025 – 2028 · 1 waarschuwing', lijnen: 4 });
    assert.deepEqual(await p.evalJs('[' + ZONDER_INST + '.length, Object.keys(window.__map.bestanden).sort().join(" ")]'), [0, 'plan.md ' + INST + ' website.md'], 'de jaren kiezen schrijft geen project');
  });
});

test('ruimere jaren: een taak naar een later jaar slepen, en het zichtbare einde van een afgeknipte balk verzetten', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': JARENPLAN }, async function (p) {
    // tot en met 2030: zes jaren, dus kwartalen; Laat (2028) vier kwartalen verder is 2029
    await kies(p, 'periode-tot', '2030');
    assert.deepEqual([(await p.evalJs(JAREN)).jaren, (await p.evalJs(JAREN)).tot, await p.evalJs("document.getElementById('weergave-kwartalen').getAttribute('aria-pressed')")], ['2025 2026 2027 2028 2029 2030', '2030|2030|15', 'true']);
    let kolom = await kolomBreedte(p);
    await p.evalJs("document.querySelector('.tl-balk[data-nr=\"4\"]').scrollIntoView({ block: 'nearest', inline: 'center' }); 0");
    await sleepMuis(p, '.tl-balk[data-nr="4"]', 'midden', kolom * 4);
    await p.wachtTot("'plan.md.concept' in window.__map.bestanden");
    assert.equal(await regel(p, 'plan.md', 'Laat'), '| Laat | 2029-01 | 2029-12 | gepland | Mijlpaal |');
    // de taken lopen nu tot en met 2029: Automatisch zou dat jaar tonen; de keuze 2030 blijft staan
    assert.deepEqual([(await p.evalJs(JAREN)).jaren, (await p.evalJs(JAREN)).tot], ['2025 2026 2027 2028 2029 2030', '2030|2030|16']);
    // vanaf 2026 tot en met 2027, in maanden: van Lang (nov 2025 – feb 2027) is het begin afgeknipt; het einde kan een maand verder
    await kies(p, 'periode-van', '2026');
    await kies(p, 'periode-tot', '2027');
    await klik(p, '#weergave-maanden');
    kolom = await kolomBreedte(p);
    await sleepMuis(p, '.tl-balk[data-nr="1"]', 'einde', kolom);
    await p.wachtTot("window.__map.bestanden['plan.md.concept'].indexOf('| Lang | 2025-11 | 2027-03 |') > 0");
    assert.equal(await melding(p), 'Einde verzet. Nog niet opgeslagen.');
    assert.equal(await p.evalJs("document.querySelector('.tl-balk[data-nr=\"1\"]').className"), 'tl-balk status-bezig knip-begin');
    // het afgeknipte begin vastpakken doet niets
    const zo = await werk(p, 'plan.md');
    await sleepMuis(p, '.tl-balk[data-nr="1"]', 'begin', kolom * 2);
    assert.deepEqual([await werk(p, 'plan.md'), await open(p, 'taakvenster')], [zo, false]);
    // ongedaan maken zet het einde terug; de gekozen jaren blijven
    await klik(p, '#knop-ongedaan');
    await p.wachtTot("window.__map.bestanden['plan.md.concept'].indexOf('| Lang | 2025-11 | 2027-02 |') > 0");
    assert.equal((await p.evalJs(JAREN)).jaren, '2026 2027');
  });
});

test('de jaren kiezen op telefoonbreedte: de keuzelijsten passen in beeld', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': JARENPLAN }, async function (p) {
    const maten = await p.evalJs("(function () { const m = function (id) { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right), Math.round(b.top)]; }; return { breed: document.documentElement.scrollWidth, van: m('periode-van'), tot: m('periode-tot'), sorteer: m('sorteer') }; })()");
    assert.equal(maten.breed, 400);
    assert.ok(maten.van[0] >= 0 && maten.tot[1] <= 400 && maten.van[1] <= maten.tot[0], 'de twee jaren staan naast elkaar in beeld: ' + JSON.stringify(maten));
    assert.ok(maten.van[2] === maten.tot[2] && maten.van[2] > maten.sorteer[2], 'op een eigen rij onder het filter');
    await kies(p, 'periode-van', '2028');
    assert.deepEqual([(await p.evalJs(JAREN)).jaren, await p.evalJs('document.documentElement.scrollWidth')], ['2028', 400]);
    assert.equal(await tekst(p, '.tl-rij[data-nr="0"] .tl-buiten'), '‹ mrt – jun 2025');
  }, 400, 800);
});

/* ---- de lijst (v13): dezelfde taken als de tijdlijn, als tabel ---- */
// de rijen van de tabel: per rij de tekst van elke cel; de kop van een fase begint met '#'
const LIJST = "Array.from(document.querySelectorAll('#tijdlijn table.lijst tbody tr')).map(function (tr) { return (tr.classList.contains('lijst-fase') ? '# ' : '') + Array.from(tr.children).map(function (c) { return c.textContent.trim(); }).join(' ; '); })";
const BEELD = "(function () { const z = function (sel) { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0; }; return { beeld: document.body.dataset.beeld, knoppen: document.getElementById('beeld-tijdlijn').getAttribute('aria-pressed') + ' ' + document.getElementById('beeld-lijst').getAttribute('aria-pressed'), tabel: z('#tijdlijn table.lijst'), balken: document.querySelectorAll('.tl-balk, .tl-ruit').length, weergave: z('#weergave-maanden'), jaren: z('#periode-van'), legenda: z('.legenda'), zoek: z('#zoek'), sorteer: z('#sorteer') }; })()";

test('de lijst: Tijdlijn en Lijst wisselen het beeld; in de lijst wijzig je een taak met een klik op haar naam, en het filter geldt er ook', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': ZOEKPLAN, 'verbouwing.md': FASEN }, async function (p) {
    assert.deepEqual(await p.evalJs(BEELD), { beeld: 'tijdlijn', knoppen: 'true false', tabel: false, balken: 5, weergave: true, jaren: true, legenda: true, zoek: true, sorteer: true });
    await klik(p, '#beeld-lijst');
    assert.deepEqual(await p.evalJs(BEELD), { beeld: 'lijst', knoppen: 'false true', tabel: true, balken: 0, weergave: false, jaren: false, legenda: false, zoek: true, sorteer: true });
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.lijst thead th')).map(function (e) { return e.textContent; })"), ['Taak', 'Begin', 'Einde', 'Status', 'Eigenaar', 'Toelichting']);
    assert.deepEqual(await p.evalJs(LIJST), ['Ontwerp website ; mrt 2027 ; mei 2027 ; Klaar ; Anna ; Eerste schetsen', 'Bouw ; jan 2027 ; jun 2027 ; Bezig ; bram ; ', 'Testen 10 ; aug 2026 ; sep 2026 ; GeplandTe laat ; Anna ; Met de website van Bram', 'Testen 2 ; feb 2027 ; feb 2027 ; Vertraagd ;  ; ', 'Livegang ; jul 2027 ; Mijlpaal ; Gepland ; Étienne ; ']);
    // de tabel vult de kaart, en de kolommen staan naast elkaar in de volgorde van de kop
    const maten = await p.evalJs("(function () { const t = document.querySelector('.lijst').getBoundingClientRect(), k = document.getElementById('tijdlijn').getBoundingClientRect(), c = Array.from(document.querySelectorAll('.lijst tbody tr:first-child td')).map(function (e) { return Math.round(e.getBoundingClientRect().left); }); return { tabel: Math.round(t.width), kaart: Math.round(k.width), cellen: c, breed: document.documentElement.scrollWidth }; })()");
    assert.ok(maten.kaart - maten.tabel <= 2 && maten.breed === 1280, JSON.stringify(maten));
    assert.deepEqual(maten.cellen.slice().sort(function (a, b) { return a - b; }), maten.cellen);
    // de kleuren van de statussen zijn die van de tijdlijn
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.lijst .status')).map(function (e) { return getComputedStyle(e).backgroundColor; }).filter(function (k, i, a) { return a.indexOf(k) === i; }).length"), 4);
    // een klik op de naam opent het taakvenster; na bewaren staat de wijziging in de lijst
    await klik(p, '.lijst .tl-taak[data-nr="1"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value"), 'Bouw');
    await vulTaak(p, { naam: 'Bouwen', toelichting: 'Met <b> en &' });
    await p.wachtTot("'plan.md.concept' in window.__map.bestanden");
    assert.equal((await p.evalJs(LIJST))[1], 'Bouwen ; jan 2027 ; jun 2027 ; Bezig ; bram ; Met <b> en &');
    assert.equal(await p.evalJs("document.querySelectorAll('.lijst b').length"), 0, 'tekst van de gebruiker wordt geen opmaak');
    assert.equal(await melding(p), 'Taak gewijzigd. Nog niet opgeslagen.');
    // ongedaan maken, zoeken en sorteren werken in de lijst
    await klik(p, '#knop-ongedaan');
    assert.equal((await p.evalJs(LIJST))[1], 'Bouw ; jan 2027 ; jun 2027 ; Bezig ; bram ; ');
    await kies(p, 'sorteer', 'begin');
    assert.deepEqual((await p.evalJs(LIJST)).map(function (r) { return r.split(' ; ')[0]; }), ['Testen 10', 'Bouw', 'Testen 2', 'Ontwerp website', 'Livegang']);
    await klik(p, '#zoek');
    await typ(p, 'test');
    assert.deepEqual((await p.evalJs(LIJST)).map(function (r) { return r.split(' ; ')[0]; }), ['Testen 10', 'Testen 2']);
    await typ(p, 'xyz');
    assert.deepEqual([await p.evalJs(LIJST), await tekst(p, '.tl-leeg')], [[], 'Geen enkele taak past bij wat je zoekt. Filter wissen']);
    await klik(p, '.tl-leeg [data-act="filter-wis"]');
    assert.equal((await p.evalJs(LIJST)).length, 5);
    await kies(p, 'sorteer', '');
    // een taak toevoegen vanuit de lijst
    await klik(p, '#knop-taak-nieuw');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { naam: 'Nazorg', 'begin-jaar': '2027', 'begin-deel': '08', 'einde-jaar': '2027', 'einde-deel': 'Q4', na: 'Livegang' });
    await p.wachtTot("window.__map.bestanden['plan.md.concept'].indexOf('| Nazorg |') > 0");
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.lijst thead th')).map(function (e) { return e.textContent; })"), ['Taak', 'Begin', 'Einde', 'Status', 'Eigenaar', 'Komt na', 'Toelichting'], 'met een voorganger komt de kolom Komt na erbij');
    assert.equal((await p.evalJs(LIJST))[5], 'Nazorg ; aug 2027 ; Q4 2027 ; Gepland ;  ; Livegang ; ');
    // een ander project: de lijst blijft; fasen zijn tussenkoppen die in- en uitklappen
    await klik(p, '.projectknop[data-naam="verbouwing.md"]');
    assert.equal((await p.evalJs(BEELD)).beeld, 'lijst');
    assert.deepEqual((await p.evalJs(LIJST)).map(function (r) { return r.split(' ; ')[0]; }), ['# Voorbereidingjan – mrt 20272 taken', 'Zoeken', 'Contract', '# Uitvoeringapr – sep 20271 taak', 'Bouwen', '# Zonder fasemrt 20271 taak', 'Los']);
    await klik(p, '.lijst [data-act="fase-klap"][data-fase="Voorbereiding"]');
    assert.deepEqual((await p.evalJs(LIJST)).map(function (r) { return r.split(' ; ')[0]; }), ['# Voorbereidingjan – mrt 20272 taken', '# Uitvoeringapr – sep 20271 taak', 'Bouwen', '# Zonder fasemrt 20271 taak', 'Los']);
    assert.equal(await p.evalJs("document.querySelector('.lijst [data-fase=\"Voorbereiding\"]').getAttribute('aria-expanded')"), 'false');
    // terug naar de tijdlijn: de fase is daar ook ingeklapt, en alles van de tijdlijn staat er weer
    await klik(p, '#beeld-tijdlijn');
    assert.deepEqual(await p.evalJs(BEELD), { beeld: 'tijdlijn', knoppen: 'true false', tabel: false, balken: 2, weergave: true, jaren: true, legenda: true, zoek: true, sorteer: true });
    assert.deepEqual(await namen(p), ['Bouwen', 'Los']);
    assert.deepEqual(await p.evalJs(ZONDER_INST + '.filter(function (n) { return n !== "plan.md.concept"; })'), [], 'wisselen van beeld schrijft geen project');
  });
});

test('de lijst in het donker, in Compact, op papier en op telefoonbreedte', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': ZOEKPLAN }, async function (p) {
    await klik(p, '#beeld-lijst');
    const stand = function () { return p.evalJs("(function () { const c = function (sel, k) { return getComputedStyle(document.querySelector(sel))[k]; }; return { tekst: c('.lijst td', 'fontSize'), kop: c('.lijst thead th', 'fontSize'), vlak: c('#tijdlijn', 'backgroundColor'), letter: c('.lijst .tl-taak', 'color'), laat: document.querySelector('.lijst .tl-laat').getClientRects().length > 0, rij: Math.round(document.querySelector('.lijst tbody tr').getBoundingClientRect().height) }; })()"); };
    const donker = await stand();
    assert.deepEqual([donker.tekst, donker.kop, donker.laat], ['14px', '12px', true]);
    const rgb = function (k) { return k.match(/\d+/g).slice(0, 3).map(Number); };
    assert.ok(rgb(donker.vlak).every(function (x) { return x < 60; }) && rgb(donker.letter).every(function (x) { return x > 180; }), 'donker vlak, lichte letters: ' + donker.vlak + ' ' + donker.letter);
    // Compact: kleinere letters en lagere rijen; Te laat blijft staan (in de tijdlijn is het daar een ring om de stip)
    await kiesStijl(p, 'compact');
    const compact = await stand();
    assert.deepEqual([compact.tekst, compact.kop, compact.laat], ['12px', '11px', true]);
    assert.ok(compact.rij < donker.rij, 'de rijen zijn lager: ' + compact.rij + ' tegenover ' + donker.rij);
    await kiesStijl(p, 'standaard');
    // op papier: de tabel, zonder knoppen en zonder het filter; licht, ook vanaf een donker scherm
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    const papier = await stand();
    assert.deepEqual([await zichtbaar(p, '.lijst'), await zichtbaar(p, '#beeld-lijst'), await zichtbaar(p, '#zoek'), await zichtbaar(p, '#project-titel')], [true, false, false, true]);
    assert.ok(rgb(papier.letter).every(function (x) { return x < 80; }), 'donkere letters op papier: ' + papier.letter);
    assert.equal(await p.evalJs("(function () { const r = document.getElementById('tijdlijn'); return r.scrollWidth <= r.clientWidth + 1; })()"), true, 'op papier is de tabel niet afgekapt');
    await p.cdp('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  }, 1280, 800, { donker: true });
  await metMap({ 'plan.md': ZOEKPLAN }, async function (p) {
    await klik(p, '#beeld-lijst');
    // op een telefoon: de pagina wordt niet breder dan het scherm; de tabel schuif je binnen haar kaart
    const m = await p.evalJs("(function () { const r = document.getElementById('tijdlijn'), k = function (id) { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; }; return { breed: document.documentElement.scrollWidth, kaart: r.clientWidth, tabel: r.scrollWidth, tijdlijn: k('beeld-tijdlijn'), lijst: k('beeld-lijst'), rijen: document.querySelectorAll('.lijst tbody tr').length }; })()");
    assert.equal(m.breed, 400);
    assert.ok(m.tabel > m.kaart && m.kaart <= 400, 'de tabel is breder dan haar kaart en schuift daarbinnen: ' + JSON.stringify(m));
    assert.ok(m.tijdlijn[0] >= 0 && m.lijst[1] <= 400 && m.rijen === 5, JSON.stringify(m));
    await klik(p, '.lijst .tl-taak[data-nr="0"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
  }, 400, 800);
});

/* ---- het project zelf (v15): hernoemen, een kopie maken en verwijderen ---- */
const inMap = function (p) { return p.evalJs('Object.keys(window.__map.bestanden).sort()'); };
async function beheer(p) {
  await klik(p, '#knop-project');
  await p.wachtTot("document.getElementById('beheervenster').open");
}
const hernoemNaar = function (p, naam) { return p.evalJs('(function () { document.getElementById("beheer-naam").value = ' + q(naam) + '; return 0; })()').then(function () { return klik(p, '#beheervenster button[type="submit"]'); }); };

test('het project hernoemen: het potlood naast de naam, Bewaren; ongedaan te maken, en pas na Opslaan in het bestand, dat zijn naam houdt', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    await klik(p, '#projecten [data-naam="website.md"]');
    // het potlood staat naast de naam, op dezelfde regel
    const plek = await p.evalJs("(function () { const t = document.getElementById('project-titel').getBoundingClientRect(), k = document.getElementById('knop-project').getBoundingClientRect(); return [t.right, k.left, (t.top + t.bottom) / 2, (k.top + k.bottom) / 2, k.width, k.height]; })()");
    assert.ok(plek[1] >= plek[0] && plek[1] - plek[0] <= 12, 'direct na de naam: ' + plek);
    bijna(plek[2], plek[3], 1.5, 'op de regel van de naam');
    assert.equal(await p.evalJs("document.getElementById('knop-project').getAttribute('aria-label')"), 'Project hernoemen, kopiëren of verwijderen');
    await beheer(p);
    assert.deepEqual(await p.evalJs("[document.getElementById('beheer-naam').value, document.activeElement.id, document.getElementById('beheer-uitleg').textContent]"), ['Website vernieuwen', 'beheer-naam', 'De naam van het bestand blijft website.md. De nieuwe naam staat pas in het bestand als je opslaat.']);
    // zonder naam gaat het niet
    await hernoemNaar(p, '   ');
    assert.equal(await tekst(p, '#beheer-fout'), 'Geef het project een naam.');
    assert.equal(await open(p, 'beheervenster'), true);
    await hernoemNaar(p, '  Website   2027 ');
    await p.wachtTot("!document.getElementById('beheervenster').open");
    assert.equal(await tekst(p, '#project-titel'), 'Website 2027');
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen', 'Website 2027● *']);
    assert.equal(await melding(p), 'Project hernoemd. Nog niet opgeslagen.');
    assert.equal(await p.evalJs('document.title'), '● Website 2027 – Timeline');
    // het bestand is nog niet veranderd; het niet-opgeslagen werk staat in de reservekopie
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    await p.wachtTot("'website.md.concept' in window.__map.bestanden");
    assert.equal(await bestand(p, 'website.md.concept'), WEBSITE.replace('# Website vernieuwen', '# Website 2027'));
    // ongedaan maken en opnieuw
    assert.equal(await p.evalJs("document.getElementById('knop-ongedaan').title"), 'Ongedaan maken: project hernoemd (Ctrl+Z)');
    await klik(p, '#knop-ongedaan');
    assert.equal(await tekst(p, '#project-titel'), 'Website vernieuwen');
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    await klik(p, '#knop-opnieuw');
    assert.equal(await tekst(p, '#project-titel'), 'Website 2027');
    // opslaan: alleen de regel met de naam is anders, en er komt geen bestand bij
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in website.md.'");
    assert.equal(await bestand(p, 'website.md'), WEBSITE.replace('# Website vernieuwen', '# Website 2027'));
    await p.wachtTot("!('website.md.concept' in window.__map.bestanden)");
    assert.deepEqual(await inMap(p), ['kantoor.md', 'website.md']);
    // dezelfde naam bewaren is geen wijziging; Escape sluit het venster zonder iets te doen
    await beheer(p);
    await hernoemNaar(p, 'Website 2027');
    await p.wachtTot("!document.getElementById('beheervenster').open");
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    await beheer(p);
    await p.evalJs("document.getElementById('beheer-naam').value = 'Iets anders'; 0");
    await escape(p);
    await p.wachtTot("!document.getElementById('beheervenster').open");
    assert.equal(await tekst(p, '#project-titel'), 'Website 2027');
    assert.deepEqual(await p.evalJs('window.__geschreven.filter(function (n) { return n === "website.md"; }).length'), 1);
  });
});

test('een kopie maken: een tweede project in een eigen bestand, met de taken zoals je ze nu ziet', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    await klik(p, '#projecten [data-naam="website.md"]');
    // eerst een wijziging die nog niet is opgeslagen: de kopie krijgt haar ook
    await klik(p, '#knop-taak-nieuw');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { naam: 'Nazorg', 'begin-deel': '08', 'begin-jaar': '2027', 'einde-deel': '09', 'einde-jaar': '2027' });
    await p.wachtTot("!document.getElementById('taakvenster').open");
    const werkversie = await p.evalJs("window.__map.bestanden['website.md.concept']") || await (async function () { await p.wachtTot("'website.md.concept' in window.__map.bestanden"); return bestand(p, 'website.md.concept'); })();
    await beheer(p);
    await klik(p, '#knop-project-kopie');
    await p.wachtTot("!document.getElementById('beheervenster').open && document.getElementById('project-titel').textContent === 'Website vernieuwen (kopie)'");
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen', 'Website vernieuwen (kopie) *', 'Website vernieuwen●']);
    assert.equal(await melding(p), 'Kopie gemaakt: ‘Website vernieuwen (kopie)’, in website-vernieuwen-kopie.md.');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang', 'Nazorg']);
    // de kopie staat meteen in haar bestand en heeft dus niets op te slaan; het origineel is niet aangeraakt
    assert.equal(await bestand(p, 'website-vernieuwen-kopie.md'), werkversie.replace('# Website vernieuwen', '# Website vernieuwen (kopie)'));
    assert.equal(await bestand(p, 'website.md'), WEBSITE);
    assert.equal(await bestand(p, 'website.md.concept'), werkversie);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    assert.equal(await p.evalJs("document.getElementById('knop-ongedaan').disabled"), true, 'de kopie begint zonder geschiedenis');
    // nog een kopie van het origineel: een volgnummer in de naam en in het bestand
    await klik(p, '#projecten [data-naam="website.md"]');
    await beheer(p);
    await klik(p, '#knop-project-kopie');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Website vernieuwen (kopie 2)'");
    assert.deepEqual(await inMap(p), ['kantoor.md', 'website-vernieuwen-kopie-2.md', 'website-vernieuwen-kopie.md', 'website.md', 'website.md.concept']);
    // lukt het schrijven niet, dan blijft het venster open met de reden en komt er geen project bij
    await p.evalJs("window.__schrijfFout = { 'kantoor-verhuizen-kopie.md': true }; 0");
    await klik(p, '#projecten [data-naam="kantoor.md"]');
    await beheer(p);
    await klik(p, '#knop-project-kopie');
    await p.wachtTot("document.getElementById('beheer-fout').textContent !== ''");
    assert.equal(await tekst(p, '#beheer-fout'), 'De kopie kon niet worden gemaakt. Controleer of je in deze map mag schrijven.');
    assert.equal(await open(p, 'beheervenster'), true);
    assert.equal((await projecten(p)).length, 4);
    assert.equal(await bestand(p, 'kantoor-verhuizen-kopie.md'), null, 'er blijft geen leeg bestand achter');
    await p.evalJs('window.__schrijfFout = {}; 0');
    await klik(p, '#knop-project-kopie');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Kantoor verhuizen (kopie)'");
    assert.equal(await bestand(p, 'kantoor-verhuizen-kopie.md'), KANTOOR.replace('# Kantoor verhuizen', '# Kantoor verhuizen (kopie)'));
  });
});

test('een project verwijderen: eerst een vraag met Annuleren voorop; het bestand krijgt .verwijderd en is terug te halen', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR, 'website.md.verwijderd': 'eerder verwijderd\n' }, async function (p) {
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Website vernieuwen'], 'een verwijderd project staat niet in de lijst');
    await klik(p, '#projecten [data-naam="website.md"]');
    await beheer(p);
    assert.match(await p.evalJs("document.getElementById('knop-project-verwijder').className"), /\bgevaar\b/);
    await klik(p, '#knop-project-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await open(p, 'beheervenster'), false);
    assert.equal(await tekst(p, '#vraag-kop'), 'Project verwijderen?');
    // er stond al een verwijderd bestand met die naam: dat blijft, het nieuwe krijgt een volgnummer
    assert.equal(await tekst(p, '#vraag-uitleg'), '‘Website vernieuwen’ gaat uit de lijst. Het bestand blijft in je map staan als website.md.verwijderd-2; haal .verwijderd van de naam af om het project terug te halen.');
    assert.deepEqual(await p.evalJs("[document.activeElement.id, Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + (b.classList.contains('gevaar') ? '!' : ''); }).join(' ')]"), ['vraag-annuleer', 'Annuleren Verwijderen!']);
    // Escape is Annuleren: er gebeurt niets
    await escape(p);
    await p.wachtTot("!document.getElementById('vraag').open");
    assert.deepEqual(await inMap(p), ['kantoor.md', 'website.md', 'website.md.verwijderd']);
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen', 'Website vernieuwen *']);
    // nu echt
    await beheer(p);
    await klik(p, '#knop-project-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Kantoor verhuizen'");
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *']);
    assert.equal(await melding(p), '‘Website vernieuwen’ is verwijderd. Het bestand heet nu website.md.verwijderd-2.');
    assert.deepEqual(await inMap(p), ['kantoor.md', 'website.md.verwijderd', 'website.md.verwijderd-2']);
    assert.equal(await bestand(p, 'website.md.verwijderd-2'), WEBSITE, 'het bestand is letterlijk hetzelfde');
    assert.equal(await bestand(p, 'website.md.verwijderd'), 'eerder verwijderd\n');
    // een project met werk dat niet is opgeslagen: de vraag zegt dat het verloren gaat; het bestand houdt de opgeslagen versie
    await klik(p, '#knop-taak-nieuw');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { naam: 'Inrichten', 'begin-deel': '01', 'begin-jaar': '2027', 'einde-deel': '02', 'einde-jaar': '2027' });
    await p.wachtTot("'kantoor.md.concept' in window.__map.bestanden");
    await beheer(p);
    await klik(p, '#knop-project-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.match(await tekst(p, '#vraag-uitleg'), /als kantoor\.md\.verwijderd; .* De wijzigingen die je nog niet hebt opgeslagen, gaan verloren\.$/);
    await klik(p, '#vraag-weg');
    await p.wachtTot("!document.getElementById('geen-project').hidden");
    assert.deepEqual(await projecten(p), []);
    assert.deepEqual(await inMap(p), ['kantoor.md.verwijderd', 'website.md.verwijderd', 'website.md.verwijderd-2']);
    assert.equal(await bestand(p, 'kantoor.md.verwijderd'), KANTOOR);
    assert.equal(await zichtbaar(p, '#project'), false);
    assert.equal(await p.evalJs("(function () { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()"), false, 'er is geen niet-opgeslagen werk meer');
    // terughalen: .verwijderd van de naam af (buiten de pagina) en de map opnieuw kiezen
    await p.evalJs("(function () { const b = window.__map.bestanden; b['website.md'] = b['website.md.verwijderd-2']; delete b['website.md.verwijderd-2']; return 0; })()");
    await klik(p, '#zijbalk [data-act="map-kies"]');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Website vernieuwen'");
    assert.deepEqual(await projecten(p), ['Website vernieuwen *']);
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Livegang']);
  });
});

test('verwijderen dat niet lukt laat alles staan: van buitenaf gewijzigd, niet weg te halen; en een bestand dat al weg is', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR, 'plan.md': '# Plan\n' }, async function (p) {
    const verwijder = async function () { await beheer(p); await klik(p, '#knop-project-verwijder'); await antwoord(p, 'weg'); };
    // buiten de pagina gewijzigd: niet verwijderen
    await klik(p, '#projecten [data-naam="website.md"]');
    await p.evalJs("window.__map.zetVanBuiten('website.md', '# Website van buiten\\n'); 0");
    await verwijder();
    await p.wachtTot("document.getElementById('melding').classList.contains('fout')");
    assert.equal(await melding(p), 'website.md is buiten de pagina gewijzigd en is daarom niet verwijderd.');
    assert.deepEqual(await inMap(p), ['kantoor.md', 'plan.md', 'website.md']);
    assert.equal(await bestand(p, 'website.md'), '# Website van buiten\n');
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen', 'Plan', 'Website vernieuwen *']);
    // het oude bestand is niet weg te halen: de kopie gaat weer weg, het project blijft
    await klik(p, '#projecten [data-naam="kantoor.md"]');
    await p.evalJs("window.__verwijderFout = { 'kantoor.md': true }; 0");
    await verwijder();
    await p.wachtTot("document.getElementById('melding').classList.contains('fout')");
    assert.equal(await melding(p), 'Verwijderen is niet gelukt. Het project staat er nog. Controleer of je in deze map mag schrijven.');
    assert.deepEqual(await inMap(p), ['kantoor.md', 'plan.md', 'website.md']);
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Plan', 'Website vernieuwen']);
    // daarna werkt de pagina gewoon door: een taak toevoegen en opslaan
    await p.evalJs('window.__verwijderFout = {}; 0');
    await klik(p, '#knop-taak-nieuw');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vulTaak(p, { naam: 'Inrichten', 'begin-deel': '01', 'begin-jaar': '2027', 'einde-deel': '02', 'einde-jaar': '2027' });
    await p.wachtTot("!document.getElementById('taakvenster').open");
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in kantoor.md.'");
    // het bestand is buiten de pagina al weggehaald: het project gaat uit de lijst, en er komt niets bij in de map
    await klik(p, '#projecten [data-naam="plan.md"]');
    await p.evalJs("delete window.__map.bestanden['plan.md']; 0");
    await verwijder();
    await p.wachtTot("document.getElementById('melding').textContent.indexOf('bestond al niet meer') > 0");
    assert.equal(await melding(p), '‘Plan’ is uit de lijst gehaald; het bestand plan.md bestond al niet meer.');
    assert.deepEqual(await inMap(p), ['kantoor.md', 'website.md']);
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Website vernieuwen']);
  });
});

test('het potlood van het project: niet in Presentatie en niet op papier; in Compact en op telefoonbreedte past het naast de naam', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    const maat = function () { return p.evalJs("(function () { const t = document.querySelector('.titelrij').getBoundingClientRect(), h = document.getElementById('project-titel').getBoundingClientRect(); return [Math.round(t.height * 10) / 10, Math.round(h.height * 10) / 10]; })()"); };
    // het potlood maakt de regel van de naam niet hoger
    let m = await maat();
    assert.equal(m[0], m[1], 'Standaard: ' + m);
    await kiesStijl(p, 'compact');
    m = await maat();
    assert.equal(m[0], m[1], 'Compact: ' + m);
    assert.equal(await zichtbaar(p, '#knop-project'), true);
    await kiesStijl(p, 'presentatie');
    assert.equal(await zichtbaar(p, '#knop-project'), false);
    await kiesStijl(p, 'standaard');
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print' });
    assert.equal(await zichtbaar(p, '#knop-project'), false);
    await p.cdp('Emulation.setEmulatedMedia', { media: '' });
    assert.equal(await zichtbaar(p, '#knop-project'), true);
  });
  await metMap({ 'lang.md': '# Een project met een heel lange naam die op een telefoon niet op één regel past\n' }, async function (p) {
    const r = await p.evalJs("(function () { const k = document.getElementById('knop-project').getBoundingClientRect(); return [k.left, k.right, document.documentElement.scrollWidth - window.innerWidth]; })()");
    assert.ok(r[0] >= 0 && r[1] <= 400 && r[2] <= 0, 'het potlood blijft in beeld en de pagina schuift niet opzij: ' + r);
    await beheer(p);
    const v = await p.evalJs("(function () { const d = document.getElementById('beheervenster').getBoundingClientRect(); return [d.left, d.right].concat(Array.from(document.querySelectorAll('#beheervenster button')).map(function (b) { const x = b.getBoundingClientRect(); return x.left >= d.left && x.right <= d.right; })); })()");
    assert.ok(v[0] >= 0 && v[1] <= 400, 'het venster past: ' + v);
    assert.deepEqual(v.slice(2), [true, true, true, true], 'alle vier de knoppen staan in het venster');
  }, 400, 800);
});

/* ---- wijzigingen van buitenaf (v16): de pagina leest de map regelmatig opnieuw ---- */
// In een test loopt de timer van de pagina niet vanzelf (zie TIMER in tests/hulp/browser.js): de test laat één ronde lopen
// en wacht tot elk van de bestanden (aantal: de projecten die de pagina kent plus de nieuwe .md-bestanden) is opgevraagd.
// Wat de ronde daarna doet, gebeurt direct na het lezen. Ook een bestand dat weg is of niet te lezen, wordt opgevraagd.
async function ronde(p, aantal) {
  await p.evalJs('window.__nepLog = []; window.__tik()');
  await p.wachtTot('(function () { const zien = {}; window.__nepLog.forEach(function (x) { if (x.moment === "getFileHandle" && /\\.md$/.test(x.pad)) zien[x.pad] = true; }); return Object.keys(zien).length >= ' + aantal + '; })()');
  await p.evalJs('window.__nepLog = undefined; 0');
}
const vanBuiten = function (p, naam, tekst) { return p.evalJs('window.__map.zetVanBuiten(' + q(naam) + ', ' + q(tekst) + '); 0'); };
const balk = function (p) { return p.evalJs("(function () { const b = document.getElementById('buiten'); return b.hidden ? null : [document.getElementById('buiten-tekst').textContent, Array.from(b.querySelectorAll('button')).filter(function (k) { return k.getClientRects().length > 0; }).map(function (k) { return k.textContent; }).join(' | ')]; })()"); };
const extraTaak = function (naam) { return '| ' + naam + ' | 2027-03 | 2027-04 |\n'; };
async function nieuweTaak(p, naam) {
  await klik(p, '#knop-taak-nieuw');
  await p.wachtTot("document.getElementById('taakvenster').open");
  await vulTaak(p, { naam: naam, 'begin-deel': '05', 'begin-jaar': '2027', 'einde-deel': '06', 'einde-jaar': '2027' });
  await p.wachtTot("!document.getElementById('taakvenster').open");
}

test('de bewaking: een bestand dat buiten de pagina is gewijzigd, wordt vanzelf geladen; zonder wijziging gebeurt er niets', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    assert.deepEqual(await p.evalJs('window.__intervallen.map(function (i) { return i.ms; })'), [3000], 'één timer, elke drie seconden');
    // een ronde zonder wijziging: er wordt gelezen, maar niets getekend, gemeld of geschreven
    await p.evalJs("document.querySelector('.tl').dataset.merk = 'x'; 0");
    await ronde(p, 2);
    assert.deepEqual(await p.evalJs("[document.querySelector('.tl').dataset.merk, document.getElementById('melding').textContent, window.__geschreven.length]"), ['x', '2 projecten geopend.', 0]);
    assert.equal(await balk(p), null);
    // het open project wordt buiten de pagina gewijzigd
    await vanBuiten(p, 'kantoor.md', KANTOOR + extraTaak('Inrichten'));
    await ronde(p, 2);
    await p.wachtTot("document.querySelectorAll('.tl-rij .tl-taak').length === 2");
    assert.deepEqual(await namen(p), ['Zoeken', 'Inrichten']);
    assert.equal(await melding(p), 'kantoor.md is buiten de pagina gewijzigd. De nieuwe versie is geladen.');
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Website vernieuwen'], 'er is niets op te slaan: geen stip');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    assert.equal(await balk(p), null);
    assert.deepEqual(await p.evalJs("[window.__geschreven.length, 'kantoor.md.concept' in window.__map.bestanden]"), [0, false], 'de pagina heeft niets geschreven');
    // een project dat niet open is: de lijst volgt
    await vanBuiten(p, 'website.md', WEBSITE.replace('# Website vernieuwen', '# Website 2.0'));
    await ronde(p, 2);
    await p.wachtTot("document.getElementById('projecten').textContent.indexOf('Website 2.0') >= 0");
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Website 2.0']);
    assert.equal(await melding(p), 'website.md is buiten de pagina gewijzigd. De nieuwe versie is geladen.');
    // ongedaan maken haalt terug wat er stond; dat is dan een wijziging die je kunt opslaan
    assert.equal(await p.evalJs("document.getElementById('knop-ongedaan').title"), 'Ongedaan maken: versie uit het bestand geladen (Ctrl+Z)');
    await klik(p, '#knop-ongedaan');
    assert.deepEqual(await namen(p), ['Zoeken']);
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen● *', 'Website 2.0']);
    await p.wachtTot("window.__map.bestanden['kantoor.md.concept'] === " + q(KANTOOR));
    assert.equal(await bestand(p, 'kantoor.md'), KANTOOR + extraTaak('Inrichten'), 'het bestand is nog van buiten');
    // de volgende ronde ziet eigen werk tegenover een ander bestand... maar dat bestand kende de pagina al: geen keuze
    await ronde(p, 2);
    assert.equal(await balk(p), null);
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in kantoor.md.'");
    assert.equal(await bestand(p, 'kantoor.md'), KANTOOR);
  });
});

test('de bewaking met eigen werk: er wordt niets geladen; boven de tijdlijn kies je welke versie je houdt', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    const BUITEN = KANTOOR + extraTaak('Van buiten'), BUITEN2 = KANTOOR + extraTaak('Nog een keer');
    await nieuweTaak(p, 'Van mij');
    await p.wachtTot("'kantoor.md.concept' in window.__map.bestanden");
    const mijn = await bestand(p, 'kantoor.md.concept');
    await vanBuiten(p, 'kantoor.md', BUITEN);
    await ronde(p, 2);
    await p.wachtTot("!document.getElementById('buiten').hidden");
    // mijn werk staat er nog, het bestand is dat van buiten, en de pagina heeft het niet aangeraakt
    assert.deepEqual(await balk(p), ['Het bestand kantoor.md is buiten de pagina gewijzigd, en je hebt hier wijzigingen die nog niet zijn opgeslagen. Kies welke versie je houdt.', 'Versie uit het bestand laden | Mijn versie houden']);
    assert.equal(await melding(p), 'kantoor.md is buiten de pagina gewijzigd. Kies boven de tijdlijn welke versie je houdt.');
    assert.deepEqual(await namen(p), ['Zoeken', 'Van mij']);
    assert.deepEqual([await bestand(p, 'kantoor.md'), await bestand(p, 'kantoor.md.concept')], [BUITEN, mijn]);
    assert.equal(await p.evalJs("document.getElementById('buiten').getAttribute('role')"), 'status');
    // de balk staat boven het filter en de tijdlijn, en past
    const plek = await p.evalJs("(function () { const r = function (id) { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; }; return { balk: r('buiten'), filter: r('filter'), kop: r('project-titel'), tl: r('tijdlijn') }; })()");
    assert.ok(plek.balk[2] >= plek.kop[3] && plek.balk[3] <= plek.filter[2] && plek.balk[0] >= plek.tl[0] - 1 && plek.balk[1] <= plek.tl[1] + 1, 'tussen de kop en het filter: ' + JSON.stringify(plek));
    // nog een ronde: dezelfde keuze, geen nieuwe melding; nog een wijziging van buiten: de keuze gaat over de laatste
    await p.evalJs("document.getElementById('melding').textContent = 'gezien'; 0");
    await ronde(p, 2);
    assert.equal(await melding(p), 'gezien');
    await vanBuiten(p, 'kantoor.md', BUITEN2);
    await ronde(p, 2);
    await p.wachtTot("document.getElementById('melding').textContent !== 'gezien'");
    // Mijn versie houden: de balk weg; Opslaan zet mijn versie in het bestand, zonder verdere vraag
    await klik(p, '#knop-buiten-houd');
    assert.equal(await balk(p), null);
    assert.equal(await melding(p), 'Je houdt je eigen versie. Met Opslaan komt ze in het bestand, over de andere versie heen.');
    assert.equal(await bestand(p, 'kantoor.md'), BUITEN2, 'houden schrijft nog niets');
    await ronde(p, 2);
    assert.equal(await balk(p), null, 'de keuze komt niet terug');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in kantoor.md.'");
    assert.equal(await open(p, 'vraag'), false);
    assert.equal(await bestand(p, 'kantoor.md'), mijn);
    // Versie uit het bestand laden: mijn versie is terug te halen met Ongedaan maken
    await nieuweTaak(p, 'Tweede');
    await vanBuiten(p, 'kantoor.md', BUITEN);
    await ronde(p, 2);
    await p.wachtTot("!document.getElementById('buiten').hidden");
    await klik(p, '#knop-buiten-laad');
    assert.equal(await balk(p), null);
    assert.deepEqual(await namen(p), ['Zoeken', 'Van buiten']);
    assert.equal(await melding(p), 'De versie uit het bestand is geladen. Met Ongedaan maken haal je je eigen versie terug.');
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    await p.wachtTot("!('kantoor.md.concept' in window.__map.bestanden)");
    await klik(p, '#knop-ongedaan');
    assert.deepEqual(await namen(p), ['Zoeken', 'Van mij', 'Tweede']);
    await p.wachtTot("'kantoor.md.concept' in window.__map.bestanden");
    const werk = await bestand(p, 'kantoor.md.concept');
    // het bestand wordt van buiten gelijk aan mijn werkversie: er is niets meer op te slaan, en de reservekopie verdwijnt
    await vanBuiten(p, 'kantoor.md', werk);
    await ronde(p, 2);
    await p.wachtTot("document.getElementById('knop-opslaan').disabled && !('kantoor.md.concept' in window.__map.bestanden)");
    assert.equal(await melding(p), 'kantoor.md is buiten de pagina gewijzigd en is nu gelijk aan wat je hier had staan.');
    assert.equal(await balk(p), null);
    // een keuze die vervalt: van buiten gewijzigd en weer teruggezet
    await nieuweTaak(p, 'Derde');
    await vanBuiten(p, 'kantoor.md', BUITEN);
    await ronde(p, 2);
    await p.wachtTot("!document.getElementById('buiten').hidden");
    await vanBuiten(p, 'kantoor.md', werk);
    await ronde(p, 2);
    await p.wachtTot("document.getElementById('buiten').hidden");
    assert.deepEqual(await namen(p), ['Zoeken', 'Van mij', 'Tweede', 'Derde']);
    // met de keuze nog open kun je ook gewoon opslaan: dan komt de bestaande vraag, en daarna is de balk weg
    await vanBuiten(p, 'kantoor.md', BUITEN2);
    await ronde(p, 2);
    await p.wachtTot("!document.getElementById('buiten').hidden");
    await klik(p, '#knop-opslaan');
    await antwoord(p, 'mijn');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in kantoor.md.'");
    assert.equal(await balk(p), null);
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-rij .tl-taak')).map(function (e) { return e.textContent; })"), ['Zoeken', 'Van mij', 'Tweede', 'Derde']);
  });
});

test('de bewaking: nieuwe bestanden komen in de lijst, weggehaalde gaan eruit; een open project blijft tot je kiest', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR, 'stuk.md': 'ONLEESBAAR' }, async function (p) {
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'stuk.md (niet te lezen)', 'Website vernieuwen']);
    // er komt een project bij; wat geen project is, telt niet
    await p.evalJs("(function () { const b = window.__map.bestanden; b['nieuw.md'] = '# Nieuw plan\\n'; b['notitie.txt'] = 'x'; b['oud.md.verwijderd'] = '# Oud\\n'; return 0; })()");
    await ronde(p, 4);
    await p.wachtTot("document.getElementById('projecten').textContent.indexOf('Nieuw plan') >= 0");
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Nieuw plan', 'stuk.md (niet te lezen)', 'Website vernieuwen']);
    assert.equal(await melding(p), 'Nieuw in de map: nieuw.md.');
    // een bestand dat niet te lezen was, is dat nu wel
    await vanBuiten(p, 'stuk.md', '# Gemaakt\n');
    await ronde(p, 4);
    await p.wachtTot("document.getElementById('projecten').textContent.indexOf('Gemaakt') >= 0");
    assert.equal(await melding(p), 'stuk.md is weer te lezen.');
    // en een bestand dat onleesbaar wordt, blijft staan zoals de pagina het kende (een leesfout is geen leeg bestand)
    await vanBuiten(p, 'stuk.md', 'ONLEESBAAR');
    await ronde(p, 4);
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen *', 'Nieuw plan', 'Gemaakt', 'Website vernieuwen']);
    await vanBuiten(p, 'stuk.md', '# Gemaakt\n');
    // een project dat niet open is en geen werk heeft, wordt weggehaald: het gaat uit de lijst
    await p.evalJs("delete window.__map.bestanden['website.md']; 0");
    await ronde(p, 4);
    await p.wachtTot("document.getElementById('projecten').textContent.indexOf('Website') < 0");
    assert.equal(await melding(p), 'website.md staat niet meer in de map en is uit de lijst gehaald.');
    // het open project wordt weggehaald: het blijft in de pagina, met een balk zonder keuzeknoppen
    await p.evalJs("delete window.__map.bestanden['kantoor.md']; 0");
    await ronde(p, 3);
    await p.wachtTot("!document.getElementById('buiten').hidden");
    assert.deepEqual(await balk(p), ['Het bestand kantoor.md staat niet meer in de map. Met Opslaan zet je het er weer in; met Wijzigingen weggooien haal je het project uit de lijst.', '']);
    assert.equal(await melding(p), 'kantoor.md staat niet meer in de map. Het project staat nog in de pagina.');
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen● *', 'Nieuw plan', 'Gemaakt']);
    assert.deepEqual(await namen(p), ['Zoeken']);
    assert.deepEqual(await p.evalJs("[document.getElementById('knop-opslaan').disabled, document.getElementById('knop-weggooien').disabled]"), [false, false]);
    // het werk staat intussen in de reservekopie
    await p.wachtTot("window.__map.bestanden['kantoor.md.concept'] === " + q(KANTOOR));
    await ronde(p, 2);
    assert.equal(await melding(p), 'kantoor.md staat niet meer in de map. Het project staat nog in de pagina.', 'de volgende ronde meldt het niet opnieuw');
    // Opslaan zet het bestand terug
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in kantoor.md.'");
    assert.equal(await bestand(p, 'kantoor.md'), KANTOOR);
    assert.equal(await balk(p), null);
    await p.wachtTot("!('kantoor.md.concept' in window.__map.bestanden)");
    // nog een keer weg, en nu weggooien: het project gaat uit de lijst en er blijft geen reservekopie achter
    await p.evalJs("delete window.__map.bestanden['kantoor.md']; 0");
    await ronde(p, 3);
    await p.wachtTot("!document.getElementById('buiten').hidden && 'kantoor.md.concept' in window.__map.bestanden");
    await klik(p, '#knop-weggooien');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.deepEqual(await p.evalJs("[document.getElementById('vraag-kop').textContent, document.getElementById('vraag-uitleg').textContent, document.activeElement.id]"), ['Project uit de lijst halen?', 'Het bestand van ‘Kantoor verhuizen’ staat niet meer in de map. Na het weggooien is het project ook hier weg.', 'vraag-annuleer']);
    await klik(p, '#vraag-weg');
    await p.wachtTot("document.getElementById('melding').textContent === 'Het project is uit de lijst gehaald.'");
    assert.deepEqual(await projecten(p), ['Nieuw plan *', 'Gemaakt']);
    assert.deepEqual(await inMap(p), ['nieuw.md', 'notitie.txt', 'oud.md.verwijderd', 'stuk.md']);
    // veel tegelijk: één regel
    await p.evalJs("(function () { const b = window.__map.bestanden; b['a.md'] = '# A\\n'; b['b.md'] = '# B\\n'; b['c.md'] = '# C\\n'; return 0; })()");
    await ronde(p, 5);
    await p.wachtTot("document.querySelectorAll('#projecten .projectknop').length === 5");
    assert.equal(await melding(p), 'In de map zijn 3 bestanden veranderd; de pagina is bijgewerkt.');
    assert.equal(await p.evalJs('window.__geschreven.filter(function (n) { return !/\\.concept$/.test(n) && n !== "kantoor.md"; }).length'), 0, 'de bewaking schrijft geen projecten');
  });
});

test('de bewaking in een lege map: het eerste project dat erbij komt, staat meteen in beeld', { skip: overslaan }, async function () {
  await metMap({}, async function (p) {
    assert.equal(await zichtbaar(p, '#geen-project'), true);
    await ronde(p, 0);
    await p.evalJs("window.__map.bestanden['plan.md'] = '# Plan\\n\\n| Taak | Begin | Einde |\\n| --- | --- | --- |\\n| Een | 2027-01 | 2027-02 |\\n'; 0");
    await ronde(p, 1);
    await p.wachtTot("!document.getElementById('project').hidden");
    assert.deepEqual(await projecten(p), ['Plan *']);
    assert.deepEqual(await namen(p), ['Een']);
    assert.equal(await melding(p), 'Nieuw in de map: plan.md.');
  });
});

test('de bewaking wacht: met een venster open of tijdens het opslaan verandert er niets; en ze botst niet met een eigen schrijfactie', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    const BUITEN = KANTOOR + extraTaak('Van buiten');
    const gelezen = function () { return p.evalJs('window.__nepLog.filter(function (x) { return x.moment === "lees"; }).length'); };
    // het taakvenster staat open: de bewaking leest niet eens, en de taak die je wijzigt blijft dezelfde
    await klik(p, '.tl-taak[data-nr="0"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await vanBuiten(p, 'kantoor.md', BUITEN);
    await p.evalJs('window.__nepLog = []; window.__tik()');
    await p.evalJs('new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); })');
    assert.equal(await gelezen(), 0);
    assert.deepEqual(await namen(p), ['Zoeken']);
    await escape(p);
    await p.wachtTot("!document.getElementById('taakvenster').open");
    await ronde(p, 2);
    await p.wachtTot("document.querySelectorAll('.tl-rij .tl-taak').length === 2");
    // een vraag staat open: ook dan niet
    await nieuweTaak(p, 'Van mij');
    await klik(p, '#knop-weggooien');
    await p.wachtTot("document.getElementById('vraag').open");
    await vanBuiten(p, 'kantoor.md', KANTOOR);
    await p.evalJs('window.__nepLog = []; window.__tik()');
    await p.evalJs('new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); })');
    assert.equal(await gelezen(), 0);
    await escape(p);
    await p.wachtTot("!document.getElementById('vraag').open");
    await ronde(p, 2);
    await p.wachtTot("!document.getElementById('buiten').hidden");
    await klik(p, '#knop-buiten-houd');
    // een ronde die midden in het opslaan wordt gevraagd, doet niets; daarna ziet de bewaking het eigen bestand als bekend
    await p.evalJs("window.__nepLog = []; window.__nepHaak = async function (moment, pad) { if (moment === 'close' && pad === 'kantoor.md') window.__tik(); }; 0");
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in kantoor.md.'");
    await p.evalJs('window.__nepHaak = undefined; 0');
    const opgeslagen = await bestand(p, 'kantoor.md');
    await ronde(p, 2);
    assert.deepEqual([await balk(p), await melding(p), await bestand(p, 'kantoor.md')], [null, 'Opgeslagen in kantoor.md.', opgeslagen]);
    assert.deepEqual(await namen(p), ['Zoeken', 'Van buiten', 'Van mij']);
    // een ronde die al loopt als je op Opslaan klikt: ze breekt af en raakt het project niet aan
    await nieuweTaak(p, 'Nog een');
    await p.evalJs("window.__nepHaak = async function (moment, pad) { if (moment === 'lees' && pad === 'kantoor.md' && !window.__geklikt) { window.__geklikt = true; document.getElementById('knop-opslaan').click(); } }; window.__tik(); 0");
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in kantoor.md.' && document.getElementById('knop-opslaan').disabled");
    await p.evalJs('window.__nepHaak = undefined; 0');
    assert.deepEqual(await namen(p), ['Zoeken', 'Van buiten', 'Van mij', 'Nog een']);
    assert.equal(await balk(p), null);
    await ronde(p, 2);
    assert.deepEqual([await balk(p), await melding(p)], [null, 'Opgeslagen in kantoor.md.']);
    // een project aanmaken terwijl de bewaking de map bekijkt: het staat er één keer
    await klik(p, '#zijbalk [data-act="project-nieuw"]');
    await p.wachtTot("document.getElementById('projectvenster').open");
    await p.evalJs("window.__nepHaak = async function (moment, pad) { if (moment === 'close' && pad === 'nieuw-plan.md') window.__tik(); }; document.getElementById('project-naam').value = 'Nieuw plan'; document.querySelector('#projectvenster form').requestSubmit(); 0");
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Nieuw plan'");
    await p.evalJs('window.__nepHaak = undefined; 0');
    await ronde(p, 3);
    assert.deepEqual(await projecten(p), ['Kantoor verhuizen', 'Nieuw plan *', 'Website vernieuwen']);
    // een project verwijderen en meteen een ronde: geen melding dat het bestand weg is, en niets komt terug
    await beheer(p);
    await klik(p, '#knop-project-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("document.getElementById('melding').textContent.indexOf('is verwijderd') > 0");
    const na = await melding(p);
    await ronde(p, 2);
    assert.deepEqual([await projecten(p), await melding(p)], [['Kantoor verhuizen *', 'Website vernieuwen'], na]);
  });
});

test('de balk van de bewaking in het donker, in Compact, op papier en op telefoonbreedte', { skip: overslaan }, async function () {
  await metMap({ 'kantoor.md': KANTOOR }, async function (p) {
    await nieuweTaak(p, 'Van mij');
    await vanBuiten(p, 'kantoor.md', KANTOOR + extraTaak('Van buiten'));
    await ronde(p, 1);
    await p.wachtTot("!document.getElementById('buiten').hidden");
    const maat = await p.evalJs("(function () { const b = document.getElementById('buiten').getBoundingClientRect(); return [b.left, b.right, document.documentElement.scrollWidth - window.innerWidth].concat(Array.from(document.querySelectorAll('#buiten button')).map(function (k) { const r = k.getBoundingClientRect(); return r.left >= b.left && r.right <= b.right && r.height >= 28; })); })()");
    assert.ok(maat[0] >= 0 && maat[1] <= 400 && maat[2] <= 0, 'de balk past op een telefoon: ' + maat);
    assert.deepEqual(maat.slice(3), [true, true], 'beide knoppen staan in de balk en zijn te raken');
    assert.deepEqual(await p.evalJs("(function () { const s = getComputedStyle(document.getElementById('buiten')); return [s.backgroundColor, s.borderTopColor, getComputedStyle(document.getElementById('buiten-tekst')).color]; })()"), ['rgb(24, 33, 43)', await p.evalJs("getComputedStyle(document.getElementById('knop-taak-verwijder') || document.body).getPropertyValue('--gevaar') ? (function () { const d = document.createElement('i'); d.style.color = 'var(--gevaar)'; document.body.appendChild(d); const k = getComputedStyle(d).color; d.remove(); return k; })() : ''"), 'rgb(230, 235, 241)']);
    await kiesStijl(p, 'compact');
    assert.equal(await zichtbaar(p, '#buiten'), true);
    await kiesStijl(p, 'standaard');
    // op papier staat de balk er niet
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    assert.equal(await zichtbaar(p, '#buiten'), false);
    await p.cdp('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    assert.equal(await zichtbaar(p, '#buiten'), true);
  }, 400, 800, { donker: true });
});

/* ---- instellingen (v17): wat je kiest om te zien, staat in timeline-instellingen.json in de map ---- */
const FASENPLAN = '# Plan\n\n' + KOP.replace('| Toelichting |', '| Toelichting | Fase |').replace('| --- |\n', '| --- | --- |\n') +
  '| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | Voorbereiding |\n| Bouwen | 2027-03 | 2027-06 | bezig | Bram | | Uitvoering |\n| Testen | 2027-07 | 2027-08 | gepland | | | Uitvoering |\n';
const instellingen = function (p) { return p.evalJs('(function () { const b = window.__map.bestanden[' + q(INST) + ']; return b === undefined ? null : JSON.parse(b); })()'); };
const stand = function (p) {
  return p.evalJs("({ stijl: document.body.dataset.stijl, beeld: document.body.dataset.beeld, sorteer: document.getElementById('sorteer').value, maanden: document.getElementById('weergave-maanden').getAttribute('aria-pressed'), van: document.getElementById('periode-van').value, tot: document.getElementById('periode-tot').value, dicht: Array.from(document.querySelectorAll('.tl-fase, .lijst-fase')).filter(function (f) { const k = f.querySelector('.tl-fasenaam'); return k && k.getAttribute('aria-expanded') === 'false'; }).length })");
};
// dezelfde map opnieuw kiezen, zoals wanneer je de pagina de volgende dag opent (de bestanden in de map blijven staan)
async function opnieuw(p) {
  const map = await p.evalJs('JSON.stringify(window.__map.bestanden)');
  await openMetNepMap(p, JSON.parse(map));
}

test('instellingen: zonder een keuze komt er geen bestand; wat je kiest staat erin, en na opnieuw openen staat alles weer zo', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': FASENPLAN, 'website.md': WEBSITE }, async function (p) {
    // alleen kijken en van project wisselen: er komt geen bestand bij
    await klik(p, '#projecten [data-naam="website.md"]');
    await klik(p, '#projecten [data-naam="plan.md"]');
    assert.equal(await instellingen(p), null);
    assert.deepEqual(await inMap(p), ['plan.md', 'website.md']);
    // kiezen: stijl, lijst of tijdlijn, sortering, en voor dit project kwartalen, jaren en een ingeklapte fase
    await kiesStijl(p, 'compact');
    await p.wachtTot(q(INST) + ' in window.__map.bestanden');
    assert.deepEqual(await instellingen(p), { versie: 1, stijl: 'compact' });
    await klik(p, '#weergave-kwartalen');
    await kies(p, 'sorteer', 'einde');
    await kies(p, 'periode-tot', '2028');
    await klik(p, '.tl-fasenaam[data-fase="Uitvoering"]');
    await klik(p, '#beeld-lijst');
    await p.wachtTot('(window.__map.bestanden[' + q(INST) + '] || "").indexOf("lijst") > 0');
    assert.deepEqual(await instellingen(p), { versie: 1, stijl: 'compact', beeld: 'lijst', sorteer: 'einde', projecten: { 'plan.md': { weergave: 'kwartalen', tot: '2028', dicht: ['Uitvoering'] } } });
    // het bestand is leesbare tekst, met een regel per keuze
    assert.match(await bestand(p, INST), /^\{\n  "versie": 1,\n  "stijl": "compact",\n  "beeld": "lijst",\n/);
    // het andere project heeft zijn eigen weergave; de keuze van het eerste blijft
    await klik(p, '#beeld-tijdlijn');
    await klik(p, '#projecten [data-naam="website.md"]');
    assert.equal((await stand(p)).maanden, 'true', 'Website kiest zelf: twee jaar is maanden');
    await klik(p, '#projecten [data-naam="plan.md"]');
    assert.equal((await stand(p)).maanden, 'false', 'Plan houdt Kwartalen');
    const voor = await stand(p);
    assert.deepEqual(voor, { stijl: 'compact', beeld: 'tijdlijn', sorteer: 'einde', maanden: 'false', van: '', tot: '2028', dicht: 1 });
    // geen project en geen reservekopie geschreven: de instellingen zijn geen wijziging van een project
    assert.deepEqual(await p.evalJs(ZONDER_INST), []);
    assert.equal(await p.evalJs("document.getElementById('knop-opslaan').disabled"), true);
    // de map opnieuw kiezen: alles staat er weer, en het bestand wordt daarbij niet opnieuw geschreven
    await opnieuw(p);
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Plan'");
    assert.deepEqual(await stand(p), voor);
    assert.deepEqual(await p.evalJs('window.__geschreven'), [], 'openen schrijft niets');
    assert.equal(await melding(p), '2 projecten geopend.');
    // terug naar de standaard: de sleutels verdwijnen uit het bestand
    await kiesStijl(p, 'standaard');
    await kies(p, 'sorteer', '');
    await kies(p, 'periode-tot', '');
    await klik(p, '.tl-fasenaam[data-fase="Uitvoering"]');
    await p.wachtTot('(window.__map.bestanden[' + q(INST) + '] || "").indexOf("dicht") < 0');
    assert.deepEqual(await instellingen(p), { versie: 1, projecten: { 'plan.md': { weergave: 'kwartalen' } } });
  });
});

test('instellingen: Presentatie wordt niet onthouden; een verwijderd project gaat eruit; wat de pagina niet kent blijft staan', { skip: overslaan }, async function () {
  const BESTAND = JSON.stringify({ versie: 1, stijl: 'compact', eigen: { notitie: 'van mij' }, projecten: { 'plan.md': { weergave: 'maanden', kleur: 'rood', dicht: ['Voorbereiding'] }, 'elders.md': { weergave: 'kwartalen' } } }, null, 2) + '\n';
  const start = { 'plan.md': FASENPLAN, 'website.md': WEBSITE };
  start[INST] = BESTAND;
  await metMap(start, async function (p) {
    // het bestand wordt toegepast bij het openen, en niet herschreven
    await p.wachtTot("document.body.dataset.stijl === 'compact'");
    assert.deepEqual(await stand(p), { stijl: 'compact', beeld: 'tijdlijn', sorteer: '', maanden: 'true', van: '', tot: '', dicht: 1 });
    assert.equal(await bestand(p, INST), BESTAND);
    // Presentatie: de pagina staat erin, het bestand houdt Compact
    await kiesStijl(p, 'presentatie');
    await kiesStijl(p, 'presentatie');
    assert.equal(await p.evalJs('document.body.dataset.stijl'), 'presentatie');
    await p.evalJs("document.getElementById('beeld-lijst').click(); 0");
    await p.wachtTot('(window.__map.bestanden[' + q(INST) + '] || "").indexOf("lijst") > 0');
    assert.equal((await instellingen(p)).stijl, 'compact');
    // wat de pagina niet kent, staat er nog: een eigen sleutel, een eigen sleutel bij een project, en een project dat hier niet is
    const na = await instellingen(p);
    assert.deepEqual([na.eigen, na.projecten['plan.md'], na.projecten['elders.md']], [{ notitie: 'van mij' }, { weergave: 'maanden', dicht: ['Voorbereiding'], kleur: 'rood' }, { weergave: 'kwartalen' }]);
    // een project verwijderen haalt zijn instellingen weg
    await kiesStijl(p, 'compact');
    await beheer(p);
    await klik(p, '#knop-project-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot('(window.__map.bestanden[' + q(INST) + '] || "").indexOf("plan.md") < 0');
    assert.deepEqual(Object.keys((await instellingen(p)).projecten), ['elders.md']);
    assert.deepEqual(await inMap(p), ['plan.md.verwijderd', INST, 'website.md']);
    // een andere map kiezen (zonder de pagina te sluiten): die heeft geen instellingen. Wat je nu ziet blijft staan en komt
    // daar in een eigen bestand; de ingeklapte fasen en de jaren van de vorige map gaan niet mee
    await p.evalJs("window.__map = window.__maakNepMap({ 'plan.md': " + q(FASENPLAN) + " }); 0");
    await klik(p, '#zijbalk [data-act="map-kies"]');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Plan' && " + q(INST) + " in window.__map.bestanden");
    assert.deepEqual(await stand(p), { stijl: 'compact', beeld: 'lijst', sorteer: '', maanden: 'true', van: '', tot: '', dicht: 0 });
    assert.deepEqual(await instellingen(p), { versie: 1, stijl: 'compact', beeld: 'lijst' });
  });
});

test('instellingen: een bestand dat niet klopt of niet te schrijven is, wordt nooit overschreven; de pagina werkt gewoon door', { skip: overslaan }, async function () {
  for (const kapot of ['{ "stijl": "compact", ', '[1, 2]', 'ONLEESBAAR', { bytes: [0x7B, 0xE9, 0x7D] }]) {
    const start = { 'plan.md': FASENPLAN };
    start[INST] = kapot;
    await metMap(start, async function (p) {
      assert.equal(await melding(p), '1 project geopend. timeline-instellingen.json is niet te lezen of klopt niet; de pagina onthoudt je instellingen nu niet.');
      assert.equal(await p.evalJs("document.getElementById('melding').classList.contains('fout')"), true);
      assert.equal(await p.evalJs('document.body.dataset.stijl'), 'standaard');
      await kiesStijl(p, 'compact');
      await klik(p, '#beeld-lijst');
      await klik(p, '.tl-fasenaam[data-fase="Uitvoering"]');
      assert.deepEqual(await stand(p), { stijl: 'compact', beeld: 'lijst', sorteer: '', maanden: 'true', van: '', tot: '', dicht: 1 });
      assert.deepEqual(await p.evalJs('window.__geschreven'), [], 'het bestand is niet aangeraakt');
      assert.deepEqual(await p.evalJs('window.__map.bestanden[' + q(INST) + ']'), kapot);
    });
  }
  // waarden die niet kloppen in een geldig bestand tellen als niet gekozen; het bestand wordt pas geschreven bij een keuze
  const raar = { 'plan.md': FASENPLAN };
  raar[INST] = JSON.stringify({ stijl: 'presentatie', beeld: 'kaart', sorteer: 'toeval', projecten: { 'plan.md': { weergave: 'weken', van: 'altijd', tot: 2028, dicht: 'alles' }, 'x.md': 'niets' } });
  await metMap(raar, async function (p) {
    assert.equal(await melding(p), '1 project geopend.');
    assert.deepEqual(await stand(p), { stijl: 'standaard', beeld: 'tijdlijn', sorteer: '', maanden: 'true', van: '', tot: '', dicht: 0 });
    assert.deepEqual(await p.evalJs('window.__geschreven'), []);
  });
  // schrijven lukt niet: één melding, daarna probeert de pagina het niet steeds opnieuw
  await metMap({ 'plan.md': FASENPLAN }, async function (p) {
    await p.evalJs('window.__schrijfFout = {}; window.__schrijfFout[' + q(INST) + '] = true; 0');
    await kiesStijl(p, 'compact');
    await p.wachtTot("document.getElementById('melding').classList.contains('fout')");
    assert.equal(await melding(p), 'Je instellingen konden niet worden bewaard in timeline-instellingen.json. De pagina onthoudt ze nu niet.');
    await p.evalJs("window.__nepLog = []; document.getElementById('melding').textContent = ''; 0");
    await klik(p, '#beeld-lijst');
    await klik(p, '#beeld-tijdlijn');
    assert.equal(await p.evalJs("window.__nepLog.filter(function (x) { return x.pad === " + q(INST) + "; }).length"), 0, 'geen nieuwe poging');
    assert.deepEqual([await melding(p), await p.evalJs('document.body.dataset.stijl'), await inMap(p)], ['', 'compact', ['plan.md']]);
    // een taak toevoegen en opslaan werkt gewoon
    await p.evalJs('window.__schrijfFout = {}; 0');
    await nieuweTaak(p, 'Erbij');
    await klik(p, '#knop-opslaan');
    await p.wachtTot("document.getElementById('melding').textContent === 'Opgeslagen in plan.md.'");
  });
});

test('instellingen en de bewaking: het instellingenbestand is geen project, en een ronde schrijft het niet', { skip: overslaan }, async function () {
  await metMap({ 'plan.md': FASENPLAN }, async function (p) {
    await kiesStijl(p, 'compact');
    await p.wachtTot(q(INST) + ' in window.__map.bestanden');
    const n = await p.evalJs('window.__geschreven.length');
    await ronde(p, 1);
    assert.deepEqual([await projecten(p), await p.evalJs('window.__geschreven.length'), await melding(p)], [['Plan *'], n, '1 project geopend.']);
  });
});
