'use strict';
// De gegevenslaag (TIMELINE.gegevens), in Node met de nagebootste map: lezen, schrijven en verwijderen met hun vaste
// garanties. De volledige reeks handelingen ligt vast in tests/gouden/gegevensreeks.json (tests/gouden.test.js); hier
// staan de garanties elk apart, met wat er in de map gebeurt.
const test = require('node:test');
const assert = require('node:assert/strict');
const { kernMetMap, kern } = require('./hulp/laad');

function opzet(bestanden, mappen) {
  const k = kernMetMap(bestanden, mappen);
  return { k: k, ctx: k.ctx, map: k.map, laag: k.TIMELINE.gegevens.open(k.map), g: k.gewoon };
}
// de handelingen op de map, als 'moment pad'
function log(ctx) { return ctx.__nepLog.map(function (x) { return x.moment + ' ' + x.pad; }); }

test('lezen: gelezen, bestaat-niet en leesfout zijn drie verschillende uitkomsten', async function () {
  const o = opzet({ 'a.md': '# A\n', 'leeg.md': '', 'stuk.md': 'ONLEESBAAR', 'bezet.md': 'BEZET', 'ansi.md': { bytes: [0x43, 0xE9] } }, { sub: {} });
  assert.deepEqual(o.g(await o.laag.lees('a.md')), { uitkomst: 'gelezen', tekst: '# A\n', lm: 1000 });
  assert.deepEqual(o.g(await o.laag.lees('leeg.md')), { uitkomst: 'gelezen', tekst: '', lm: 1000 });
  assert.deepEqual(o.g(await o.laag.lees('weg.md')), { uitkomst: 'bestaat-niet' });
  assert.deepEqual(o.g(await o.laag.lees('stuk.md')), { uitkomst: 'leesfout', reden: 'onleesbaar', fout: 'NotReadableError' });
  assert.deepEqual(o.g(await o.laag.lees('bezet.md')), { uitkomst: 'leesfout', reden: 'onleesbaar', fout: 'NotReadableError' });
  assert.deepEqual(o.g(await o.laag.lees('ansi.md')), { uitkomst: 'leesfout', reden: 'geen-utf8', fout: 'TypeError' });
  assert.equal((await o.laag.lees('sub')).uitkomst, 'leesfout', 'een map is geen bestand');
});

test('lezen: wordt het bestand tijdens het lezen gewijzigd, dan volgt één nieuwe poging', async function () {
  const o = opzet({ 'a.md': 'oud\n' });
  let keer = 0;
  o.ctx.__nepHaak = async function (moment) { if (moment === 'lees' && ++keer === 1) o.map.zetVanBuiten('a.md', 'nieuw\n'); };
  assert.deepEqual(o.g(await o.laag.lees('a.md')), { uitkomst: 'gelezen', tekst: 'nieuw\n', lm: 1001 });
  assert.equal(keer, 2);
});

test('lijst: alleen de bestanden van de map zelf, op naam', async function () {
  const o = opzet({ 'b.md': '', 'a.md': '', 'z.txt': '' }, { sub: { 'c.md': '' } });
  assert.deepEqual(o.g(await o.laag.lijst()), { uitkomst: 'gelezen', namen: ['a.md', 'b.md', 'z.txt'] });
  o.ctx.__mapOnleesbaar = { testmap: true };
  assert.deepEqual(o.g(await o.laag.lijst()), { uitkomst: 'leesfout', reden: 'onleesbaar', fout: 'NotReadableError' });
});

