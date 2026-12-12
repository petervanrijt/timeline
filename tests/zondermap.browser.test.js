'use strict';
// Werken zonder map, in een echte browser: de browser kent geen showDirectoryPicker (zoals op een telefoon, en in Firefox,
// Safari en Brave). De gebruiker kiest losse bestanden, bewerkt ze in de pagina en krijgt het resultaat als download.
// De bestanden zijn synthetisch en komen via het bestandsveld binnen; de downloads gaan naar een eigen map in .tmp/.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { openPagina, browserPad } = require('./hulp/browser');
const { herlaadMetKiezer } = require('./hulp/nepmap');

const overslaan = browserPad() ? false : 'geen Chromium-browser gevonden';
const DOWNLOADS = path.join(__dirname, '..', '.tmp', 'downloads');

const KOP = '| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n';
// met een BOM en CRLF: een download moet het bestand byte voor byte teruggeven, op de gewijzigde regel na
const PLAN = '\uFEFF# Plan 2027\r\n\r\nEigen tekst.\r\n\r\n| Taak | Begin | Einde | Status |\r\n|---|---|---|---|\r\n| Ontwerp | 2027-01 | 2027-03 | bezig |\r\n| Bouw | 2027-Q2 | 2027-Q3 | |\r\n';

async function zonderMap(f, breedte, hoogte) {
  const p = await openPagina(breedte || 1280, hoogte || 800);
  fs.mkdirSync(DOWNLOADS, { recursive: true });
  const map = fs.mkdtempSync(path.join(DOWNLOADS, 'test-'));
  try {
    await herlaadMetKiezer(p, false);
    await p.cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: map });
    // het bestandsveld opent in de test geen echt venster; de pagina telt hoe vaak het is gevraagd
    await p.cdp('Page.setInterceptFileChooserDialog', { enabled: true });
    await p.evalJs("window.__veld = 0; document.getElementById('bestanden').addEventListener('click', function () { window.__veld++; }); 0");
    await f(p, map);
    assert.deepEqual(p.fouten, [], 'de pagina gaf fouten');
    assert.deepEqual(p.console.filter(function (c) { return c.soort === 'error' || c.soort === 'warning'; }), [], 'de console is schoon');
  } finally {
    await p.sluit();
    fs.rmSync(map, { recursive: true, force: true });
  }
}
const q = function (x) { return JSON.stringify(x); };
const tekst = function (p, sel) { return p.evalJs('document.querySelector(' + q(sel) + ').textContent'); };
const zichtbaar = function (p, sel) { return p.evalJs('(function () { const e = document.querySelector(' + q(sel) + '); return !!e && e.getClientRects().length > 0; })()'); };
const uit = function (p, id) { return p.evalJs('document.getElementById(' + q(id) + ').disabled'); };
const melding = function (p) { return tekst(p, '#melding'); };
const namen = function (p) { return p.evalJs("Array.from(document.querySelectorAll('.tl-rij .tl-taak')).map(function (e) { return e.textContent; })"); };
const projecten = function (p) { return p.evalJs("Array.from(document.querySelectorAll('#projecten .projectknop')).map(function (e) { return (e.dataset.naam || '-') + '=' + e.textContent + (e.classList.contains('actief') ? ' *' : ''); })"); };
const sluitWaarschuwt = function (p) { return p.evalJs("(function () { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()"); };
// de bestanden komen via het bestandsveld binnen, zoals wanneer de gebruiker ze kiest: [[naam, tekst of bytes]]
async function kies(p, bestanden) {
  await p.evalJs('(function (lijst) { const dt = new DataTransfer(); lijst.forEach(function (b) { dt.items.add(new File([typeof b[1] === "string" ? b[1] : new Uint8Array(b[1])], b[0])); });' +
    ' const veld = document.getElementById("bestanden"); veld.files = dt.files; veld.dispatchEvent(new Event("change", { bubbles: true })); return 0; })(' + q(bestanden) + ')');
  await p.wachtTot("document.body.dataset.map === 'bestanden' && document.getElementById('melding').textContent !== ''");
}
function vulTaak(p, velden) {
  return p.evalJs('(function (v) { for (const k in v) document.getElementById("taak-" + k).value = v[k]; document.querySelector("#taakvenster form").requestSubmit(); return 0; })(' + q(velden) + ')');
}
async function antwoord(p, sleutel) {
  await p.wachtTot("document.getElementById('vraag').open");
  await p.klik('#vraag-' + sleutel);
  await p.wachtTot("!document.getElementById('vraag').open");
}
// wacht tot er precies dit aantal voltooide downloads staat en geef ze terug: [{ naam, tekst }] (een bestand in aanbouw
// heet .crdownload en telt niet mee)
async function downloads(map, aantal) {
  const tot = Date.now() + 10000;
  for (;;) {
    const klaar = fs.readdirSync(map).filter(function (n) { return !/\.crdownload$/.test(n); }).sort();
    if (klaar.length === aantal && !fs.readdirSync(map).some(function (n) { return /\.crdownload$/.test(n); })) {
      return klaar.map(function (n) { return { naam: n, tekst: fs.readFileSync(path.join(map, n)).toString('utf8') }; });
    }
    if (Date.now() > tot) throw new Error('na 10 s staan er ' + klaar.length + ' downloads in plaats van ' + aantal + ': ' + klaar.join(', '));
    await new Promise(function (r) { setTimeout(r, 40); });
  }
}

