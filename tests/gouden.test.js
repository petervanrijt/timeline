'use strict';
// Golden masters: de uitkomst van nu moet gelijk zijn aan wat in tests/gouden/*.json is vastgelegd.
// Wijkt er iets af en is dat de bedoeling, leg dan opnieuw vast met: node tests/gouden/maak.js --schrijf
// (en zet in de release notes waarom). Nooit opnieuw vastleggen om een falende test te laten slagen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bereken, lees, verschillen } = require('./gouden/maak');

['model.json', 'bewerkingen.json', 'gegevensreeks.json'].forEach(function (naam) {
  test('gouden uitkomst: ' + naam, async function () {
    const nu = JSON.parse(JSON.stringify((await bereken())[naam])), vast = lees(naam);
    assert.ok(vast, 'tests/gouden/' + naam + ' is nog niet vastgelegd (node tests/gouden/maak.js --schrijf)');
    assert.deepEqual(verschillen(vast, nu), [], 'deze uitkomsten verschillen van tests/gouden/' + naam);
    assert.deepEqual(nu, vast);
  });
});

test('de gouden bewerkingen laten de rest van het bestand staan', async function () {
  const b = (await bereken())['bewerkingen.json'];
  // toevoegen en weer verwijderen geeft precies het bestand van het begin, als de tabel er al stond met alle kolommen
  const project = b['project: toevoegen'].split('\n');
  assert.equal(project.length - b['project: toevoegen en weer verwijderen'].split('\n').length, 1);
  assert.match(b['project: toevoegen'], /\| Nieuwe taak \| 2027-05 \| 2027-Q3 \| bezig \| Dana \| Een \\\| streep en een nieuwe regel \|/);
  assert.match(b['project: toevoegen'], /## Notities\n\n- een eigen lijstje\n$/);
  assert.ok(b['anders: wijzig 0'].indexOf('\uFEFF# Andere volgorde\r\n') === 0, 'de BOM en CRLF blijven');
  assert.ok(!/[^\r]\n/.test(b['anders: toevoegen']), 'elke regel van een CRLF-bestand houdt CRLF');
});