test('schrijven: eerst opnieuw lezen, dan schrijven, dan teruglezen', async function () {
  const o = opzet({ 'a.md': 'oud\n' });
  o.ctx.__nepLog = [];
  assert.deepEqual(o.g(await o.laag.schrijf('a.md', 'nieuw\n', { basis: 'oud\n' })), { uitkomst: 'geschreven', tekst: 'nieuw\n', lm: 1001 });
  assert.deepEqual(log(o.ctx), [
    'getFileHandle a.md', 'getFile a.md', 'lees a.md',
    'getFileHandle a.md', 'createWritable a.md', 'write a.md', 'close a.md',
    'getFileHandle a.md', 'getFile a.md', 'lees a.md'
  ]);
  assert.equal(o.map.bestanden['a.md'], 'nieuw\n');
});

test('schrijven: alleen als er iets verandert', async function () {
  const o = opzet({ 'a.md': 'zelfde\n' });
  assert.deepEqual(o.g(await o.laag.schrijf('a.md', 'zelfde\n', { basis: 'zelfde\n' })), { uitkomst: 'ongewijzigd', tekst: 'zelfde\n', lm: 1000 });
  assert.deepEqual(o.g(o.ctx.__geschreven), [], 'er is niets geschreven');
});

test('schrijven: een wijziging van buitenaf wordt nooit stil overschreven', async function () {
  const o = opzet({ 'a.md': 'basis\n' });
  o.map.zetVanBuiten('a.md', 'van buiten\n');
  assert.deepEqual(o.g(await o.laag.schrijf('a.md', 'van mij\n', { basis: 'basis\n' })), { uitkomst: 'conflict', tekst: 'van buiten\n' });
  assert.equal(o.map.bestanden['a.md'], 'van buiten\n');
  assert.deepEqual(o.g(o.ctx.__geschreven), []);
  // een bestand dat er volgens de pagina niet was, maar er nu wel staat
  assert.deepEqual(o.g(await o.laag.schrijf('a.md', 'van mij\n', { basis: null })), { uitkomst: 'conflict', tekst: 'van buiten\n' });
  assert.deepEqual(o.g(await o.laag.schrijf('a.md', 'van mij\n')), { uitkomst: 'conflict', tekst: 'van buiten\n' });
  // een bestand dat er volgens de pagina was, maar is weggehaald
  await o.map.removeEntry('a.md');
  assert.deepEqual(o.g(await o.laag.schrijf('a.md', 'van mij\n', { basis: 'van buiten\n' })), { uitkomst: 'conflict', tekst: null });
  assert.equal('a.md' in o.map.bestanden, false, 'het bestand is niet opnieuw aangemaakt');
  // pas met wat er nu staat als basis wordt er geschreven
  assert.equal((await o.laag.schrijf('a.md', 'van mij\n', { basis: null })).uitkomst, 'geschreven');
});

test('schrijven: een leesfout is geen leeg bestand, dus wat niet te lezen is wordt niet overschreven', async function () {
  const o = opzet({ 'stuk.md': 'ONLEESBAAR', 'bezet.md': 'BEZET', 'ansi.md': { bytes: [0x43, 0xE9] } });
  for (const naam of ['stuk.md', 'bezet.md', 'ansi.md']) {
    for (const opties of [{ basis: null }, { basis: '' }, { eigen: true }, { basis: null, magLeeg: true }]) {
      assert.equal((await o.laag.schrijf(naam, 'nieuw\n', opties)).uitkomst, 'leesfout', naam + ' ' + JSON.stringify(opties));
    }
    assert.equal((await o.laag.verwijder(naam, { eigen: true })).uitkomst, 'leesfout', naam);
  }
  assert.deepEqual(o.g(o.map.bestanden), { 'stuk.md': 'ONLEESBAAR', 'bezet.md': 'BEZET', 'ansi.md': { bytes: [0x43, 0xE9] } });
  assert.deepEqual(o.g(o.ctx.__geschreven), []);
});

