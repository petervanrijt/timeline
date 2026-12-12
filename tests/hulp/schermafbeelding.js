'use strict';
// Schermafbeeldingen van de pagina met synthetische voorbeeldgegevens, om zichtbare wijzigingen zelf te bekijken:
//
//   node tests/hulp/schermafbeelding.js [map]     standaard .tmp/schermafbeeldingen
//
// Maakt per stand een PNG: het startscherm, de tijdlijn in maanden en kwartalen (licht en donker), de telefoonbreedte
// (400 px), het taakvenster en een vraag, werken zonder map (losse bestanden, met Downloaden), de stijl Compact, en de pijlen om de volgorde te wijzigen. Van elke
// stijl komt er ook een pdf bij, zoals de browser die maakt bij Opslaan als pdf (ook vanuit een donker scherm, en van een
// project met veel taken). Gebruikt dezelfde browser en dezelfde vaste klok als de browsertests.
const fs = require('node:fs');
const path = require('node:path');
const { openPagina, browserPad } = require('./browser');
const { openMetNepMap, herlaadMetKiezer } = require('./nepmap');

const VOORBEELD = {
  'kantoor-verhuizen.md': '# Kantoor verhuizen\n\n| Taak | Begin | Einde | Status | Eigenaar | Toelichting | Fase | Na |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n| Locatie kiezen | 2026-09 | 2026-11 | klaar | Anna | Drie panden bezocht | Voorbereiding | |\n| Huurcontract | 2026-11 | 2027-01 | bezig | Bram | Wacht op de jurist | Voorbereiding | Locatie kiezen |\n| Contract getekend | 2027-01 | | gepland | Bram | | Voorbereiding | Huurcontract |\n| Budget vaststellen | 2026-09 | 2026-10 | bezig | Carla | Wacht op de directie | Voorbereiding | |\n| Inrichting ontwerpen | 2027-Q1 | 2027-Q2 | gepland | Carla | Werkplekken en vergaderruimtes | Verbouwing en inrichting | Contract getekend |\n| Verbouwing | 2027-04 | 2027-09 | gepland | Dirk | | Verbouwing en inrichting | Contract getekend |\n| ICT en netwerk | 2027-07 | 2027-10 | vertraagd | Emre | Bekabeling, wifi en telefonie | Verbouwing en inrichting | |\n| Kunst aan de muur | 2027-08 | 2027-09 | vervallen | | Budget geschrapt | Verbouwing en inrichting | |\n| Verhuizing | 2027-Q4 | 2027-Q4 | gepland | Anna | In twee weekenden | Verhuizen | Verbouwing |\n| Oude pand opleveren | 2028-01 | 2028-02 | gepland | Bram | | Verhuizen | Verhuizing |\n| Sleuteloverdracht | 2028-Q1 | | gepland | Anna | Mijlpaal in een kwartaal | Verhuizen | Oude pand opleveren |\n',
  'website-vernieuwen.md': '# Website vernieuwen\n\n| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n| Onderzoek | 2026-10 | 2026-12 | klaar | Fenna | Interviews met klanten |\n| Ontwerp | 2026-12 | 2027-03 | bezig | Fenna | |\n| Bouw | 2027-Q2 | 2027-Q3 | gepland | Gijs | |\n| Livegang | 2027-10 | 2027-10 | gepland | Gijs | |\n',
  'stuk.md': { bytes: [0x43, 0x61, 0x66, 0xE9] }
};

// een project met veel taken, om te zien hoe een afdruk over bladzijden loopt
const VEEL = '# Programma 2027\n\n| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n' + Array.from({ length: 45 }, function (_, i) {
  const van = i % 18, duur = 1 + i % 5;
  return '| Werkpakket ' + (i + 1) + ' | ' + (2027 + Math.floor(van / 12)) + '-' + String(van % 12 + 1).padStart(2, '0') + ' | ' + (2027 + Math.floor((van + duur) / 12)) + '-' + String((van + duur) % 12 + 1).padStart(2, '0') +
    ' | ' + ['gepland', 'bezig', 'klaar'][i % 3] + ' | ' + ['Anna', 'Bram', '', 'Carla'][i % 4] + ' | ' + (i % 6 ? '' : 'Afstemmen met de stuurgroep') + ' |';
}).join('\n') + '\n';

