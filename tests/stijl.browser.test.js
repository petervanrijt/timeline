'use strict';
// De stijlen (Standaard en Compact) en afdrukken of bewaren als pdf, in een echte browser: de keuze rechtsboven, wat
// Compact met de pagina doet (gemeten), en wat er op papier komt. De pdf maakt de browser zelf (Page.printToPDF, wat
// Opslaan als pdf in het afdrukvenster ook doet); hij blijft in het geheugen van de test. Alle gegevens zijn synthetisch.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openPagina, browserPad } = require('./hulp/browser');
const { openMetNepMap } = require('./hulp/nepmap');

const overslaan = browserPad() ? false : 'geen Chromium-browser gevonden';

const KOP = '| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n';
// Livegang heeft geen eigenaar en geen toelichting; Kantoor loopt over vier jaar (standaard in kwartalen)
const WEBSITE = '# Website vernieuwen\n\n' + KOP + '| Ontwerp | 2026-10 | 2027-01 | bezig | Anna | Eerste schetsen |\n| Bouw | 2027-Q1 | 2027-Q2 | gepland | Bram | |\n| Livegang | 2027-07 | 2027-07 | klaar | | |\n';
const KANTOOR = '# Kantoor verhuizen\n\n| Taak | Begin | Einde |\n| --- | --- | --- |\n| Zoeken | 2026-09 | 2029-02 |\n';
// genoeg taken voor meer dan één bladzijde
const VEEL = '# Programma 2027\n\n' + KOP + Array.from({ length: 45 }, function (_, i) {
  return '| Werkpakket ' + (i + 1) + ' | 2027-' + String(i % 12 + 1).padStart(2, '0') + ' | 2028-' + String(i % 12 + 1).padStart(2, '0') + ' | ' + ['gepland', 'bezig', 'klaar'][i % 3] + ' | ' + ['Anna', 'Bram', ''][i % 3] + ' | |';
}).join('\n') + '\n';

async function metMap(bestanden, f, breedte, hoogte, opties) {
  const p = await openPagina(breedte || 1280, hoogte || 800, opties);
  try {
    if (bestanden) await openMetNepMap(p, bestanden);
    await f(p);
    assert.deepEqual(p.fouten, [], 'de pagina gaf fouten');
    assert.deepEqual(p.console.filter(function (c) { return c.soort === 'error' || c.soort === 'warning'; }), [], 'de console is schoon');
  } finally { await p.sluit(); }
}
const q = function (x) { return JSON.stringify(x); };
const tekst = function (p, sel) { return p.evalJs('document.querySelector(' + q(sel) + ').textContent'); };
const zichtbaar = function (p, sel) { return p.evalJs('(function () { const e = document.querySelector(' + q(sel) + '); return !!e && e.getClientRects().length > 0; })()'); };
const stijl = function (p) { return p.evalJs("document.body.dataset.stijl + ':' + document.getElementById('stijl').value"); };
// de gebruiker kiest een stijl in de keuzelijst
const kies = function (p, sleutel) {
  return p.evalJs('(function () { const s = document.getElementById("stijl"); s.value = ' + q(sleutel) + '; s.dispatchEvent(new Event("change", { bubbles: true })); return 0; })()');
};
const css = function (p, sel, eigenschap, pseudo) { return p.evalJs('getComputedStyle(document.querySelector(' + q(sel) + ')' + (pseudo ? ', ' + q(pseudo) : '') + ')[' + q(eigenschap) + ']'); };
// de maten van de pagina, als losse getallen: [links, rechts, boven, onder] per onderdeel
const METING = `(function () {
  const r = function (e) { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
  const alle = function (sel) { return Array.from(document.querySelectorAll(sel)).map(r); };
  return {
    balk: r(document.querySelector('.balk')), knoppen: alle('.balk > *'), zijbalk: r(document.getElementById('zijbalk')), titel: r(document.getElementById('project-titel')),
    acties: alle('.projectacties button'), tl: r(document.querySelector('.tl')), kop: r(document.querySelector('.tl-kop')), rijen: alle('.tl-rij'), namen: alle('.tl-naam'),
    taken: alle('.tl-taak'), statussen: alle('.tl-meta .status'), eigenaren: alle('.tl-eigenaar'), balken: alle('.tl-balk'), kolommen: alle('.tl-kolom'), sporen: alle('.tl-spoor'),
    legenda: r(document.querySelector('.legenda')),
    schuift: document.querySelector('.tl-rol').scrollWidth - document.querySelector('.tl-rol').clientWidth,
    paginaBreder: document.documentElement.scrollWidth - window.innerWidth
  };
})()`;
const hoogte = function (r) { return r[3] - r[2]; };
const breedte = function (r) { return r[1] - r[0]; };
const bijna = function (a, b, marge, wat) { assert.ok(Math.abs(a - b) <= marge, wat + ': ' + a + ' is niet ' + b + ' (±' + marge + ')'); };