test('schrijven: regeleinden en een BOM blijven zoals ze zijn', async function () {
  const o = opzet({ 'a.md': '\uFEFFeen\r\ntwee\r\n' });
  assert.equal((await o.laag.lees('a.md')).tekst, '\uFEFFeen\r\ntwee\r\n');
  await o.laag.schrijf('a.md', '\uFEFFeen\r\ntwee\r\ndrie\n', { basis: '\uFEFFeen\r\ntwee\r\n' });
  assert.equal(o.map.bestanden['a.md'], '\uFEFFeen\r\ntwee\r\ndrie\n');
});

test('schrijven: de rem op leegmaken', async function () {
  const groot = 'x'.repeat(199) + '\n';   // 200 tekens
  const o = opzet({ 'groot.md': groot, 'klein.md': 'klein\n', 'wit.md': '  \n' });
  assert.deepEqual(o.g(await o.laag.schrijf('groot.md', '', { basis: groot })), { uitkomst: 'geweigerd', reden: 'leegmaken' });
  assert.deepEqual(o.g(await o.laag.schrijf('groot.md', ' \n', { basis: groot })), { uitkomst: 'geweigerd', reden: 'leegmaken' });
  assert.equal((await o.laag.schrijf('groot.md', 'x'.repeat(19), { basis: groot })).uitkomst, 'geweigerd', 'minder dan een tiende over');
  assert.equal(o.map.bestanden['groot.md'], groot);
  assert.equal((await o.laag.schrijf('groot.md', 'x'.repeat(20), { basis: groot })).uitkomst, 'geschreven', 'een tiende mag');
  // een klein bestand mag korter worden, maar niet leeg
  assert.equal((await o.laag.schrijf('klein.md', 'k', { basis: 'klein\n' })).uitkomst, 'geschreven');
  assert.equal((await o.laag.schrijf('klein.md', '', { basis: 'k' })).uitkomst, 'geweigerd');
  assert.equal((await o.laag.schrijf('klein.md', '', { basis: 'k', magLeeg: true })).uitkomst, 'geschreven');
  // wat al leeg was (of alleen wit), mag leeg blijven of worden
  assert.equal((await o.laag.schrijf('wit.md', '', { basis: '  \n' })).uitkomst, 'geschreven');
});

test('schrijven: mislukt het, dan staat de oude inhoud er nog', async function () {
  const o = opzet({ 'a.md': 'oud\n' });
  o.ctx.__schrijfFout = { 'a.md': true, 'nieuw.md': true };
  assert.deepEqual(o.g(await o.laag.schrijf('a.md', 'nieuw\n', { basis: 'oud\n' })), { uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: true });
  assert.equal(o.map.bestanden['a.md'], 'oud\n');
  // een nieuw bestand dat niet lukt, laat geen leeg bestand achter
  assert.deepEqual(o.g(await o.laag.schrijf('nieuw.md', 'x\n', { basis: null })), { uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: true });
  assert.equal('nieuw.md' in o.map.bestanden, false);
});

test('schrijven: teruglezen en vergelijken; wijkt het af, dan één nieuwe poging en daarna de oude inhoud terug', async function () {
  // close slaagt, maar er komen maar 2 tekens in het bestand; de haak zet dat na n keer sluiten uit
  async function metAfkap(n) {
    const o = opzet({ 'a.md': 'oud\n' });
    let keer = 0;
    o.ctx.__nepAfkap = { 'a.md': 2 };
    o.ctx.__nepHaak = async function (moment) { if (moment === 'close' && ++keer === n) o.ctx.__nepAfkap = undefined; };
    const r = o.g(await o.laag.schrijf('a.md', 'nieuw\n', { basis: 'oud\n' }));
    return { r: r, inhoud: o.map.bestanden['a.md'], gesloten: keer };
  }
  assert.deepEqual(await metAfkap(2), { r: { uitkomst: 'geschreven', tekst: 'nieuw\n', lm: 1002 }, inhoud: 'nieuw\n', gesloten: 2 });
  assert.deepEqual(await metAfkap(3), { r: { uitkomst: 'schrijffout', fout: 'teruglezen', hersteld: true }, inhoud: 'oud\n', gesloten: 3 });
  assert.deepEqual(await metAfkap(99), { r: { uitkomst: 'schrijffout', fout: 'teruglezen', hersteld: false }, inhoud: 'ou', gesloten: 3 });
});