test('zonder map: bestanden kiezen, een taak toevoegen en het project downloaden', { skip: overslaan }, async function () {
  await zonderMap(async function (p, map) {
    await kies(p, [['plan.md', PLAN], ['ansi.md', [0x43, 0x61, 0x66, 0xE9]], ['notitie.txt', 'geen project']]);
    assert.deepEqual(await projecten(p), ['-=ansi.md (niet te lezen)', 'plan.md=Plan 2027 *'], 'een bestand dat geen .md is, wordt overgeslagen');
    assert.equal(await melding(p), '2 projecten geopend.');
    assert.equal(await tekst(p, '#mapnaam'), 'Zonder map: opslaan wordt downloaden');
    assert.equal(await tekst(p, '#project-info'), '2 taken · 2027');
    assert.equal(await p.evalJs("document.getElementById('bestanden').value"), '', 'het veld is weer leeg: hetzelfde bestand is opnieuw te kiezen');
    // alles om te bewerken staat er; de knop heet Downloaden en werkt ook zonder wijziging
    for (const sel of ['#knop-taak-nieuw', '#knop-opslaan', '#knop-weggooien', '#knop-project-nieuw', '#zijbalk [data-act="bestanden-kies"]']) assert.equal(await zichtbaar(p, sel), true, sel);
    assert.equal(await zichtbaar(p, '#zijbalk [data-act="map-kies"]'), false);
    assert.equal(await tekst(p, '#knop-opslaan'), 'Downloaden');
    assert.equal(await uit(p, 'knop-opslaan'), false);
    assert.equal(await uit(p, 'knop-weggooien'), true);
    assert.equal(await sluitWaarschuwt(p), false);
    // een taak toevoegen
    await p.klik('#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Testen', 'begin-deel': '10', 'begin-jaar': '2027', 'einde-deel': 'Q4', 'einde-jaar': '2027', status: 'gepland' });
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 3");
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Testen']);
    assert.equal(await melding(p), 'Taak toegevoegd. Nog niet gedownload.');
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2027 · nog niet gedownload');
    assert.equal(await p.evalJs('document.title'), '● Plan 2027 – Timeline');
    assert.equal(await uit(p, 'knop-weggooien'), false);
    assert.equal(await sluitWaarschuwt(p), true, 'sluiten met werk dat nog niet is gedownload: de browser waarschuwt');
    assert.equal(await p.evalJs("document.getElementById('melding').className"), 'melding', 'geen melding over een reservekopie: die is er zonder map niet');
    // downloaden: het bestand komt byte voor byte terug, met de BOM, de CRLF en de eigen tekst, en de nieuwe regel erbij
    await p.klik('#knop-opslaan');
    const nieuw = PLAN + '| Testen | 2027-10 | 2027-Q4 | gepland |\r\n';
    assert.deepEqual(await downloads(map, 1), [{ naam: 'plan.md', tekst: nieuw }]);
    assert.deepEqual(Array.from(fs.readFileSync(path.join(map, 'plan.md')).subarray(0, 3)), [0xEF, 0xBB, 0xBF], 'de BOM staat er als bytes');
    assert.equal(await melding(p), 'De download van plan.md is gestart. Zet het bestand daarna zelf op de plaats van het oude.');
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2027');
    assert.equal(await p.evalJs('document.title'), 'Plan 2027 – Timeline');
    assert.equal(await sluitWaarschuwt(p), false);
    assert.equal(await uit(p, 'knop-weggooien'), true);
    // nog een keer downloaden kan, ook zonder nieuwe wijziging (de pagina ziet niet of een download is aangekomen)
    assert.equal(await uit(p, 'knop-opslaan'), false);
    // (de eerste download gaat eerst weg: of de browser een tweede bestand met dezelfde naam nummert of overschrijft, verschilt)
    fs.rmSync(path.join(map, 'plan.md'));
    await p.klik('#knop-opslaan');
    assert.deepEqual((await downloads(map, 1)).map(function (d) { return d.tekst; }), [nieuw]);
    // een taak verwijderen: de vraag zegt wat er zonder map gebeurt
    await p.klik('.tl-taak[data-nr="0"]');
    await p.klik('#taak-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-uitleg'), '‘Ontwerp’ verdwijnt van de tijdlijn. Je bestand verandert niet; download daarna de nieuwe versie.');
    await antwoord(p, 'weg');
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 2");
    assert.equal(await melding(p), 'Taak verwijderd. Nog niet gedownload.');
    // wijzigingen weggooien: terug naar de laatste download
    await p.klik('#knop-weggooien');
    await antwoord(p, 'weg');
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 3");
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2027');
    assert.equal((await downloads(map, 1)).length, 1, 'er is niets extra gedownload');
  });
});