test('de stijlkeuze staat rechtsboven, met Standaard, Compact en Presentatie; de pagina begint op Standaard', { skip: overslaan }, async function () {
  await metMap(null, async function (p) {
    assert.equal(await stijl(p), 'standaard:standaard');
    assert.deepEqual(await p.evalJs("Array.from(document.getElementById('stijl').options).map(function (o) { return o.value + '=' + o.textContent; })"), ['standaard=Standaard', 'compact=Compact', 'presentatie=Presentatie']);
    assert.equal(await tekst(p, 'label[for="stijl"] .op-breed'), 'Stijl');
    // in de bovenste balk, rechts van het midden, voor Afdrukken, Hulp en de versie
    const plek = await p.evalJs("(function () { const x = function (s) { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; }; return { balk: x('.balk'), stijl: x('#stijl'), afdruk: x('#knop-afdrukken'), hulp: x('[data-act=\"hulp-open\"]'), versie: x('#versie') }; })()");
    assert.ok(plek.stijl[0] > 640 && plek.stijl[2] >= plek.balk[2] && plek.stijl[3] <= plek.balk[3], 'de keuzelijst staat rechts in de balk: ' + plek.stijl);
    assert.ok(plek.stijl[1] <= plek.afdruk[0] && plek.afdruk[1] <= plek.hulp[0] && plek.hulp[1] <= plek.versie[0] && plek.versie[1] <= 1280, 'de volgorde: Stijl, Afdrukken, Hulp, versie');
    // de stijl is al te kiezen voordat er iets is geopend; afdrukken kan pas met een project
    assert.equal(await p.evalJs("document.getElementById('knop-afdrukken').disabled"), true);
    await kies(p, 'compact');
    assert.equal(await stijl(p), 'compact:compact');
    assert.equal(await css(p, 'body', 'fontSize'), '13px');
    assert.equal(await zichtbaar(p, '#start'), true);
    // een waarde die niet bestaat wordt de standaard
    await p.evalJs("(function () { const s = document.getElementById('stijl'), o = document.createElement('option'); o.value = 'groot'; o.textContent = 'Groot'; s.appendChild(o); s.value = 'groot'; s.dispatchEvent(new Event('change', { bubbles: true })); return 0; })()");
    assert.equal(await stijl(p), 'standaard:standaard');
  });
});