test('om de beurt per bestand: een tweede schrijfactie begint pas als de eerste klaar is', async function () {
  const o = opzet({ 'a.md': 'begin\n', 'b.md': 'b\n' });
  let vrij;
  const slot = new Promise(function (r) { vrij = r; });
  o.ctx.__nepLog = [];
  // de eerste schrijfactie blijft hangen op haar close, tot de test haar vrijgeeft
  o.ctx.__nepHaak = async function (moment, pad) { if (moment === 'close' && pad === 'a.md') await slot; };
  const een = o.laag.schrijf('a.md', 'een\n', { basis: 'begin\n' });
  const twee = o.laag.schrijf('a.md', 'twee\n', { basis: 'een\n' });
  const ander = o.laag.schrijf('b.md', 'b2\n', { basis: 'b\n' });
  assert.equal((await ander).uitkomst, 'geschreven', 'een ander bestand wacht niet');
  assert.equal(o.map.bestanden['a.md'], 'begin\n');
  assert.equal(log(o.ctx).filter(function (x) { return x === 'createWritable a.md'; }).length, 1, 'de tweede is nog niet begonnen');
  o.ctx.__nepHaak = undefined;
  vrij();
  assert.equal((await een).uitkomst, 'geschreven');
  assert.equal((await twee).uitkomst, 'geschreven', 'de tweede ziet wat de eerste schreef');
  assert.equal(o.map.bestanden['a.md'], 'twee\n');
});

test('om de beurt: op een schijf zonder verschil in hoofdletters is A.md hetzelfde bestand als a.md', async function () {
  const o = opzet({ 'a.md': 'begin\n' });
  o.ctx.__nepHoofdletters = true;
  const r = await Promise.all([o.laag.schrijf('a.md', 'een\n', { basis: 'begin\n' }), o.laag.schrijf('A.md', 'twee\n', { basis: 'begin\n' })]);
  assert.deepEqual(o.g(r), [{ uitkomst: 'geschreven', tekst: 'een\n', lm: 1001 }, { uitkomst: 'conflict', tekst: 'een\n' }]);
  assert.deepEqual(o.g(o.map.bestanden), { 'a.md': 'een\n' });
});

test('een fout in de ene actie houdt de wachtrij niet tegen', async function () {
  const o = opzet({ 'a.md': 'begin\n' });
  o.ctx.__nepHaak = async function () { o.ctx.__nepHaak = undefined; throw new o.ctx.DOMException('stuk', 'InvalidStateError'); };
  const r = await Promise.all([o.laag.lees('a.md'), o.laag.schrijf('a.md', 'een\n', { basis: 'begin\n' }), o.laag.lees('a.md')]);
  assert.deepEqual(r.map(function (x) { return x.uitkomst; }), ['gelezen', 'geschreven', 'gelezen'], 'de eerste leespoging mislukte en is herhaald');
  assert.equal(r[2].tekst, 'een\n');
});

test('eigen bestanden van de pagina (de reservekopie): schrijven zonder vergelijking, en altijd teruggelezen', async function () {
  const o = opzet({ 'a.md.concept': 'vorige keer\n' });
  assert.equal((await o.laag.schrijf('a.md.concept', 'nu\n', { eigen: true })).uitkomst, 'geschreven');
  assert.equal((await o.laag.schrijf('a.md.concept', 'nu\n', { eigen: true })).uitkomst, 'ongewijzigd');
  assert.equal((await o.laag.schrijf('b.md.concept', 'nieuw\n', { eigen: true })).uitkomst, 'geschreven');
  assert.deepEqual(o.g(o.map.bestanden), { 'a.md.concept': 'nu\n', 'b.md.concept': 'nieuw\n' });
});