async function foto(p, map, naam) {
  // twee beeldjes wachten, zodat de browser de pagina in deze stand heeft getekend
  await p.evalJs('new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); })');
  const r = await p.cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(map, naam + '.png'), Buffer.from(r.result.data, 'base64'));
  console.log(path.join(map, naam + '.png'));
}

async function reeks(map, naam, breedte, hoogte, donker) {
  const p = await openPagina(breedte, hoogte, { donker: donker });
  try {
    if (!donker) await foto(p, map, naam + '-start');
    await openMetNepMap(p, VOORBEELD);
    await p.evalJs("document.getElementById('weergave-maanden').click(); 0");
    await foto(p, map, naam + '-maanden');
    await p.evalJs("document.getElementById('weergave-kwartalen').click(); 0");
    await foto(p, map, naam + '-kwartalen');
    await p.evalJs("document.querySelector('.tl-taak[data-nr=\"1\"]').click(); 0");
    await p.wachtTot("document.getElementById('taakvenster').open");
    await foto(p, map, naam + '-taakvenster');
    await p.evalJs("document.getElementById('taak-verwijder').click(); 0");
    await p.wachtTot("document.getElementById('vraag').open");
    await foto(p, map, naam + '-vraag');
    await p.evalJs("document.getElementById('vraag-annuleer').click(); document.getElementById('taakvenster').close(); document.querySelector('[data-act=\"hulp-open\"]').click(); 0");
    await foto(p, map, naam + '-hulp');
    if (p.fouten.length) throw new Error('fouten in de pagina: ' + p.fouten.join(' | '));
  } finally { await p.sluit(); }
}

// werken zonder map: de browser kent geen map-kiezer; de voorbeeldbestanden komen via het bestandsveld binnen
async function zonderMap(map, naam, breedte, hoogte, donker) {
  const p = await openPagina(breedte, hoogte, { donker: donker });
  try {
    await herlaadMetKiezer(p, false);
    await foto(p, map, naam + '-zondermap-start');
    const lijst = Object.keys(VOORBEELD).map(function (n) { return [n, VOORBEELD[n]]; });
    await p.evalJs('(function (lijst) { const dt = new DataTransfer(); lijst.forEach(function (b) { dt.items.add(new File([typeof b[1] === "string" ? b[1] : new Uint8Array(b[1].bytes)], b[0])); });' +
      ' const veld = document.getElementById("bestanden"); veld.files = dt.files; veld.dispatchEvent(new Event("change", { bubbles: true })); return 0; })(' + JSON.stringify(lijst) + ')');
    await p.wachtTot("document.body.dataset.map === 'bestanden' && !document.getElementById('project').hidden");
    await p.klik('#knop-taak-nieuw');
    await p.evalJs("document.getElementById('taak-naam').value = 'Nieuwe taak'; 0");
    await p.klik('#taak-bewaar');
    await p.wachtTot("!document.getElementById('taakvenster').open");
    await foto(p, map, naam + '-zondermap-project');
    await p.klik('#zijbalk [data-act="bestanden-kies"]');
    await p.wachtTot("document.getElementById('vraag').open");
    await foto(p, map, naam + '-zondermap-vraag');
    if (p.fouten.length) throw new Error('fouten in de pagina: ' + p.fouten.join(' | '));
  } finally { await p.sluit(); }
}