test('Compact: één regel per taak en alles dichter op elkaar; terug naar Standaard is precies zoals het was', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await p.evalJs("document.getElementById('weergave-maanden').click(); 0");
    const voor = await p.evalJs(METING);
    assert.equal(voor.rijen.length, 3);
    voor.rijen.forEach(function (r) { assert.ok(hoogte(r) >= 54, 'Standaard: een rij is minstens 54 px hoog (' + hoogte(r) + ')'); });
    assert.equal(await css(p, '.tl-naam', 'flexDirection'), 'column');

    await kies(p, 'compact');
    const m = await p.evalJs(METING);
    // elke rij is één regel
    m.rijen.forEach(function (r) { bijna(hoogte(r), 25, 1, 'Compact: de hoogte van een rij'); });
    assert.ok(hoogte(m.tl) < hoogte(voor.tl) * 0.5, 'de tijdlijn is minder dan half zo hoog: ' + hoogte(m.tl) + ' tegen ' + hoogte(voor.tl));
    assert.ok(hoogte(m.kop) < hoogte(voor.kop), 'de kop is lager');
    m.rijen.forEach(function (rij, i) {
      const naam = m.namen[i], taak = m.taken[i], stip = m.statussen[i];
      // de stip van de status, dan de naam, op één regel en links in het vak
      bijna(breedte(stip), 9, 0.1, 'de stip is 9 px breed');
      bijna(hoogte(stip), 9, 0.1, 'de stip is 9 px hoog');
      bijna(stip[0], naam[0] + 5, 0.6, 'de stip staat links in het vak (rij ' + i + ')');
      bijna(taak[0], stip[1] + 5, 0.6, 'de naam staat direct na de stip (rij ' + i + ')');
      assert.ok(taak[2] >= rij[2] && taak[3] <= rij[3] && stip[2] >= taak[2] && stip[3] <= taak[3], 'stip en naam staan op dezelfde regel (rij ' + i + ')');
    });
    // de eigenaar rechts op dezelfde regel; een taak zonder eigenaar heeft er geen
    assert.equal(m.eigenaren.length, 2);
    m.eigenaren.forEach(function (e, i) {
      bijna(e[1], m.namen[i][1] - 5 - 1, 0.6, 'de eigenaar staat rechts in het vak');
      assert.ok(e[0] >= m.taken[i][1] && e[2] >= m.rijen[i][2] && e[3] <= m.rijen[i][3], 'de eigenaar staat na de naam, op dezelfde regel');
    });
    // de stip heeft de kleur van de status en toont geen tekst; periode en toelichting staan niet meer onder de naam
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-meta .status')).map(function (e) { const s = getComputedStyle(e); return s.backgroundColor + ' ' + s.color; })"),
      ['rgb(31, 95, 191) rgba(0, 0, 0, 0)', 'rgb(230, 235, 242) rgba(0, 0, 0, 0)', 'rgb(43, 122, 87) rgba(0, 0, 0, 0)']);
    assert.equal(await zichtbaar(p, '.tl-wanneer'), false);
    assert.equal(await zichtbaar(p, '.tl-toelichting'), false);
    assert.equal(await css(p, '.tl-eigenaar', 'content', '::before'), 'none', 'geen los scheidingsteken voor de eigenaar');
    // de taken, hun volgorde en hun balken zijn dezelfde; de balken liggen nog precies op hun kolommen
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-taak')).map(function (e) { return e.textContent; })"), ['Ontwerp', 'Bouw', 'Livegang']);
    assert.equal(m.balken.length, 3);
    const kolom = breedte(m.kolommen[0]);
    bijna(m.balken[0][0], m.kolommen[9][0] + 2, 0.6, 'Ontwerp begint in oktober 2026');
    bijna(m.balken[0][1], m.kolommen[12][1] - 2, 0.6, 'Ontwerp loopt tot en met januari 2027');
    bijna(breedte(m.balken[2]), kolom - 4, 0.6, 'Livegang is één maand breed');
    m.balken.forEach(function (b, i) {
      bijna(hoogte(b), 16, 0.1, 'een balk is 16 px hoog');
      bijna((b[2] + b[3]) / 2, (m.sporen[i][2] + m.sporen[i][3]) / 2, 0.6, 'de balk staat midden in zijn rij');
    });
    assert.equal(await tekst(p, '.tl-balk[data-nr="1"] span'), 'Q1 – Q2 2027', 'de periode staat nog in de balk');
    assert.match(await p.evalJs("document.querySelector('.tl-balk[data-nr=\"0\"]').title"), /^Ontwerp\nokt 2026 – jan 2027\nBezig · Anna\nEerste schetsen$/, 'wijs je de balk aan, dan zie je alles van de taak');
    // de rest van de pagina: smallere kolom met namen en zijbalk, lagere knoppen, kleinere letters
    bijna(breedte(m.namen[0]), 210, 0.6, 'de kolom met namen');
    bijna(breedte(m.zijbalk), 190, 0.6, 'de zijbalk');
    m.acties.forEach(function (k) { assert.ok(hoogte(k) <= 26.5, 'een knop is 26 px hoog (' + hoogte(k) + ')'); });
    assert.ok(hoogte(m.balk) < hoogte(voor.balk), 'de bovenste balk is lager');
    assert.deepEqual([await css(p, 'body', 'fontSize'), await css(p, '#project-titel', 'fontSize'), await css(p, '.tl-taak', 'fontSize'), await css(p, '.tl-kolom', 'fontSize'), await css(p, '.tl-balk', 'fontSize')], ['13px', '16px', '12px', '11px', '11px']);
    assert.ok(m.paginaBreder <= 0 && m.schuift === 0, 'alles past zonder schuiven');
    // de legenda blijft de statussen met hun naam tonen
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.legenda .status')).map(function (e) { return e.textContent + ':' + (e.getBoundingClientRect().width > 30); })"), ['Gepland:true', 'Bezig:true', 'Vertraagd:true', 'Klaar:true', 'Vervallen:true']);

    // terug naar Standaard: precies de maten van eerst
    await kies(p, 'standaard');
    assert.equal(await stijl(p), 'standaard:standaard');
    assert.deepEqual(await p.evalJs(METING), voor);
  });
});

