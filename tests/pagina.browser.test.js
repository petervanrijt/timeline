'use strict';
// De pagina in een echte browser, voordat er iets is geopend: openen, meten, licht en donker, het startscherm met en
// zonder map-kiezer, en de vensters Hulp en Versies. Alle gegevens zijn synthetisch.
const test = require('node:test');
const assert = require('node:assert/strict');
const { openPagina, browserPad } = require('./hulp/browser');
const { herlaadMetKiezer } = require('./hulp/nepmap');

const overslaan = browserPad() ? false : 'geen Chromium-browser gevonden';
async function metPagina(breedte, hoogte, opties, f) {
  const p = await openPagina(breedte, hoogte, opties);
  try {
    await f(p);
    assert.deepEqual(p.fouten, [], 'de pagina gaf fouten');
    assert.deepEqual(p.console.filter(function (c) { return c.soort === 'error' || c.soort === 'warning'; }), [], 'de console is schoon');
  } finally { await p.sluit(); }
}
const zichtbaar = function (sel) { return '(function () { const e = document.querySelector(' + JSON.stringify(sel) + '); return !!e && e.getClientRects().length > 0; })()'; };
const maten = function (sel) { return '(function () { const r = document.querySelector(' + JSON.stringify(sel) + ').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()'; };

[[1280, 800], [400, 800]].forEach(function (maat) {
  test('de pagina opent zonder fouten en past op ' + maat[0] + ' px breed', { skip: overslaan }, async function () {
    await metPagina(maat[0], maat[1], null, async function (p) {
      assert.equal(await p.evalJs('document.title'), 'Timeline');
      assert.equal(await p.evalJs('document.body.dataset.map'), 'geen');
      // de knop toont de bovenste versie uit de release notes
      assert.match(await p.evalJs("document.getElementById('versie').textContent"), /^v\d+$/);
      assert.equal(await p.evalJs("document.getElementById('versie').textContent"), await p.evalJs("document.querySelector('#releasenotes .versie').textContent"));
      assert.equal(await p.evalJs(zichtbaar('#start')), true);
      assert.equal(await p.evalJs(zichtbaar('#zijbalk')), false);
      assert.equal(await p.evalJs(zichtbaar('#project')), false);
      assert.equal(await p.evalJs('window.innerWidth'), maat[0]);
      assert.ok(await p.evalJs('document.documentElement.scrollWidth <= window.innerWidth'), 'de pagina schuift niet opzij');
      const balk = await p.evalJs(maten('.balk')), start = await p.evalJs(maten('#start'));
      assert.deepEqual([balk[0], balk[1], balk[2]], [0, 0, maat[0]], 'de balk loopt over de hele breedte');
      assert.ok(balk[3] >= 40 && balk[3] <= 90, 'de balk is ' + balk[3] + ' px hoog');
      assert.ok(start[0] >= 8 && start[2] <= maat[0] - 8 && start[1] >= balk[3], 'het startvak staat binnen het scherm: ' + start);
      assert.ok(Math.abs((start[0] + start[2]) / 2 - maat[0] / 2) <= 1, 'het startvak staat in het midden');
      assert.equal(await p.evalJs("getComputedStyle(document.body).fontSize"), '14px');
      assert.equal(await p.evalJs("getComputedStyle(document.querySelector('#start h1')).fontSize"), '22px');
    });
  });
});

test('licht en donker volgen het systeem', { skip: overslaan }, async function () {
  const kleuren = "(function () { const s = getComputedStyle(document.body), k = getComputedStyle(document.querySelector('.balk')); return [s.backgroundColor, s.color, k.backgroundColor]; })()";
  await metPagina(900, 600, null, async function (p) {
    assert.deepEqual(await p.evalJs(kleuren), ['rgb(243, 245, 248)', 'rgb(27, 39, 51)', 'rgb(255, 255, 255)']);
  });
  await metPagina(900, 600, { donker: true }, async function (p) {
    assert.deepEqual(await p.evalJs(kleuren), ['rgb(15, 21, 28)', 'rgb(230, 235, 241)', 'rgb(24, 33, 43)']);
  });
});