test('zonder map: een nieuw project vanaf het startscherm, weggooien, en downloaden', { skip: overslaan }, async function () {
  await zonderMap(async function (p, map) {
    assert.equal(await p.evalJs('document.body.dataset.map'), 'geen');
    await p.klik('#start [data-act="project-nieuw"]');
    await p.wachtTot("document.getElementById('projectvenster').open");
    assert.equal(await p.evalJs('document.body.dataset.map'), 'bestanden');
    assert.equal(await p.evalJs('document.activeElement.id'), 'project-naam');
    await p.evalJs("document.getElementById('project-naam').value = 'Nieuw plan'; document.querySelector('#projectvenster form').requestSubmit(); 0");
    await p.wachtTot("!document.getElementById('projectvenster').open && !document.getElementById('project').hidden");
    assert.deepEqual(await projecten(p), ['nieuw-plan.md=Nieuw plan● *']);
    assert.equal(await melding(p), 'Project aangemaakt. Het staat nog niet in een bestand: klik op Downloaden.');
    assert.equal(await tekst(p, '#project-info'), '0 taken · 2026 · nog niet gedownload');
    assert.equal(await sluitWaarschuwt(p), true);
    assert.deepEqual(fs.readdirSync(map), [], 'een nieuw project wordt niet vanzelf gedownload');
    // een nieuw project dat nog in geen bestand staat, kun je weggooien: eerst een vraag, met Annuleren als veilige keuze
    await p.klik('#knop-weggooien');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Nieuw project weggooien?');
    assert.equal(await tekst(p, '#vraag-uitleg'), '‘Nieuw plan’ staat nog niet in een bestand. Na het weggooien is het weg.');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + ':' + b.className; })"), ['Annuleren:knop', 'Weggooien:knop gevaar']);
    assert.equal(await p.evalJs('document.activeElement.id'), 'vraag-annuleer');
    await antwoord(p, 'annuleer');
    assert.deepEqual(await projecten(p), ['nieuw-plan.md=Nieuw plan● *']);
    await p.klik('#knop-weggooien');
    await antwoord(p, 'weg');
    await p.wachtTot("document.getElementById('project').hidden");
    assert.deepEqual(await projecten(p), []);
    assert.equal(await zichtbaar(p, '#geen-project'), true);
    assert.equal(await tekst(p, '#geen-project p'), 'Hier staat nog geen tijdlijn. Klik op Nieuw project om er een te maken.');
    assert.equal(await melding(p), 'Het nieuwe project is weggegooid.');
    assert.equal(await sluitWaarschuwt(p), false);
    // opnieuw, nu met een taak, en downloaden
    await p.klik('#knop-project-nieuw');
    await p.evalJs("document.getElementById('project-naam').value = 'Nieuw plan'; document.querySelector('#projectvenster form').requestSubmit(); 0");
    await p.wachtTot("!document.getElementById('project').hidden");
    await p.klik('#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Eerste taak', 'einde-deel': 'Q1', 'einde-jaar': '2027' });
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 1");
    await p.klik('#knop-opslaan');
    assert.deepEqual(await downloads(map, 1), [{ naam: 'nieuw-plan.md', tekst: '# Nieuw plan\n\n' + KOP + '| Eerste taak | 2026-11 | 2027-Q1 | gepland | | |\n' }]);
    assert.deepEqual(await projecten(p), ['nieuw-plan.md=Nieuw plan *']);
    assert.equal(await uit(p, 'knop-weggooien'), true);
    // een tweede project met dezelfde naam krijgt een eigen bestandsnaam
    await p.klik('#knop-project-nieuw');
    await p.evalJs("document.getElementById('project-naam').value = 'Nieuw plan'; document.querySelector('#projectvenster form').requestSubmit(); 0");
    await p.wachtTot("document.querySelectorAll('#projecten .projectknop').length === 2");
    assert.deepEqual(await projecten(p), ['nieuw-plan-2.md=Nieuw plan● *', 'nieuw-plan.md=Nieuw plan']);
    // het venster zonder naam indienen: een melding in het venster, geen project
    await p.klik('#knop-project-nieuw');
    await p.evalJs("document.querySelector('#projectvenster form').requestSubmit(); 0");
    assert.equal(await tekst(p, '#project-fout'), 'Geef het project een naam.');
  });
});