test('de stijl blijft bij een ander project, een andere weergave en een wijziging; een taak open je zoals altijd', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    assert.equal(await tekst(p, '#project-titel'), 'Kantoor verhuizen');
    await kies(p, 'compact');
    // kwartalen in Compact: een kwartaal is minstens 40 px breed
    assert.equal(await p.evalJs("document.querySelector('.tl').dataset.weergave"), 'kwartalen');
    assert.equal(await css(p, '.tl', 'minWidth'), (210 + 16 * 40) + 'px', 'de kolom met namen en zestien kwartalen');
    await p.klik('#projecten [data-naam="website.md"]');
    await p.wachtTot("document.getElementById('project-titel').textContent === 'Website vernieuwen'");
    assert.equal(await stijl(p), 'compact:compact');
    await p.klik('#weergave-kwartalen');
    assert.equal(await stijl(p), 'compact:compact');
    bijna(hoogte((await p.evalJs(METING)).rijen[0]), 25, 1, 'nog steeds één regel per taak');
    // de naam en de balk openen het taakvenster, ook in Compact
    await p.klik('.tl-taak[data-nr="1"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value"), 'Bouw');
    await p.evalJs('(function () { document.getElementById("taak-naam").value = "Bouwen"; document.querySelector("#taakvenster form").requestSubmit(); return 0; })()');
    await p.wachtTot("!document.getElementById('taakvenster').open && document.querySelector('.tl-taak[data-nr=\"1\"]').textContent === 'Bouwen'");
    assert.equal(await stijl(p), 'compact:compact');
    await p.klik('.tl-balk[data-nr="0"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
    assert.equal(await p.evalJs("document.getElementById('taak-naam').value"), 'Ontwerp');
    // het venster past, en is zelf ook compacter
    const v = await p.evalJs("(function () { const r = document.getElementById('taakvenster').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()");
    assert.ok(v[0] >= 0 && v[1] >= 0 && v[2] <= 1280 && v[3] <= 800, 'het taakvenster past: ' + v);
    assert.equal(await css(p, '#taakvenster .venster', 'paddingTop'), '14px');
    await p.klik('#taakvenster [data-act="venster-sluit"]');
    // de stijl is geen wijziging van het project: er is alleen de taak die is hernoemd
    assert.equal(await tekst(p, '#project-info'), '3 taken · 2026 – 2027 · niet opgeslagen');
    assert.equal(await p.evalJs("window.__map.bestanden['website.md']"), WEBSITE, 'het bestand is niet aangeraakt');
  });
});

test('Compact in donker: dezelfde donkere kleuren', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await kies(p, 'compact');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-balk')).map(function (e) { return getComputedStyle(e).backgroundColor; })"), ['rgb(47, 111, 214)', 'rgb(38, 52, 68)', 'rgb(35, 112, 79)']);
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-meta .status')).map(function (e) { return getComputedStyle(e).backgroundColor; })"), ['rgb(47, 111, 214)', 'rgb(38, 52, 68)', 'rgb(35, 112, 79)']);
    assert.equal(await css(p, '.tl-naam', 'backgroundColor'), 'rgb(24, 33, 43)');
    assert.equal(await css(p, '#stijl', 'backgroundColor'), 'rgb(24, 33, 43)');
    assert.equal(await css(p, '#stijl', 'color'), 'rgb(230, 235, 241)');
  }, 1280, 800, { donker: true });
});