const kiesStijl = function (p, stijl) {
  return p.evalJs('(function () { const s = document.getElementById("stijl"); s.value = ' + JSON.stringify(stijl) + '; s.dispatchEvent(new Event("change", { bubbles: true })); return 0; })()');
};
// de pdf die de browser maakt bij afdrukken naar pdf, met de instellingen van het afdrukvenster zoals ze standaard staan
async function pdf(p, map, naam, achtergrond) {
  const r = await p.cdp('Page.printToPDF', { preferCSSPageSize: true, printBackground: !!achtergrond });
  fs.writeFileSync(path.join(map, naam + '.pdf'), Buffer.from(r.result.data, 'base64'));
  console.log(path.join(map, naam + '.pdf'));
}

async function stijlen(map, naam, breedte, hoogte, donker) {
  const p = await openPagina(breedte, hoogte, { donker: donker });
  try {
    await openMetNepMap(p, Object.assign({ 'programma.md': VEEL }, VOORBEELD));
    await p.klik('#projecten [data-naam="kantoor-verhuizen.md"]');
    await pdf(p, map, naam + '-standaard');
    await kiesStijl(p, 'compact');
    await p.evalJs("document.getElementById('weergave-maanden').click(); 0");
    await foto(p, map, naam + '-compact-maanden');
    await p.evalJs("document.getElementById('weergave-kwartalen').click(); 0");
    await foto(p, map, naam + '-compact-kwartalen');
    await pdf(p, map, naam + '-compact');
    // met de instelling Achtergrondafbeeldingen aan
    await pdf(p, map, naam + '-compact-achtergrond', true);
    await p.klik('.tl-taak[data-nr="1"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    await foto(p, map, naam + '-compact-taakvenster');
    await p.evalJs("document.getElementById('taakvenster').close(); 0");
    await p.klik('#projecten [data-naam="programma.md"]');
    await foto(p, map, naam + '-compact-veel');
    await pdf(p, map, naam + '-compact-veel');
    await kiesStijl(p, 'standaard');
    await foto(p, map, naam + '-standaard-veel');
    await pdf(p, map, naam + '-standaard-veel');
    // Presentatie (v14): de tijdlijn in maanden en in kwartalen, de lijst, en een pdf
    await p.klik('#projecten [data-naam="kantoor-verhuizen.md"]');
    await kiesStijl(p, 'presentatie');
    await foto(p, map, naam + '-presentatie-kwartalen');
    await p.evalJs("document.getElementById('weergave-maanden').click(); 0");
    await foto(p, map, naam + '-presentatie-maanden');
    await p.evalJs("document.getElementById('beeld-lijst').click(); 0");
    await foto(p, map, naam + '-presentatie-lijst');
    await p.evalJs("document.getElementById('beeld-tijdlijn').click(); document.getElementById('weergave-kwartalen').click(); 0");
    if (!donker && breedte > 1000) await pdf(p, map, naam + '-presentatie');
    if (p.fouten.length) throw new Error('fouten in de pagina: ' + p.fouten.join(' | '));
  } finally { await p.sluit(); }
}

// de pijlen om de volgorde te wijzigen: bij de taak die je aanwijst, en op een scherm zonder aanwijzer (telefoon) na een tik
// op Volgorde
async function pijlen(map, naam, breedte, hoogte, aanraak) {
  const p = await openPagina(breedte, hoogte);
  try {
    await openMetNepMap(p, VOORBEELD);
    if (aanraak) {
      await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
      await foto(p, map, naam + '-aanraak');
      await p.klik('#knop-volgorde');
    }
    for (const stijl of ['standaard', 'compact']) {
      await kiesStijl(p, stijl);
      if (!aanraak) {
        const m = await p.evalJs("(function () { const b = document.querySelector('.tl-rij[data-nr=\"1\"] .tl-naam').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()");
        await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m[0], y: m[1] });
      }
      await foto(p, map, naam + '-' + stijl + '-pijlen');
    }
    if (p.fouten.length) throw new Error('fouten in de pagina: ' + p.fouten.join(' | '));
  } finally { await p.sluit(); }
}