test('met showDirectoryPicker: Map kiezen; zonder: de uitleg, Bestanden kiezen en Nieuw project', { skip: overslaan }, async function () {
  await metPagina(1280, 800, null, async function (p) {
    await herlaadMetKiezer(p, true);
    assert.equal(await p.evalJs('document.body.dataset.browser'), 'map');
    assert.equal(await p.evalJs(zichtbaar('#start [data-act="map-kies"]')), true);
    assert.equal(await p.evalJs(zichtbaar('#start .let-op')), false);
    assert.equal(await p.evalJs(zichtbaar('#start [data-act="bestanden-kies"]')), false);
    // de gebruiker annuleert het kiezen: er gebeurt niets en er komt geen foutmelding
    await p.evalJs("document.querySelector('#start [data-act=\"map-kies\"]').click(); 0");
    // wacht tot de kiezer is gevraagd en de pagina het annuleren heeft verwerkt (geen vaste wachttijd)
    await p.wachtTot('window.__gevraagd === 1');
    await p.evalJs('new Promise(function (klaar) { setTimeout(klaar, 0); })');
    assert.equal(await p.evalJs('document.body.dataset.map'), 'geen');
    assert.equal(await p.evalJs("document.getElementById('melding').textContent"), '');
  });
  await metPagina(1280, 800, null, async function (p) {
    await herlaadMetKiezer(p, false);
    assert.equal(await p.evalJs('document.body.dataset.browser'), 'bestanden');
    assert.equal(await p.evalJs(zichtbaar('#start [data-act="map-kies"]')), false);
    assert.equal(await p.evalJs(zichtbaar('#start .let-op')), true);
    assert.match(await p.evalJs("document.querySelector('#start .let-op').textContent"), /kan niet rechtstreeks in een map werken.*opslaan wordt downloaden.*op de plaats van het oude/);
    assert.match(await p.evalJs("document.querySelector('#start .alleen-bestanden .zacht').textContent"), /Edge en Chrome.*Brave.*brave:\/\/flags.*File System Access API/);
    assert.deepEqual(await p.evalJs("Array.from(document.querySelectorAll('#start .start-knoppen button')).map(function (b) { return b.textContent + ':' + b.dataset.act + ':' + (b.getClientRects().length > 0); })"),
      ['Bestanden kiezen:bestanden-kies:true', 'Nieuw project:project-nieuw:true']);
    // alle bestanden zijn te kiezen: op een telefoon zijn .md-bestanden met een filter soms niet aan te tikken
    assert.equal(await p.evalJs("document.getElementById('bestanden').hasAttribute('accept')"), false);
    assert.equal(await p.evalJs("document.getElementById('bestanden').multiple"), true);
  });
});

test('Hulp en Versies: openen, passen in het scherm, sluiten met de knop en met Escape', { skip: overslaan }, async function () {
  for (const maat of [[1280, 800], [400, 700]]) {
    await metPagina(maat[0], maat[1], null, async function (p) {
      for (const venster of [['hulp', 'hulp-open', 'Hulp'], ['releasenotes', 'versies-open', 'Versies']]) {
        const open = "document.getElementById('" + venster[0] + "').open";
        assert.equal(await p.evalJs(open), false);
        await p.evalJs("document.querySelector('[data-act=\"" + venster[1] + "\"]').click(); 0");
        assert.equal(await p.evalJs(open), true);
        assert.equal(await p.evalJs("document.querySelector('#" + venster[0] + " h2').textContent"), venster[2]);
        const m = await p.evalJs(maten('#' + venster[0]));
        assert.ok(m[0] >= 0 && m[1] >= 0 && m[2] <= maat[0] && m[3] <= maat[1], venster[0] + ' past in het scherm: ' + m);
        assert.ok(await p.evalJs('document.documentElement.scrollWidth <= window.innerWidth'));
        await p.evalJs("document.querySelector('#" + venster[0] + " [data-act=\"venster-sluit\"]').click(); 0");
        assert.equal(await p.evalJs(open), false, 'gesloten met de knop');
        await p.evalJs("document.querySelector('[data-act=\"" + venster[1] + "\"]').click(); 0");
        await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await p.wachtTot('!' + open);
      }
      assert.match(await p.evalJs("document.querySelector('#releasenotes .release').textContent"), /^v\d+ \S/);
      assert.match(await p.evalJs("Array.from(document.querySelectorAll('#releasenotes .release')).pop().textContent"), /^v1 Eerste versie/);
    });
  }
});