test('zonder map: andere bestanden kiezen met werk dat nog niet is gedownload vraagt het eerst', { skip: overslaan }, async function () {
  await zonderMap(async function (p) {
    await kies(p, [['plan.md', PLAN]]);
    // zonder wijzigingen opent het bestandsveld meteen
    await p.klik('#zijbalk [data-act="bestanden-kies"]');
    await p.wachtTot('window.__veld === 1');
    assert.equal(await p.evalJs("document.getElementById('vraag').open"), false);
    // met een wijziging: eerst de vraag; Annuleren heeft de focus en is ook Escape
    await p.klik('#knop-taak-nieuw');
    await vulTaak(p, { naam: 'Van mij' });
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 3");
    await p.klik('#zijbalk [data-act="bestanden-kies"]');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.equal(await tekst(p, '#vraag-kop'), 'Andere bestanden kiezen?');
    assert.equal(await tekst(p, '#vraag-uitleg'), 'Eén project heeft wijzigingen die nog niet zijn gedownload. Kies je andere bestanden, dan gaan die verloren.');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#vraag-knoppen button')).map(function (b) { return b.textContent + ':' + b.className; })"), ['Annuleren:knop', 'Toch kiezen:knop gevaar']);
    assert.equal(await p.evalJs('document.activeElement.id'), 'vraag-annuleer');
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await p.wachtTot("!document.getElementById('vraag').open");
    assert.equal(await p.evalJs('window.__veld'), 1, 'het bestandsveld is niet geopend');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Van mij']);
    // toch kiezen: het veld opent; de wijzigingen blijven staan tot er echt andere bestanden zijn gekozen
    await p.klik('#zijbalk [data-act="bestanden-kies"]');
    await antwoord(p, 'door');
    await p.wachtTot('window.__veld === 2');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw', 'Van mij']);
    // andere bestanden: de projecten in de pagina worden vervangen
    await kies(p, [['ander.md', '# Ander\n\n' + KOP + '| Een | 2028-01 | 2028-02 | klaar | | |\n']]);
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Ander'");
    assert.deepEqual(await projecten(p), ['ander.md=Ander *']);
    assert.equal(await tekst(p, '#project-info'), '1 taak · 2028');
  });
});