test('telefoonbreedte: de bovenste balk blijft één rij, in elke stijl; Afdrukken toont alleen de printer', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    for (const sleutel of ['standaard', 'compact', 'presentatie']) {
      await kies(p, sleutel);
      const m = await p.evalJs(METING);
      assert.ok(m.paginaBreder <= 0, sleutel + ': de pagina schuift niet opzij');
      // het merk, de keuzelijst, Afdrukken, Hulp en de versie op één rij; de melding eronder
      const rij = await p.evalJs("['.merk', '#stijl', '#knop-afdrukken', '[data-act=\"hulp-open\"]', '#versie'].map(function (s) { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, (r.top + r.bottom) / 2]; })");
      rij.forEach(function (r, i) {
        bijna(r[2], rij[0][2], 1, sleutel + ': onderdeel ' + i + ' van de balk staat op dezelfde rij');
        assert.ok(r[0] >= 0 && r[1] <= 400 && (i === 0 || r[0] >= rij[i - 1][1]), sleutel + ': onderdeel ' + i + ' past naast het vorige: ' + r);
      });
      assert.equal(await zichtbaar(p, '#knop-afdrukken .op-breed'), false, 'de tekst van de knop is weg');
      assert.equal(await zichtbaar(p, 'label[for="stijl"] .op-breed'), false);
      assert.equal(await zichtbaar(p, '#knop-afdrukken svg'), true, 'de printer staat er');
      assert.match(await p.evalJs("document.getElementById('knop-afdrukken').title"), /^Afdrukken of bewaren als pdf/);
      assert.equal(await p.evalJs("document.getElementById('stijl').getAttribute('aria-label')"), 'Stijl');
      bijna(breedte(m.namen[0]), { standaard: 170, compact: 150, presentatie: 190 }[sleutel], 0.6, sleutel + ': de kolom met namen');
      if (sleutel === 'compact') {
        // de naam wordt afgekapt voordat de eigenaar dat wordt
        assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-eigenaar')).map(function (e) { return e.scrollWidth <= e.clientWidth; })"), [true, true]);
        m.rijen.forEach(function (r) { bijna(hoogte(r), 25, 1, 'één regel per taak'); });
      }
    }
  }, 400, 800);
});

test('Afdrukken / pdf: de knop vraagt de browser om een afdruk, en alleen met een project open', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    // in de test opent er geen afdrukvenster: de pagina telt hoe vaak erom is gevraagd
    await p.evalJs('window.__afdruk = []; window.print = function () { window.__afdruk.push(document.body.dataset.stijl); }; 0');
    assert.equal(await tekst(p, '#knop-afdrukken .op-breed'), 'Afdrukken / pdf');
    assert.equal(await p.evalJs("document.getElementById('knop-afdrukken').disabled"), false);
    await p.klik('#knop-afdrukken');
    assert.deepEqual(await p.evalJs('window.__afdruk'), ['standaard']);
    await kies(p, 'compact');
    await p.klik('#knop-afdrukken');
    assert.deepEqual(await p.evalJs('window.__afdruk'), ['standaard', 'compact'], 'de afdruk is in de gekozen stijl');
    assert.equal(await p.evalJs("document.getElementById('melding').className"), 'melding', 'geen foutmelding');
    // een pdf krijgt de titel van de pagina als naam: tijdens het afdrukken is dat alleen de naam van het project
    await p.klik('#knop-taak-nieuw');
    await p.evalJs('(function () { document.getElementById("taak-naam").value = "Nazorg"; document.querySelector("#taakvenster form").requestSubmit(); return 0; })()');
    await p.wachtTot("document.title === '● Website vernieuwen – Timeline'");
    await p.evalJs("window.dispatchEvent(new Event('beforeprint')); 0");
    assert.equal(await p.evalJs('document.title'), 'Website vernieuwen');
    await p.evalJs("window.dispatchEvent(new Event('afterprint')); 0");
    assert.equal(await p.evalJs('document.title'), '● Website vernieuwen – Timeline');
    assert.equal(await stijl(p), 'compact:compact');
  });
  // zonder project (een lege map) is er niets om af te drukken
  await metMap({}, async function (p) {
    await p.evalJs('window.__afdruk = 0; window.print = function () { window.__afdruk++; }; 0');
    assert.equal(await zichtbaar(p, '#geen-project'), true);
    assert.equal(await p.evalJs("document.getElementById('knop-afdrukken').disabled"), true);
    await p.evalJs("document.getElementById('knop-afdrukken').click(); window.dispatchEvent(new Event('beforeprint')); window.dispatchEvent(new Event('afterprint')); 0");
    assert.equal(await p.evalJs('window.__afdruk'), 0);
    assert.equal(await p.evalJs('document.title'), 'Timeline');
  });
});