test('verwijderen: met de juiste basis, en nooit wat van buitenaf is gewijzigd', async function () {
  const o = opzet({ 'a.md': 'a\n', 'b.md': 'b\n', 'c.md': 'c\n' });
  assert.deepEqual(o.g(await o.laag.verwijder('a.md', { basis: 'anders\n' })), { uitkomst: 'conflict', tekst: 'a\n' });
  assert.deepEqual(o.g(await o.laag.verwijder('a.md')), { uitkomst: 'conflict', tekst: 'a\n' });
  assert.deepEqual(o.g(await o.laag.verwijder('a.md', { basis: 'a\n' })), { uitkomst: 'verwijderd' });
  assert.deepEqual(o.g(await o.laag.verwijder('a.md', { basis: 'a\n' })), { uitkomst: 'ongewijzigd' });
  assert.deepEqual(o.g(await o.laag.verwijder('b.md', { eigen: true })), { uitkomst: 'verwijderd' });
  o.ctx.__verwijderFout = { 'c.md': true };
  assert.deepEqual(o.g(await o.laag.verwijder('c.md', { basis: 'c\n' })), { uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: true });
  assert.deepEqual(o.g(o.map.bestanden), { 'c.md': 'c\n' });
});

/* ---- hernoemen (v15): een bestand een andere naam geven, als één geheel ---- */
test('hernoemen: eerst de kopie onder de nieuwe naam, teruggelezen, dan het oude bestand weg', async function () {
  const o = opzet({ 'a.md': '\uFEFF# A\r\n\r\nCafé 😀\r\n', 'b.md': 'b\n' });
  o.ctx.__nepLog = [];
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'a.md.verwijderd', { basis: '\uFEFF# A\r\n\r\nCafé 😀\r\n' })), { uitkomst: 'hernoemd' });
  // de inhoud is letterlijk dezelfde: BOM, regeleinden en tekens
  assert.deepEqual(o.g(o.map.bestanden), { 'a.md.verwijderd': '\uFEFF# A\r\n\r\nCafé 😀\r\n', 'b.md': 'b\n' });
  const stappen = log(o.ctx).filter(function (x) { return /^(lees|close|removeEntry) /.test(x); });
  assert.deepEqual(stappen, ['lees a.md', 'close a.md.verwijderd', 'lees a.md.verwijderd', 'removeEntry a.md'], 'eerst lezen, dan de kopie, die teruglezen, dan pas het oude weg');
  assert.deepEqual(o.g(await o.laag.lijst()), { uitkomst: 'gelezen', namen: ['a.md.verwijderd', 'b.md'] });
});

test('hernoemen: nooit wat buiten de pagina is gewijzigd of verdwenen, en nooit over een bestaand bestand heen', async function () {
  const o = opzet({ 'a.md': 'a\n', 'b.md': 'b\n', 'stuk.md': 'ONLEESBAAR', 'ansi.md': { bytes: [0x43, 0xE9] } });
  const voor = o.g(o.map.bestanden);
  o.map.zetVanBuiten('a.md', 'buiten\n');
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'x.md', { basis: 'a\n' })), { uitkomst: 'conflict', tekst: 'buiten\n' });
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'x.md')), { uitkomst: 'conflict', tekst: 'buiten\n' }, 'zonder basis: conflict');
  assert.deepEqual(o.g(await o.laag.hernoem('weg.md', 'x.md', { basis: 'a\n' })), { uitkomst: 'conflict', tekst: null }, 'het bestand bestaat niet meer');
  assert.deepEqual(o.g(await o.laag.hernoem('b.md', 'a.md', { basis: 'b\n' })), { uitkomst: 'geweigerd', reden: 'bestaat-al' });
  assert.deepEqual(o.g(await o.laag.hernoem('b.md', 'stuk.md', { basis: 'b\n' })), { uitkomst: 'leesfout', reden: 'onleesbaar', fout: 'NotReadableError' }, 'een onleesbaar doel is geen vrij doel');
  assert.deepEqual(o.g(await o.laag.hernoem('stuk.md', 'x.md', { basis: 'ONLEESBAAR' })), { uitkomst: 'leesfout', reden: 'onleesbaar', fout: 'NotReadableError' });
  assert.deepEqual(o.g(await o.laag.hernoem('ansi.md', 'x.md', { basis: '' })), { uitkomst: 'leesfout', reden: 'geen-utf8', fout: 'TypeError' });
  assert.deepEqual(o.g(await o.laag.hernoem('b.md', 'B.MD', { basis: 'b\n' })), { uitkomst: 'geweigerd', reden: 'zelfde-naam' }, 'alleen andere hoofdletters is dezelfde naam');
  assert.deepEqual(o.g(o.map.bestanden), Object.assign({}, voor, { 'a.md': 'buiten\n' }), 'er is niets in de map veranderd');
});

