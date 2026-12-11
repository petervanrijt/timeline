'use strict';
// Rooktest: de hele pagina opbouwen in een nep-DOM. Laadt elk script zonder fout, en tekent de pagina een map met projecten?
const test = require('node:test');
const assert = require('node:assert/strict');
const { pagina, scripts } = require('./hulp/laad');

const PROJECT = '# Website vernieuwen\n\n| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n| Ontwerp | 2026-10 | 2027-01 | bezig | Anna | Eerste schetsen |\n| Bouw | 2027-Q1 | 2027-Q2 | gepland | Bram | |\n';

test('de hele pagina bouwt op in een nep-DOM, zonder fout', function () {
  const p = pagina();
  assert.equal(typeof p.TIMELINE.hulp.esc, 'function');
  assert.equal(typeof p.TIMELINE.gegevens.open, 'function');
  assert.equal(typeof p.TIMELINE.kern.tijdlijn.ontleed, 'function');
  assert.equal(typeof p.TIMELINE.tijdlijn.openMap, 'function');
  // zonder map: het startscherm staat er, het project niet
  assert.equal(p.element('start').hidden, false);
  assert.equal(p.element('project').hidden, true);
  assert.equal(p.document.body.dataset.map, 'geen');
  // zonder showDirectoryPicker (zoals in Firefox, Safari en op een telefoon): werken zonder map, met losse bestanden
  assert.equal(p.document.body.dataset.browser, 'bestanden');
});

test('elk script heeft een data-deel, in de afgesproken volgorde', function () {
  assert.deepEqual(scripts().map(function (s) { return s.deel; }), ['gedeeld', 'gegevens-kern', 'tijdlijn-kern', 'tijdlijn']);
});

test('met een nagebootste map tekent de pagina de projecten en de tijdlijn', async function () {
  const p = pagina({ metMap: true });
  const map = p.ctx.__maakNepMap({ 'website.md': PROJECT, 'leeg.md': '# Leeg project\n', 'notitie.txt': 'geen project' }, {});
  assert.equal(await p.TIMELINE.tijdlijn.openMap(map), true);
  assert.equal(p.document.body.dataset.map, 'schrijven');
  assert.equal(p.element('start').hidden, true);
  assert.equal(p.element('project').hidden, false);
  // de projecten staan op bestandsnaam; het eerste is geopend
  const lijst = p.element('projecten').innerHTML;
  assert.ok(lijst.indexOf('Leeg project') < lijst.indexOf('Website vernieuwen') && lijst.indexOf('Leeg project') >= 0, lijst);
  assert.ok(!/notitie/.test(lijst), 'alleen .md-bestanden zijn projecten');
  assert.equal(p.element('project-titel').textContent, 'Leeg project');
  assert.match(p.element('tijdlijn').innerHTML, /Nog geen taken/);
  // de klok van de tests staat op 29 november 2026: een leeg project toont dat jaar
  assert.equal(p.element('project-info').textContent, '0 taken · 2026');
});

test('een onleesbare map geeft een melding en opent niets', async function () {
  const p = pagina({ metMap: true });
  const map = p.ctx.__maakNepMap({ 'website.md': PROJECT }, {});
  p.ctx.__mapOnleesbaar = { testmap: true };
  assert.equal(await p.TIMELINE.tijdlijn.openMap(map), false);
  assert.equal(p.document.body.dataset.map, 'geen');
  assert.match(p.element('melding').textContent, /niet te lezen/);
  assert.equal(p.element('melding').className, 'melding fout');
});