test('op papier: de gekozen stijl, zonder balk en knoppen, en altijd in lichte kleuren', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    for (const sleutel of ['standaard', 'compact']) {
      await p.cdp('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
      await kies(p, sleutel);
      assert.equal(await css(p, '.tl-naam', 'backgroundColor'), 'rgb(24, 33, 43)', 'op het scherm is de pagina donker');
      // het papier, vanaf een donker scherm
      await p.cdp('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
      for (const sel of ['.balk', '#stijl', '#knop-afdrukken', '#zijbalk', '.projectacties']) assert.equal(await zichtbaar(p, sel), false, sleutel + ': ' + sel + ' komt niet op papier');
      for (const sel of ['#project-titel', '#project-info', '#tijdlijn .tl-balk', '.legenda']) assert.equal(await zichtbaar(p, sel), true, sleutel + ': ' + sel + ' komt op papier');
      const m = await p.evalJs(METING);
      assert.ok(m.schuift === 0 && m.paginaBreder <= 0, sleutel + ': de tijdlijn past op de breedte van het papier');
      m.rijen.forEach(function (r) { assert.ok(sleutel === 'compact' ? hoogte(r) <= 26 : hoogte(r) >= 54, sleutel + ': op papier is een rij ' + hoogte(r) + ' px hoog'); });
      assert.deepEqual([await css(p, 'body', 'color'), await css(p, '.tl-naam', 'backgroundColor'), await css(p, '.tl-balk', 'backgroundColor'), await css(p, '.tl-spoor', 'backgroundColor', '::before'), await css(p, ':root', 'colorScheme')],
        ['rgb(27, 39, 51)', 'rgb(255, 255, 255)', 'rgb(31, 95, 191)', 'rgb(217, 72, 15)', 'light'], sleutel + ': de lichte kleuren');
      // kleuren die de betekenis dragen komen ook op papier als de browser achtergronden weglaat
      for (const sel of ['.tl-balk', '.tl-meta .status', '.tl-spoor', '.tl-kolommen', '.legenda-vandaag']) assert.equal(await css(p, sel, 'printColorAdjust'), 'exact', sleutel + ': ' + sel);
    }
  });
});

test('een echte pdf uit de browser: liggend, met de naam van het project, en in Compact op minder bladzijden', { skip: overslaan }, async function () {
  await metMap({ 'programma.md': VEEL }, async function (p) {
    // wat Opslaan als pdf in het afdrukvenster maakt, met de instellingen zoals ze daar standaard staan
    const pdf = async function () {
      const r = await p.cdp('Page.printToPDF', { preferCSSPageSize: true, printBackground: false });
      const t = Buffer.from(r.result.data, 'base64').toString('latin1');
      assert.equal(t.slice(0, 5), '%PDF-');
      return {
        bladzijden: (t.match(/\/MediaBox \[[^\]]*\]/g) || []).map(function (b) { return b.match(/[\d.]+/g).map(Number); }),
        titel: (/\/Title \(([^)]*)\)/.exec(t) || [])[1]
      };
    };
    const standaard = await pdf();
    await kies(p, 'compact');
    const compact = await pdf();
    for (const uit of [standaard, compact]) {
      assert.ok(uit.bladzijden.length >= 1);
      uit.bladzijden.forEach(function (b) { assert.ok(b[2] > b[3], 'elke bladzijde ligt liggend: ' + b); });
      assert.equal(uit.titel, 'Programma 2027', 'de pdf heet naar het project');
    }
    assert.ok(standaard.bladzijden.length >= 4, 'Standaard: 45 taken beslaan ' + standaard.bladzijden.length + ' bladzijden');
    assert.ok(compact.bladzijden.length * 2 <= standaard.bladzijden.length, 'Compact past op hooguit de helft: ' + compact.bladzijden.length + ' tegen ' + standaard.bladzijden.length);
    // na het afdrukken is de titel van de pagina terug
    assert.equal(await p.evalJs('document.title'), 'Programma 2027 – Timeline');
    assert.equal(await stijl(p), 'compact:compact');
  });
});