test('hernoemen: mislukt een stap, dan staat alles er weer zoals het was', async function () {
  // de kopie is niet te schrijven: er blijft geen leeg bestand achter
  let o = opzet({ 'a.md': 'a\n' });
  o.ctx.__schrijfFout = { 'a.md.verwijderd': true };
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'a.md.verwijderd', { basis: 'a\n' })), { uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: true });
  assert.deepEqual(o.g(o.map.bestanden), { 'a.md': 'a\n' });
  // de kopie komt afgekapt terug: weg ermee, het oude bestand blijft
  o = opzet({ 'a.md': 'een lange tekst\n' });
  o.ctx.__nepAfkap = { 'a.md.verwijderd': 3 };
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'a.md.verwijderd', { basis: 'een lange tekst\n' })), { uitkomst: 'schrijffout', fout: 'teruglezen', hersteld: true });
  assert.deepEqual(o.g(o.map.bestanden), { 'a.md': 'een lange tekst\n' });
  // het oude bestand is niet weg te halen: de kopie gaat weer weg, zodat het project er niet twee keer staat
  o = opzet({ 'a.md': 'a\n' });
  o.ctx.__verwijderFout = { 'a.md': true };
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'a.md.verwijderd', { basis: 'a\n' })), { uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: true });
  assert.deepEqual(o.g(o.map.bestanden), { 'a.md': 'a\n' });
  // ook de kopie is niet weg te halen: dan staan er twee, en dat zegt de uitkomst
  o = opzet({ 'a.md': 'a\n' });
  o.ctx.__verwijderFout = { 'a.md': true, 'a.md.verwijderd': true };
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'a.md.verwijderd', { basis: 'a\n' })), { uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: false });
  assert.deepEqual(o.g(o.map.bestanden), { 'a.md': 'a\n', 'a.md.verwijderd': 'a\n' });
});