test('zonder map op telefoonbreedte: het startscherm en het project passen, de knoppen zijn te raken', { skip: overslaan }, async function () {
  await zonderMap(async function (p) {
    const past = "(function (sel) { return Array.from(document.querySelectorAll(sel)).every(function (e) { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth; }); })";
    assert.ok(await p.evalJs('document.documentElement.scrollWidth <= window.innerWidth'), 'het startscherm schuift niet opzij');
    assert.equal(await p.evalJs(past + "('#start .start-knoppen button, #start .let-op, #start .alleen-bestanden .zacht')"), true);
    await kies(p, [['plan.md', PLAN]]);
    assert.ok(await p.evalJs('document.documentElement.scrollWidth <= window.innerWidth'), 'het project schuift niet opzij');
    assert.equal(await p.evalJs(past + "('#knop-taak-nieuw, #knop-opslaan, #knop-weggooien, #knop-project-nieuw, #zijbalk [data-act=\"bestanden-kies\"], #mapnaam')"), true);
    assert.equal(await tekst(p, '#knop-opslaan'), 'Downloaden');
    // de hele weg met echte klikken: taak toevoegen via het venster
    await p.klik('#knop-taak-nieuw');
    await p.evalJs("document.getElementById('taak-naam').value = 'Op de telefoon'; 0");
    await p.klik('#taak-bewaar');
    await p.wachtTot("document.querySelectorAll('.tl-rij').length === 3");
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2026 – 2027 · nog niet gedownload');
    assert.ok(await p.evalJs('document.documentElement.scrollWidth <= window.innerWidth'));
  }, 400, 800);
});

test('zonder map: ongedaan maken en opnieuw werken hetzelfde, in het geheugen', { skip: overslaan }, async function () {
  await zonderMap(async function (p) {
    await kies(p, [['plan.md', PLAN]]);
    assert.deepEqual(await p.evalJs("[document.getElementById('knop-ongedaan').disabled, document.getElementById('knop-opnieuw').disabled]"), [true, true]);
    await p.klik('.tl-taak[data-nr="0"]');
    await vulTaak(p, { naam: 'Schetsen' });
    await p.wachtTot("document.querySelector('.tl-taak').textContent === 'Schetsen'");
    assert.equal(await melding(p), 'Taak gewijzigd. Nog niet gedownload.');
    assert.equal(await p.evalJs("document.getElementById('knop-ongedaan').title"), 'Ongedaan maken: taak gewijzigd (Ctrl+Z)');
    // Ctrl+Z
    await p.cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 });
    await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 });
    await p.wachtTot("document.querySelector('.tl-taak').textContent === 'Ontwerp'");
    assert.equal(await melding(p), 'Ongedaan gemaakt: taak gewijzigd.');
    assert.equal(await uit(p, 'knop-weggooien'), true, 'het project is weer zoals het bestand');
    await p.klik('#knop-opnieuw');
    assert.equal(await melding(p), 'Opnieuw gedaan: taak gewijzigd. Nog niet gedownload.');
    assert.deepEqual(await namen(p), ['Schetsen', 'Bouw']);
  });
});