/* ---- de stijl Presentatie (v14): groot en rustig, om te laten zien; wat wijzigt staat er niet ---- */
const TONEN = `(function () {
  const z = function (sel) { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0; };
  const f = function (sel) { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontSize : '-'; };
  return {
    zijbalk: z('#zijbalk'), filter: z('#filter'), ongedaan: z('#knop-ongedaan'), nieuw: z('#knop-taak-nieuw'), weg: z('#knop-weggooien'), opslaan: z('#knop-opslaan'),
    beeld: z('#beeld-lijst'), weergave: z('#weergave-maanden'), stijl: z('#stijl'), afdrukken: z('#knop-afdrukken'), hulp: z('[data-act="hulp-open"]'), legenda: z('.legenda'),
    letters: [f('body'), f('.tl-taak'), f('.tl-meta'), f('.tl-kolom'), f('.tl-jaar'), f('.tl-balk'), f('.status'), f('#project-titel')].join(' ')
  };
})()`;

test('Presentatie: grotere letters en hogere rijen, zonder de lijst met projecten, het filter en de knoppen om te wijzigen; terug naar Standaard is precies zoals het was', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE, 'kantoor.md': KANTOOR }, async function (p) {
    await p.klik('#projecten [data-naam="website.md"]');
    await p.klik('#weergave-maanden');
    const voor = await p.evalJs(METING), voorTonen = await p.evalJs(TONEN);
    assert.deepEqual(voorTonen, { zijbalk: true, filter: true, ongedaan: true, nieuw: true, weg: true, opslaan: true, beeld: true, weergave: true, stijl: true, afdrukken: true, hulp: true, legenda: true, letters: '14px 14px 12px 12px 14px 12px 11px 22px' });
    await kies(p, 'presentatie');
    assert.equal(await stijl(p), 'presentatie:presentatie');
    const m = await p.evalJs(METING);
    assert.deepEqual(await p.evalJs(TONEN), { zijbalk: false, filter: false, ongedaan: false, nieuw: false, weg: false, opslaan: false, beeld: true, weergave: true, stijl: true, afdrukken: true, hulp: true, legenda: true, letters: '16px 18px 14px 14px 18px 14px 13px 22px' });
    // hogere rijen en dikkere balken; de tijdlijn gebruikt de breedte van de zijbalk erbij
    m.rijen.forEach(function (r, i) { assert.ok(hoogte(r) >= 72 && hoogte(r) > hoogte(voor.rijen[i]), 'een rij is hoger: ' + hoogte(r)); });
    m.balken.forEach(function (b) { bijna(hoogte(b), 32, 0.1, 'een balk is 32 px hoog'); });
    bijna(breedte(m.namen[0]), 340, 0.6, 'de kolom met namen');
    assert.ok(m.tl[0] < voor.tl[0] - 200 && breedte(m.tl) > breedte(voor.tl) + 200, 'de tijdlijn begint links en is breder: ' + m.tl + ' tegenover ' + voor.tl);
    assert.ok(m.paginaBreder <= 0 && m.schuift <= 0, 'alles past zonder schuiven');
    // de balken staan nog op hun kolommen
    m.balken.forEach(function (b, i) {
      const spoor = m.sporen[i], kolom = breedte(spoor) / 24, vb = voor.balken[i], vs = voor.sporen[i], vk = breedte(vs) / 24;
      bijna((b[0] - spoor[0] - 2) / kolom, (vb[0] - vs[0] - 2) / vk, 0.02, 'het begin van balk ' + i + ' in kolommen');
      bijna((b[1] - spoor[0] + 2) / kolom, (vb[1] - vs[0] + 2) / vk, 0.02, 'het einde van balk ' + i + ' in kolommen');
    });
    // een klik op een balk of op de naam van een taak doet niets, en slepen ook niet
    const b = m.balken[1], x = (b[0] + b[1]) / 2, y = (b[2] + b[3]) / 2, muis = function (type, mx, knop) { return p.cdp('Input.dispatchMouseEvent', { type: type, x: mx, y: y, button: knop ? 'left' : 'none', buttons: knop ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }); };
    await muis('mouseMoved', x, false); await muis('mousePressed', x, true); await muis('mouseReleased', x, true);
    await muis('mousePressed', x, true);
    for (let i = 1; i <= 4; i++) await muis('mouseMoved', x + 30 * i, true);
    await muis('mouseReleased', x + 120, true);
    const t = m.taken[0];
    await p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: t[0] + 5, y: (t[2] + t[3]) / 2, button: 'left', clickCount: 1 });
    await p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: t[0] + 5, y: (t[2] + t[3]) / 2, button: 'left', clickCount: 1 });
    assert.deepEqual(await p.evalJs("[document.getElementById('taakvenster').open, 'website.md.concept' in window.__map.bestanden, document.body.dataset.sleep || '-', window.__geschreven.filter(function (n) { return n !== 'timeline-instellingen.json'; }).length]"), [false, false, '-', 0]);
    // Maanden of Kwartalen en Tijdlijn of Lijst kies je nog wel
    await p.klik('#weergave-kwartalen');
    assert.equal((await p.evalJs(METING)).kolommen.length, 8);
    await p.klik('#beeld-lijst');
    assert.deepEqual(await p.evalJs("[document.querySelectorAll('.lijst tbody tr').length, getComputedStyle(document.querySelector('.lijst td')).fontSize, getComputedStyle(document.querySelector('.lijst thead th')).fontSize, getComputedStyle(document.querySelector('.lijst .tl-taak')).pointerEvents]"), [3, '16px', '14px', 'none']);
    await p.klik('#beeld-tijdlijn');
    await p.klik('#weergave-maanden');
    // terug naar Standaard: precies zoals het was
    await kies(p, 'standaard');
    assert.deepEqual(await p.evalJs(METING), voor);
    assert.deepEqual(await p.evalJs(TONEN), voorTonen);
    // en dan werkt een klik op een balk weer
    await p.klik('.tl-balk[data-nr="1"]');
    await p.wachtTot("document.getElementById('taakvenster').open");
  });
});