test('hernoemen: beide namen zijn bezet tot het klaar is, en twee tegengestelde acties wachten niet op elkaar', async function () {
  const o = opzet({ 'a.md': 'a\n', 'b.md': 'b\n' });
  // midden in het hernoemen (de kopie wordt net gesloten) vraagt iets anders om beide bestanden: dat komt pas daarna aan
  // de beurt, en ziet dus de nieuwe toestand
  let later = null;
  o.ctx.__nepHaak = async function (moment, pad) {
    if (moment === 'close' && pad === 'c.md' && !later) later = Promise.all([o.laag.schrijf('c.md', 'nieuw\n', { basis: null }), o.laag.lees('a.md')]);
  };
  assert.deepEqual(o.g(await o.laag.hernoem('a.md', 'c.md', { basis: 'a\n' })), { uitkomst: 'hernoemd' });
  o.ctx.__nepHaak = undefined;
  assert.deepEqual(o.g(await later), [{ uitkomst: 'conflict', tekst: 'a\n' }, { uitkomst: 'bestaat-niet' }]);
  // tegelijk gevraagd met een schrijfactie op de nieuwe naam: wie ook eerst is, er wordt niets overschreven
  const samen = await Promise.all([o.laag.hernoem('b.md', 'd.md', { basis: 'b\n' }), o.laag.schrijf('d.md', 'nieuw\n', { basis: null })]);
  assert.deepEqual(o.g(samen.map(function (r) { return r.uitkomst; })), ['geweigerd', 'geschreven']);
  // heen en terug tegelijk: geen van beide blijft hangen, en er gaat niets verloren
  const twee = await Promise.all([o.laag.hernoem('b.md', 'c.md', { basis: 'b\n' }), o.laag.hernoem('c.md', 'b.md', { basis: 'a\n' })]);
  assert.deepEqual(o.g(twee), [{ uitkomst: 'geweigerd', reden: 'bestaat-al' }, { uitkomst: 'geweigerd', reden: 'bestaat-al' }]);
  assert.deepEqual(o.g(o.map.bestanden), { 'b.md': 'b\n', 'c.md': 'a\n', 'd.md': 'nieuw\n' });
});

test('alleen lezen: schrijven en verwijderen worden geweigerd, lezen werkt', async function () {
  const k = kernMetMap({ 'a.md': 'a\n' });
  const laag = k.TIMELINE.gegevens.open(k.map, { alleenLezen: true });
  assert.equal(laag.alleenLezen, true);
  assert.deepEqual(k.gewoon(await laag.schrijf('a.md', 'x\n', { basis: 'a\n' })), { uitkomst: 'geweigerd', reden: 'alleen-lezen' });
  assert.deepEqual(k.gewoon(await laag.schrijf('nieuw.md', 'x\n', { basis: null })), { uitkomst: 'geweigerd', reden: 'alleen-lezen' });
  assert.deepEqual(k.gewoon(await laag.verwijder('a.md', { eigen: true })), { uitkomst: 'geweigerd', reden: 'alleen-lezen' });
  assert.deepEqual(k.gewoon(await laag.hernoem('a.md', 'b.md', { basis: 'a\n' })), { uitkomst: 'geweigerd', reden: 'alleen-lezen' });
  assert.equal((await laag.lees('a.md')).tekst, 'a\n');
  assert.deepEqual(k.gewoon(k.map.bestanden), { 'a.md': 'a\n' });
  assert.equal(k.TIMELINE.gegevens.open(k.map).alleenLezen, false);
});

test('vanBestanden: losse bestanden gedragen zich als een map om te lezen', async function () {
  const G = kern().ctx.TIMELINE.gegevens;
  const bestand = function (naam, bytes) { return { name: naam, lastModified: 42, arrayBuffer: async function () { return new Uint8Array(bytes).buffer; } }; };
  const tekst = '# Plan é\n';
  const laag = G.open(G.vanBestanden([bestand('plan.md', Array.from(new TextEncoder().encode(tekst))), bestand('ansi.md', [0x43, 0xE9]), bestand('leeg.md', [])]), { alleenLezen: true });
  assert.deepEqual(structuredClone(await laag.lijst()), { uitkomst: 'gelezen', namen: ['ansi.md', 'leeg.md', 'plan.md'] });
  assert.deepEqual(structuredClone(await laag.lees('plan.md')), { uitkomst: 'gelezen', tekst: tekst, lm: 42 });
  assert.deepEqual(structuredClone(await laag.lees('leeg.md')), { uitkomst: 'gelezen', tekst: '', lm: 42 });
  assert.equal((await laag.lees('ansi.md')).reden, 'geen-utf8');
  assert.equal((await laag.lees('niet-gekozen.md')).uitkomst, 'bestaat-niet');
  assert.equal((await laag.schrijf('plan.md', 'x', { basis: tekst })).uitkomst, 'geweigerd');
});