// de lijst (v13), het filter (v11) en gekozen jaren (v12): in beide stijlen, en de lijst ook als pdf
async function beelden(map, naam, breedte, hoogte, donker) {
  const p = await openPagina(breedte, hoogte, { donker: donker });
  const kies = function (id, waarde) { return p.evalJs('(function () { const s = document.getElementById(' + JSON.stringify(id) + '); s.value = ' + JSON.stringify(waarde) + '; s.dispatchEvent(new Event("input", { bubbles: true })); return 0; })()'); };
  try {
    await openMetNepMap(p, VOORBEELD);
    await kies('periode-van', '2027');
    await kies('periode-tot', '2027');
    await foto(p, map, naam + '-jaren');
    await kies('periode-van', '');
    await kies('periode-tot', '');
    await kies('filter-status', 'open');
    await kies('sorteer', 'einde');
    await foto(p, map, naam + '-filter');
    await kies('filter-status', '');
    await kies('sorteer', '');
    await p.klik('#beeld-lijst');
    for (const stijl of ['standaard', 'compact']) {
      await kiesStijl(p, stijl);
      await foto(p, map, naam + '-' + stijl + '-lijst');
    }
    if (!donker && breedte > 1000) await pdf(p, map, naam + '-lijst', false);
    // het venster Project (v15) en de vraag bij het verwijderen
    await kiesStijl(p, 'standaard');
    await p.klik('#beeld-tijdlijn');
    await p.klik('#knop-project');
    await p.wachtTot("document.getElementById('beheervenster').open");
    await foto(p, map, naam + '-project');
    await p.klik('#knop-project-verwijder');
    await p.wachtTot("document.getElementById('vraag').open");
    await foto(p, map, naam + '-project-vraag');
    await p.klik('#vraag-annuleer');
    // de balk van de bewaking (v16): het bestand is buiten de pagina gewijzigd terwijl er eigen werk staat
    await p.wachtTot("!document.getElementById('vraag').open");
    await p.klik('#knop-project');
    await p.wachtTot("document.getElementById('beheervenster').open");
    await p.evalJs("document.getElementById('beheer-naam').value = 'Kantoor verhuizen 2027'; document.querySelector('#beheervenster form').requestSubmit(); 0");
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Kantoor verhuizen 2027'");
    await p.evalJs("window.__map.zetVanBuiten('kantoor-verhuizen.md', window.__map.bestanden['kantoor-verhuizen.md'] + '\\nvan buiten\\n'); window.__tik(); 0");
    await p.wachtTot("!document.getElementById('buiten').hidden");
    await foto(p, map, naam + '-buiten');
    if (p.fouten.length) throw new Error('fouten in de pagina: ' + p.fouten.join(' | '));
  } finally { await p.sluit(); }
}

(async function () {
  if (!browserPad()) { console.log('geen Chromium-browser gevonden: geen schermafbeeldingen'); return; }
  const map = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', '.tmp', 'schermafbeeldingen'));
  fs.mkdirSync(map, { recursive: true });
  await reeks(map, 'licht', 1280, 800, false);
  await reeks(map, 'donker', 1280, 800, true);
  await reeks(map, 'telefoon', 400, 800, false);
  await zonderMap(map, 'telefoon', 400, 800, false);
  await zonderMap(map, 'licht', 1280, 800, false);
  await zonderMap(map, 'donker', 400, 800, true);
  await stijlen(map, 'licht', 1280, 800, false);
  await stijlen(map, 'donker', 1280, 800, true);
  await stijlen(map, 'telefoon', 400, 800, false);
  await pijlen(map, 'licht', 1280, 800, false);
  await pijlen(map, 'telefoon', 400, 800, true);
  await beelden(map, 'licht', 1280, 800, false);
  await beelden(map, 'donker', 1280, 800, true);
  await beelden(map, 'telefoon', 400, 800, false);
})().catch(function (e) { console.error(e); process.exit(1); });