test('Presentatie in het donker, met een filter dat blijft staan, op papier en op telefoonbreedte', { skip: overslaan }, async function () {
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    // eerst filteren, dan presenteren: het filter blijft gelden, ook al staat het zoekveld er niet
    await p.evalJs('(function () { const s = document.getElementById("filter-status"); s.value = "open"; s.dispatchEvent(new Event("input", { bubbles: true })); return 0; })()');
    await kies(p, 'presentatie');
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('.tl-rij .tl-taak')).map(function (e) { return e.textContent; })"), ['Ontwerp', 'Bouw']);
    assert.match(await tekst(p, '#project-info'), / · 2 van 3 getoond$/);
    // de kleuren zijn die van de pagina (donker): een stijl heeft geen eigen kleuren
    assert.equal(await css(p, 'body', 'backgroundColor'), await (async function () { await kies(p, 'standaard'); const k = await css(p, 'body', 'backgroundColor'); await kies(p, 'presentatie'); return k; })());
    assert.equal(await css(p, '.tl-naam', 'backgroundColor'), 'rgb(24, 33, 43)');
    // op papier: de grote letters, licht, en zonder knoppen
    await p.cdp('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    assert.deepEqual([await css(p, '.tl-taak', 'fontSize'), await zichtbaar(p, '.projectacties'), await zichtbaar(p, '.balk'), await css(p, '.tl-naam', 'backgroundColor')], ['18px', false, false, 'rgb(255, 255, 255)']);
    await p.cdp('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    const pdf = await p.cdp('Page.printToPDF', { preferCSSPageSize: true });
    assert.ok(Buffer.from(pdf.result.data, 'base64').length > 5000, 'er komt een pdf uit');
  }, 1280, 800, { donker: true });
  await metMap({ 'website.md': WEBSITE }, async function (p) {
    await kies(p, 'presentatie');
    const m = await p.evalJs(METING);
    assert.ok(m.paginaBreder <= 0, 'de pagina schuift niet opzij');
    bijna(breedte(m.namen[0]), 190, 0.6, 'de kolom met namen');
    assert.ok(m.schuift > 0, 'de tijdlijn zelf schuif je binnen haar kaart');
    assert.deepEqual([await zichtbaar(p, '#zijbalk'), await zichtbaar(p, '#knop-opslaan'), await zichtbaar(p, '#stijl'), await css(p, '.tl-taak', 'fontSize')], [false, false, true, '18px']);
  }, 400, 800);
});