/* ---- het project zelf zonder map (v15): hernoemen, een kopie en uit de pagina halen ---- */
test('zonder map: hernoemen, een kopie die je nog moet downloaden, en verwijderen haalt het project alleen uit de pagina', { skip: overslaan }, async function () {
  await zonderMap(async function (p, map) {
    await kies(p, [['plan.md', PLAN]]);
    await p.klik('#knop-project');
    await p.wachtTot("document.getElementById('beheervenster').open");
    assert.equal(await tekst(p, '#beheer-uitleg'), 'De naam van het bestand blijft plan.md.');
    // hernoemen: de BOM en de regeleinden blijven; downloaden geeft het bestand onder zijn oude naam
    await p.evalJs("document.getElementById('beheer-naam').value = 'Plan 2028'; document.querySelector('#beheervenster form').requestSubmit(); 0");
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Plan 2028'");
    assert.deepEqual(await projecten(p), ['plan.md=Plan 2028● *']);
    assert.equal(await melding(p), 'Project hernoemd. Nog niet gedownload.');
    await p.klik('#knop-opslaan');
    assert.deepEqual(await downloads(map, 1), [{ naam: 'plan.md', tekst: PLAN.replace('# Plan 2027', '# Plan 2028') }]);
    // een kopie: een tweede project dat nog in geen bestand staat
    await p.klik('#knop-project');
    await p.wachtTot("document.getElementById('beheervenster').open");
    await p.klik('#knop-project-kopie');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Plan 2028 (kopie)'");
    assert.deepEqual(await projecten(p), ['plan-2028-kopie.md=Plan 2028 (kopie)● *', 'plan.md=Plan 2028']);
    assert.equal(await melding(p), 'Kopie gemaakt: ‘Plan 2028 (kopie)’. Ze staat nog niet in een bestand: klik op Downloaden.');
    assert.deepEqual(await namen(p), ['Ontwerp', 'Bouw']);
    assert.equal(await sluitWaarschuwt(p), true);
    assert.equal(fs.readdirSync(map).length, 1, 'een kopie wordt niet vanzelf gedownload');
    await p.klik('#knop-project');
    await p.wachtTot("document.getElementById('beheervenster').open");
    assert.equal(await tekst(p, '#beheer-uitleg'), 'Het project staat nog niet in een bestand.');
    // de kopie verwijderen: ze staat nergens, dus daarna is ze weg; eerst de vraag, Annuleren voorop
    await p.klik('#knop-project-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.deepEqual(await p.evalJs("[document.getElementById('vraag-kop').textContent, document.getElementById('vraag-uitleg').textContent, document.activeElement.id]"), ['Project verwijderen?', '‘Plan 2028 (kopie)’ staat nog niet in een bestand. Na het verwijderen is het weg.', 'vraag-annuleer']);
    await p.klik('#vraag-annuleer');
    await p.wachtTot("!document.getElementById('vraag').open");
    assert.equal((await projecten(p)).length, 2);
    await p.klik('#knop-project');
    await p.wachtTot("document.getElementById('beheervenster').open");
    await p.klik('#knop-project-verwijder');
    await antwoord(p, 'weg');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Plan 2028'");
    assert.deepEqual(await projecten(p), ['plan.md=Plan 2028 *']);
    assert.equal(await melding(p), '‘Plan 2028 (kopie)’ is verwijderd.');
    assert.equal(await sluitWaarschuwt(p), false);
    // een geopend bestand verwijderen: alleen uit de pagina, met een eigen tekst
    await p.klik('#knop-project');
    await p.wachtTot("document.getElementById('beheervenster').open");
    await p.klik('#knop-project-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    assert.deepEqual(await p.evalJs("[document.getElementById('vraag-kop').textContent, document.getElementById('vraag-uitleg').textContent]"), ['Project uit de pagina halen?', '‘Plan 2028’ gaat uit de pagina. Het bestand op je apparaat verandert niet.']);
    await p.klik('#vraag-weg');
    await p.wachtTot("!document.getElementById('geen-project').hidden");
    assert.deepEqual(await projecten(p), []);
    assert.equal(await melding(p), '‘Plan 2028’ is uit de pagina gehaald. Je bestand is niet veranderd.');
    assert.equal(fs.readdirSync(map).length, 1, 'verwijderen downloadt niets');
    // zonder map onthoudt de pagina niets (v17): een stijl kiezen maakt geen bestand en geen download
    await p.evalJs('(function () { const st = document.getElementById("stijl"); st.value = "compact"; st.dispatchEvent(new Event("change", { bubbles: true })); return 0; })()');
    assert.equal(await p.evalJs('document.body.dataset.stijl'), 'compact');
    assert.equal(fs.readdirSync(map).length, 1, 'geen instellingenbestand in de downloads');
    // zonder map is er geen bewaking: de timer loopt, maar doet niets (v16)
    await kies(p, [['plan.md', PLAN]]);
    await p.wachtTot("!document.getElementById('project').hidden && document.getElementById('project-titel').textContent === 'Plan 2027'");
    assert.deepEqual(await p.evalJs('window.__intervallen.map(function (i) { return i.ms; })'), [3000]);
    await p.evalJs("document.querySelector('.tl').dataset.merk = 'x'; window.__tik(); new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); })");
    assert.deepEqual(await p.evalJs("[document.querySelector('.tl').dataset.merk, document.getElementById('buiten').hidden, document.getElementById('projecten').textContent]"), ['x', true, 'Plan 2027']);
  });
});
