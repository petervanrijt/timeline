'use strict';
// De kern van de tijdlijn (TIMELINE.kern.tijdlijn): perioden, het projectbestand ontleden en wijzigen, het model en de HTML.
const test = require('node:test');
const assert = require('node:assert/strict');
const { kern } = require('./hulp/laad');

const K = kern().TIMELINE.kern.tijdlijn;
const esc = kern().TIMELINE.hulp.esc;
const JAN27 = 2027 * 12;   // januari 2027, in maanden geteld vanaf het jaar 0

const PROJECT = [
  '# Website vernieuwen', '', 'Vrije tekst van de gebruiker.', '',
  '| Taak | Begin | Einde | Status | Eigenaar | Toelichting |',
  '| --- | --- | --- | --- | --- | --- |',
  '| Ontwerp | 2027-01 | 2027-03 | bezig | Anna | Eerste schetsen |',
  '| Bouw | 2027-Q2 | 2027-Q3 | gepland | Bram | |',
  '| Oplevering | 2028-01 | 2028-01 | klaar | | |',
  '', 'Nog een alinea.', ''
].join('\n');
const BUITEN = { jaar: 2026, maand: 11, dag: 29, dagen: 30 };   // vandaag valt buiten de tijdlijn van PROJECT
const TAAK = { naam: 'Testen', begin: '2027-09', einde: '2027-Q4', status: 'gepland', eigenaar: 'Carla', toelichting: '' };

test('esc ontsnapt de vier tekens en verdraagt null', function () {
  assert.equal(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  assert.equal(esc(null), '');
  assert.equal(esc(undefined), '');
  assert.equal(esc(12), '12');
});

test('leesPeriode: een maand of een kwartaal', function () {
  assert.deepEqual(K.leesPeriode('2027-03'), { soort: 'maand', jaar: 2027, nr: 3, van: JAN27 + 2, tot: JAN27 + 2 });
  assert.deepEqual(K.leesPeriode(' 2027-3 '), { soort: 'maand', jaar: 2027, nr: 3, van: JAN27 + 2, tot: JAN27 + 2 });
  assert.deepEqual(K.leesPeriode('2027-12'), { soort: 'maand', jaar: 2027, nr: 12, van: JAN27 + 11, tot: JAN27 + 11 });
  assert.deepEqual(K.leesPeriode('2027-Q2'), { soort: 'kwartaal', jaar: 2027, nr: 2, van: JAN27 + 3, tot: JAN27 + 5 });
  assert.deepEqual(K.leesPeriode('2027-q4'), { soort: 'kwartaal', jaar: 2027, nr: 4, van: JAN27 + 9, tot: JAN27 + 11 });
  assert.deepEqual(K.leesPeriode('2027-K1'), { soort: 'kwartaal', jaar: 2027, nr: 1, van: JAN27, tot: JAN27 + 2 });
});

test('leesPeriode: wat geen periode is, geeft null', function () {
  ['', '2027', '2027-00', '2027-13', '2027-Q0', '2027-Q5', '27-03', '2027-03-15', 'maart 2027', '1899-01', '2201-01', '2027-Q', '2027-1x', null, undefined].forEach(function (x) {
    assert.equal(K.leesPeriode(x), null, String(x));
  });
});

test('periodeTekst en periodeLabel', function () {
  assert.equal(K.periodeTekst(K.leesPeriode('2027-3')), '2027-03');
  assert.equal(K.periodeTekst(K.leesPeriode('2027-k2')), '2027-Q2');
  assert.equal(K.periodeLabel(K.leesPeriode('2027-03')), 'mrt 2027');
  assert.equal(K.periodeLabel(K.leesPeriode('2027-Q2')), 'Q2 2027');
});

test('periodeBereik: van begin tot en met einde, zo kort als het kan', function () {
  const bereik = function (b, e) { return K.periodeBereik(K.leesPeriode(b), K.leesPeriode(e)); };
  assert.equal(bereik('2027-03', '2027-03'), 'mrt 2027');
  assert.equal(bereik('2027-Q2', '2027-Q2'), 'Q2 2027');
  assert.equal(bereik('2027-01', '2027-03'), 'jan – mrt 2027');
  assert.equal(bereik('2027-Q1', '2027-Q3'), 'Q1 – Q3 2027');
  assert.equal(bereik('2027-09', '2027-Q4'), 'sep – Q4 2027');
  assert.equal(bereik('2027-Q1', '2027-01'), 'Q1 – jan 2027', 'een kwartaal en een maand zijn niet dezelfde periode');
  assert.equal(bereik('2026-11', '2027-01'), 'nov 2026 – jan 2027');
  assert.equal(bereik('2026-Q4', '2028-Q1'), 'Q4 2026 – Q1 2028');
});

test('periodeDelen: het deel en het jaar voor het venster; zonder periode de maand van vandaag', function () {
  assert.deepEqual(K.periodeDelen('2027-03', BUITEN), { deel: '03', jaar: 2027 });
  assert.deepEqual(K.periodeDelen('2028-Q4', BUITEN), { deel: 'Q4', jaar: 2028 });
  assert.deepEqual(K.periodeDelen('', BUITEN), { deel: '11', jaar: 2026 });
  assert.deepEqual(K.periodeDelen('onzin', { jaar: 2027, maand: 3, dag: 1, dagen: 31 }), { deel: '03', jaar: 2027 });
});

test('ontleed: de titel en de taken uit de tabel', function () {
  const p = K.ontleed(PROJECT, 'website.md');
  assert.equal(p.titel, 'Website vernieuwen');
  assert.equal(p.taken.length, 3);
  assert.deepEqual(p.taken[0], { nr: 0, regel: 6, naam: 'Ontwerp', begin: '2027-01', einde: '2027-03', status: 'bezig', eigenaar: 'Anna', toelichting: 'Eerste schetsen', fase: '', na: '', van: JAN27, tot: JAN27 + 2, mijlpaal: false, fout: '' });
  assert.deepEqual(p.taken[1], { nr: 1, regel: 7, naam: 'Bouw', begin: '2027-Q2', einde: '2027-Q3', status: 'gepland', eigenaar: 'Bram', toelichting: '', fase: '', na: '', van: JAN27 + 3, tot: JAN27 + 8, mijlpaal: false, fout: '' });
  assert.equal(p.taken[2].status, 'klaar');
  assert.deepEqual(p.tabel, { kop: 4, na: 9, index: { taak: 0, begin: 1, einde: 2, status: 3, eigenaar: 4, toelichting: 5, fase: -1, na: -1 } });
});

test('ontleed: zonder titel geldt de bestandsnaam; zonder tabel zijn er geen taken', function () {
  assert.deepEqual(K.ontleed('zomaar tekst\n', 'Mijn plan.MD'), { titel: 'Mijn plan', taken: [], tabel: null });
  assert.deepEqual(K.ontleed('', 'leeg.md'), { titel: 'leeg', taken: [], tabel: null });
  assert.equal(K.ontleed('#Geen kop\n## Ook niet\n# Wel\n', 'x.md').titel, 'Wel');
});

test('ontleed: CRLF, een BOM, kolommen in een andere volgorde, onbekende kolommen en een regel zonder sluitstreep', function () {
  const tekst = '\uFEFF# Plan\r\n\r\n| Prio | Einde | Taak | Begin |\r\n|:--|--:|:-:|---|\r\n| 1 | 2027-06 | Een | 2027-04 | extra |\r\n| 2 | 2027-Q4 | Twee | 2027-Q3\r\n';
  const p = K.ontleed(tekst, 'plan.md');
  assert.equal(p.titel, 'Plan');
  assert.deepEqual(p.tabel.index, { taak: 2, begin: 3, einde: 1, status: -1, eigenaar: -1, toelichting: -1, fase: -1, na: -1 });
  assert.deepEqual(p.taken.map(function (t) { return [t.naam, t.begin, t.einde, t.status, t.fout]; }), [['Een', '2027-04', '2027-06', 'gepland', ''], ['Twee', '2027-Q3', '2027-Q4', 'gepland', '']]);
});

test('ontleed: alleen de eerste tabel met Taak, Begin en Einde telt; de tabel stopt bij een regel zonder streep', function () {
  const tekst = '| Naam | Waarde |\n| --- | --- |\n| a | b |\n\n| taak | BEGIN | einde |\n| --- | --- | --- |\n| Een | 2027-01 | 2027-02 |\ngeen tabel meer\n| Twee | 2027-03 | 2027-04 |\n';
  const p = K.ontleed(tekst, 'x.md');
  assert.deepEqual(p.taken.map(function (t) { return t.naam; }), ['Een']);
  assert.equal(p.tabel.kop, 4);
  // een kop zonder scheidingsregel is geen tabel
  assert.equal(K.ontleed('| Taak | Begin | Einde |\n| Een | 2027-01 | 2027-02 |\n', 'x.md').tabel, null);
});

test('ontleed: een streep in de tekst (\\|), een onbekende status en perioden die niet kloppen', function () {
  const tekst = '| Taak | Begin | Einde | Status |\n| --- | --- | --- | --- |\n| A \\| B | 2027-01 | 2027-02 | BEZIG |\n| C | maart | 2027-02 | later |\n| D | 2027-05 | 2027-13 | |\n| E | 2027-05 | 2027-Q1 | klaar |\n';
  const t = K.ontleed(tekst, 'x.md').taken;
  assert.equal(t[0].naam, 'A | B');
  assert.equal(t[0].status, 'bezig');
  assert.equal(t[1].status, 'gepland');
  assert.equal(t[1].fout, 'Niet te plaatsen: het begin ‘maart’ is geen maand of kwartaal.');
  assert.equal(t[2].fout, 'Niet te plaatsen: het einde ‘2027-13’ is geen maand of kwartaal.');
  assert.equal(t[3].fout, 'Niet te plaatsen: het einde ligt voor het begin.');
  assert.deepEqual([t[1].van, t[1].tot], [null, JAN27 + 1]);
});

test('zetTaak: een taak toevoegen wijzigt alleen de tabel; de rest van het bestand blijft', function () {
  const na = K.zetTaak(PROJECT, null, TAAK), voor = PROJECT.split('\n'), regels = na.split('\n');
  assert.equal(regels.length, voor.length + 1);
  assert.equal(regels[9], '| Testen | 2027-09 | 2027-Q4 | gepland | Carla | |');
  assert.deepEqual(regels.slice(0, 9), voor.slice(0, 9));
  assert.deepEqual(regels.slice(10), voor.slice(9));
  assert.equal(K.ontleed(na, 'x.md').taken[3].naam, 'Testen');
});

test('zetTaak: een taak wijzigen raakt alleen haar eigen regel', function () {
  const na = K.zetTaak(PROJECT, 1, { naam: 'Bouw en test', begin: '2027-4', einde: '2027-k4', status: 'bezig', eigenaar: 'Bram', toelichting: 'Twee  teams\nnaast elkaar' });
  const voor = PROJECT.split('\n'), regels = na.split('\n');
  assert.equal(regels[7], '| Bouw en test | 2027-04 | 2027-Q4 | bezig | Bram | Twee teams naast elkaar |');
  regels[7] = voor[7];
  assert.deepEqual(regels, voor);
});

test('zetTaak: dezelfde waarden laten de regel zoals de gebruiker hem schreef', function () {
  const tekst = '| Taak     | Begin   | Einde   |\n|----------|---------|---------|\n| Ontwerp  | 2027-01 | 2027-03 |\n';
  assert.equal(K.zetTaak(tekst, 0, { naam: 'Ontwerp', begin: '2027-01', einde: '2027-03', status: 'gepland', eigenaar: '', toelichting: '' }), '| Taak | Begin | Einde | Status |\n| ---------- | --------- | --------- | --- |\n| Ontwerp | 2027-01 | 2027-03 | gepland |\n', 'alleen de status komt erbij; de scheidingsregel houdt haar streepjes');
  const metStatus = '| Taak     | Begin   | Einde   | Status |\n|----------|---------|---------|---|\n| Ontwerp  | 2027-01 | 2027-03 | klaar |\n';
  assert.equal(K.zetTaak(metStatus, 0, { naam: 'Ontwerp', begin: '2027-01', einde: '2027-03', status: 'klaar', eigenaar: '', toelichting: '' }), metStatus);
});

test('zetTaak: zonder tabel komt ze achteraan, met een lege regel ervoor', function () {
  const tabel = '| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n| Testen | 2027-09 | 2027-Q4 | gepland | Carla | |\n';
  assert.equal(K.zetTaak('', null, TAAK), tabel);
  assert.equal(K.zetTaak('# Plan\n', null, TAAK), '# Plan\n\n' + tabel);
  assert.equal(K.zetTaak('# Plan', null, TAAK), '# Plan\n\n' + tabel);
  assert.equal(K.zetTaak('# Plan\n\n', null, TAAK), '# Plan\n\n' + tabel);
  assert.equal(K.zetTaak('# Plan\r\n', null, TAAK), '# Plan\r\n\r\n' + tabel.replace(/\n/g, '\r\n'));
  assert.equal(K.ontleed(K.zetTaak(K.nieuwProject('Plan'), null, TAAK), 'x.md').taken.length, 1);
});

test('zetTaak: CRLF, een BOM, onbekende kolommen en de volgorde van de kolommen blijven', function () {
  const tekst = '\uFEFF| Prio | Einde | Taak | Begin |\r\n|:--|--:|:-:|---|\r\n| 1 | 2027-06 | Een | 2027-04 | extra |\r\n| 2 | 2027-Q4 | Twee | 2027-Q3 |\r\n\r\nslot\r\n';
  const na = K.zetTaak(tekst, 0, { naam: 'Eén', begin: '2027-05', einde: '2027-06', status: 'klaar', eigenaar: '', toelichting: '' });
  // de status had nog geen kolom: die komt erbij, in de kop en de scheidingsregel; de BOM en elke CRLF blijven, en de cel
  // 'extra' voorbij de kop (die de pagina niet kent) schuift op in plaats van te worden overschreven
  assert.equal(na, '\uFEFF| Prio | Einde | Taak | Begin | Status |\r\n| :-- | --: | :-: | --- | --- |\r\n| 1 | 2027-06 | Eén | 2027-05 | klaar | extra |\r\n| 2 | 2027-Q4 | Twee | 2027-Q3 |\r\n\r\nslot\r\n');
});

test('zetTaak: een onbekende cel voorbij de kop blijft staan als er geen kolom bijkomt', function () {
  const tekst = '| Taak | Begin | Einde | Status |\n| --- | --- | --- | --- |\n| Een | 2027-04 | 2027-06 | gepland | extra | nog een |\n';
  assert.equal(K.zetTaak(tekst, 0, { naam: 'Een', begin: '2027-04', einde: '2027-07', status: 'gepland', eigenaar: '', toelichting: '' }), '| Taak | Begin | Einde | Status |\n| --- | --- | --- | --- |\n| Een | 2027-04 | 2027-07 | gepland | extra | nog een |\n');
});

test('zetTaak: toevoegen aan een tabel aan het eind van het bestand, zonder regeleinde', function () {
  const kop = '| Taak | Begin | Einde |\n| --- | --- | --- |\n| A | 2027-01 | 2027-02 |';
  const taak = { naam: 'B', begin: '2027-03', einde: '2027-04', status: '', eigenaar: '', toelichting: '' };
  // de status krijgt altijd een waarde, dus de kolom Status komt erbij
  assert.equal(K.zetTaak(kop, null, taak), '| Taak | Begin | Einde | Status |\n| --- | --- | --- | --- |\n| A | 2027-01 | 2027-02 |\n| B | 2027-03 | 2027-04 | gepland |');
  assert.equal(K.zetTaak(kop.replace(/\n/g, '\r\n'), null, taak), '| Taak | Begin | Einde | Status |\r\n| --- | --- | --- | --- |\r\n| A | 2027-01 | 2027-02 |\r\n| B | 2027-03 | 2027-04 | gepland |');
});

test('zetTaak en ontleed: een streep en een backslash in de tekst komen heel terug', function () {
  ['a | b', 'a \\| b', 'eind\\', '| vooraan', 'x || y', 'pad\\map'].forEach(function (naam) {
    const na = K.zetTaak(K.nieuwProject('P'), null, { naam: naam, begin: '2027-01', einde: '2027-02', status: 'bezig', eigenaar: naam, toelichting: naam });
    const t = K.ontleed(na, 'p.md').taken;
    assert.equal(t.length, 1, naam);
    assert.deepEqual([t[0].naam, t[0].eigenaar, t[0].toelichting, t[0].status], [naam, naam, naam, 'bezig'], naam);
  });
});

test('zetTaak en verwijderTaak: een taak die niet bestaat is een fout', function () {
  assert.throws(function () { K.zetTaak(PROJECT, 3, TAAK); }, /taak 3 bestaat niet/);
  assert.throws(function () { K.zetTaak('# Zonder tabel\n', 0, TAAK); }, /taak 0 bestaat niet/);
  assert.throws(function () { K.verwijderTaak(PROJECT, 7); }, /taak 7 bestaat niet/);
});

test('verwijderTaak: alleen de regel van de taak verdwijnt', function () {
  const voor = PROJECT.split('\n');
  voor.splice(7, 1);
  assert.equal(K.verwijderTaak(PROJECT, 1), voor.join('\n'));
  // de laatste regel zonder regeleinde: het bestand eindigt weer zonder regeleinde, ook met CRLF
  assert.equal(K.verwijderTaak('| Taak | Begin | Einde |\r\n| --- | --- | --- |\r\n| A | 2027-01 | 2027-02 |', 0), '| Taak | Begin | Einde |\r\n| --- | --- | --- |');
  assert.equal(K.verwijderTaak('| Taak | Begin | Einde |\n| --- | --- | --- |\n| A | 2027-01 | 2027-02 |\n', 0), '| Taak | Begin | Einde |\n| --- | --- | --- |\n');
});

test('nieuwProject, projectTitel en bestandsnaam', function () {
  assert.equal(K.nieuwProject('  Mijn   plan '), '# Mijn plan\n\n| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n');
  assert.deepEqual(K.ontleed(K.nieuwProject('Mijn plan'), 'x.md').taken, []);
  assert.equal(K.projectTitel('  Mijn \n  plan '), 'Mijn plan');
  assert.equal(K.projectTitel('   '), '');
  assert.equal(K.bestandsnaam('Website vernieuwen', []), 'website-vernieuwen.md');
  assert.equal(K.bestandsnaam('Één café & Co. (2027)!', []), 'een-cafe-co-2027.md');
  assert.equal(K.bestandsnaam('???', []), 'project.md');
  assert.equal(K.bestandsnaam('Plan', ['plan.md', 'PLAN-2.MD']), 'plan-3.md');
  assert.equal(K.bestandsnaam('Plan', ['plan.md.concept']), 'plan-2.md', 'ook een reservekopie houdt de naam bezet');
  assert.equal(K.bestandsnaam('x'.repeat(200), []).length, 63);
  assert.equal(K.bestandsnaam('constructor', []), 'constructor.md');
});

test('controleerTaak: geldige invoer wordt netjes gemaakt', function () {
  assert.deepEqual(K.controleerTaak({ naam: '  Ontwerp  maken ', begin: '2027-3', einde: '2027-q2', status: 'bezig', eigenaar: ' Anna ', toelichting: 'een\ntwee' }), {
    ok: true, fouten: {}, taak: { naam: 'Ontwerp maken', begin: '2027-03', einde: '2027-Q2', status: 'bezig', eigenaar: 'Anna', toelichting: 'een twee', fase: '', na: '' }
  });
  assert.equal(K.controleerTaak({ naam: 'x', begin: '2027-Q1', einde: '2027-01', status: 'onzin' }).taak.status, 'gepland');
  assert.equal(K.controleerTaak({ naam: 'x', begin: '2027-Q1', einde: '2027-01', status: 'onzin' }).ok, true, 'het einde mag in dezelfde periode liggen');
});

test('controleerTaak: fouten per veld', function () {
  assert.deepEqual(K.controleerTaak({ naam: ' ', begin: '-03', einde: '27-Q1', status: 'klaar' }).fouten, {
    naam: 'Geef de taak een naam.', begin: 'Vul bij het begin een jaar in tussen 1900 en 2200.', einde: 'Vul bij het einde een jaar in tussen 1900 en 2200.'
  });
  const r = K.controleerTaak({ naam: 'x', begin: '2027-Q2', einde: '2027-03', status: 'klaar' });
  assert.equal(r.ok, false);
  assert.deepEqual(r.fouten, { einde: 'Het einde ligt voor het begin.' });
});

test('maakModel: hele jaren, kolommen per maand en posities in procenten', function () {
  const m = K.maakModel(K.ontleed(PROJECT, 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.equal(m.weergave, 'maanden', 'tot en met twee jaar: maanden');
  assert.deepEqual([m.start, m.eind], [JAN27, JAN27 + 23]);
  assert.deepEqual(m.jaren, [2027, 2028]);
  assert.equal(m.kolommen.length, 24);
  assert.deepEqual(m.kolommen[2], { label: 'mrt', titel: 'maart 2027', nu: false });
  assert.deepEqual(m.kolommen[23], { label: 'dec', titel: 'december 2028', nu: false });
  assert.deepEqual(m.rijen.map(function (r) { return [r.naam, r.periode, r.links, r.breedte]; }), [
    ['Ontwerp', 'jan – mrt 2027', 0, 12.5], ['Bouw', 'Q2 – Q3 2027', 12.5, 25], ['Oplevering', 'jan 2028', 50, 4.1667]
  ]);
  assert.equal(m.vandaag, null);
  assert.equal(m.samenvatting, '3 taken · 2027 – 2028');
});

test('maakModel: kwartalen, en de lijn van vandaag', function () {
  const m = K.maakModel(K.ontleed(PROJECT, 'x.md'), { weergave: 'kwartalen', vandaag: { jaar: 2027, maand: 7, dag: 16, dagen: 31 } });
  assert.equal(m.weergave, 'kwartalen');
  assert.deepEqual(m.kolommen.map(function (k) { return k.label; }), ['Q1', 'Q2', 'Q3', 'Q4', 'Q1', 'Q2', 'Q3', 'Q4']);
  assert.deepEqual(m.kolommen.map(function (k) { return k.nu; }), [false, false, true, false, false, false, false, false]);
  assert.equal(m.kolommen[5].titel, 'Q2 2028');
  assert.equal(m.vandaag, 27.0833, 'halverwege juli 2027: zes en een halve maand van de 24');
  // de posities hangen niet van de weergave af
  assert.deepEqual(m.rijen.map(function (r) { return [r.links, r.breedte]; }), [[0, 12.5], [12.5, 25], [50, 4.1667]]);
});

test('maakModel: de standaardweergave, een leeg project en taken die niet te plaatsen zijn', function () {
  assert.equal(K.standaardWeergave(12), 'maanden');
  assert.equal(K.standaardWeergave(24), 'maanden');
  assert.equal(K.standaardWeergave(36), 'kwartalen');
  const lang = K.ontleed('| Taak | Begin | Einde |\n| --- | --- | --- |\n| A | 2026-12 | 2029-01 |\n| B | onzin | 2040-01 |\n', 'x.md');
  const m = K.maakModel(lang, { weergave: null, vandaag: BUITEN });
  assert.equal(m.weergave, 'kwartalen');
  assert.deepEqual(m.jaren, [2026, 2027, 2028, 2029], 'de taak die niet te plaatsen is, rekt de tijdlijn niet op');
  assert.equal(m.kolommen.length, 16);
  assert.equal(m.rijen[1].fout, 'Niet te plaatsen: het begin ‘onzin’ is geen maand of kwartaal.');
  assert.deepEqual([m.rijen[1].links, m.rijen[1].breedte, m.rijen[1].periode], [0, 0, '']);
  assert.equal(m.samenvatting, '2 taken · 2026 – 2029');
  const leeg = K.maakModel(K.ontleed('# Leeg\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual([leeg.jaren, leeg.kolommen.length, leeg.rijen.length, leeg.samenvatting], [[2026], 12, 0, '0 taken · 2026']);
  assert.equal(leeg.kolommen[10].nu, true);
  assert.equal(leeg.vandaag, 91.25, '29 november: 10 maanden en 28,5 van de 30 dagen, van de 12 maanden');
  assert.equal(K.maakModel(K.ontleed('| Taak | Begin | Einde |\n|---|---|---|\n| A | 2027-01 | 2027-01 |\n', 'x.md'), { weergave: null, vandaag: BUITEN }).samenvatting, '1 taak · 2027');
});

test('tekenTijdlijn: elke taak is te wijzigen via haar naam en haar balk; posities in de stijl', function () {
  const m = K.maakModel(K.ontleed(PROJECT, 'x.md'), { weergave: 'kwartalen', vandaag: { jaar: 2027, maand: 7, dag: 16, dagen: 31 } });
  const h = K.tekenTijdlijn(m);
  assert.match(h, /^<div class="tl met-vandaag" data-weergave="kwartalen" style="--tl-kolommen:8;--tl-jaren:2;--tl-vandaag:27\.0833%">/);
  assert.equal((h.match(/class="tl-rij"/g) || []).length, 3);
  assert.equal((h.match(/class="tl-kolom/g) || []).length - (h.match(/class="tl-kolommen/g) || []).length, 8);
  assert.match(h, /<button type="button" class="tl-taak" data-act="taak-bewerk" data-nr="1" title="Taak wijzigen">Bouw<\/button>/);
  assert.match(h, /<div class="tl-balk status-gepland" data-act="taak-bewerk" data-nr="1" style="left:calc\(12\.5% \+ 2px\);width:calc\(25% - 4px\)" title="Bouw\nQ2 – Q3 2027\nGepland · Bram"><span>Q2 – Q3 2027<\/span><\/div>/);
  // vandaag is juli 2027: Ontwerp (tot en met maart, bezig) is te laat (v8)
  assert.match(h, /<span class="tl-meta"><span class="status status-bezig laat">Bezig<\/span><span class="tl-laat" title="[^"]+">Te laat<\/span><span class="tl-wanneer">jan – mrt 2027<\/span><span class="tl-eigenaar">Anna<\/span><\/span>/);
  assert.match(h, /<span class="status status-klaar">Klaar<\/span><span class="tl-wanneer">jan 2028<\/span><\/span>/, 'zonder eigenaar');
  assert.match(h, /<span class="tl-toelichting" title="Eerste schetsen">Eerste schetsen<\/span>/);
  // er is geen weergave zonder knoppen meer: ook zonder map is alles te wijzigen (v2)
  assert.equal((h.match(/data-act="taak-bewerk"/g) || []).length, 6, 'per taak de naam en de balk');
  assert.equal(K.tekenTijdlijn(m, { bewerkbaar: false }), h);
});

/* ---- mijlpalen (v4) ---- */
const MIJLPALEN = '# Plan\n\n| Taak | Begin | Einde | Status | Eigenaar |\n| --- | --- | --- | --- | --- |\n| Bouw | 2027-01 | 2027-06 | bezig | Bram |\n| Besluit | 2027-03 | | klaar | Anna |\n| Oplevering | 2027-Q3 |  | gepland | |\n| Kapot | maart | | gepland | |\n';

test('mijlpaal: een regel met een begin en een leeg einde; een leeg einde zonder geldig begin blijft een fout', function () {
  const t = K.ontleed(MIJLPALEN, 'x.md').taken;
  assert.deepEqual(t.map(function (x) { return [x.naam, x.mijlpaal, x.van, x.tot, x.einde, x.fout]; }), [
    ['Bouw', false, JAN27, JAN27 + 5, '2027-06', ''],
    ['Besluit', true, JAN27 + 2, JAN27 + 2, '', ''],
    ['Oplevering', true, JAN27 + 6, JAN27 + 8, '', ''],
    ['Kapot', false, null, null, '', 'Niet te plaatsen: het begin ‘maart’ is geen maand of kwartaal.']
  ]);
  // een einde dat er wel staat maar niet klopt, is geen mijlpaal maar een fout
  assert.equal(K.ontleed('| Taak | Begin | Einde |\n|---|---|---|\n| A | 2027-01 | straks |\n', 'x.md').taken[0].fout, 'Niet te plaatsen: het einde ‘straks’ is geen maand of kwartaal.');
});

test('mijlpaal: het taakvenster laat het einde leeg, en zetTaak schrijft een lege cel', function () {
  const c = K.controleerTaak({ naam: 'Besluit', begin: '2027-3', einde: '2020-01', mijlpaal: true, status: 'klaar', eigenaar: '', toelichting: '' });
  assert.deepEqual(c, { ok: true, fouten: {}, taak: { naam: 'Besluit', begin: '2027-03', einde: '', status: 'klaar', eigenaar: '', toelichting: '', fase: '', na: '' } }, 'het einde uit het venster telt niet mee, ook niet als het voor het begin ligt');
  assert.deepEqual(K.controleerTaak({ naam: 'x', begin: 'onzin', einde: '', mijlpaal: true }).fouten, { begin: 'Vul bij het begin een jaar in tussen 1900 en 2200.' });
  assert.deepEqual(K.controleerTaak({ naam: 'x', begin: '2027-01', einde: '' }).fouten, { einde: 'Vul bij het einde een jaar in tussen 1900 en 2200.' }, 'zonder het vinkje is een leeg einde een fout');
  const na = K.zetTaak(MIJLPALEN, null, c.taak).split('\n');
  assert.equal(na[8], '| Besluit | 2027-03 | | klaar | |');
  // een taak wordt een mijlpaal en weer een taak: alleen haar eigen regel verandert
  const mijlpaal = K.zetTaak(MIJLPALEN, 0, { naam: 'Bouw', begin: '2027-01', einde: '', status: 'bezig', eigenaar: 'Bram', toelichting: '' });
  assert.equal(mijlpaal.split('\n')[4], '| Bouw | 2027-01 | | bezig | Bram |');
  assert.equal(K.ontleed(mijlpaal, 'x.md').taken[0].mijlpaal, true);
  assert.equal(K.zetTaak(mijlpaal, 0, { naam: 'Bouw', begin: '2027-01', einde: '2027-06', status: 'bezig', eigenaar: 'Bram', toelichting: '' }), MIJLPALEN);
  // dezelfde waarden laten de regel van een mijlpaal zoals de gebruiker hem schreef (met twee spaties in de lege cel)
  assert.equal(K.zetTaak(MIJLPALEN, 2, { naam: 'Oplevering', begin: '2027-Q3', einde: '', status: 'gepland', eigenaar: '', toelichting: '' }), MIJLPALEN);
});

test('mijlpaal: in het model midden in haar maand of kwartaal, apart geteld; op de tijdlijn een ruit', function () {
  const m = K.maakModel(K.ontleed(MIJLPALEN, 'x.md'), { weergave: 'maanden', vandaag: BUITEN });
  assert.deepEqual(m.rijen.map(function (r) { return [r.naam, r.mijlpaal, r.periode, r.midden]; }), [
    ['Bouw', false, 'jan – jun 2027', 25], ['Besluit', true, 'mrt 2027', 20.8333], ['Oplevering', true, 'Q3 2027', 62.5], ['Kapot', false, '', 0]
  ]);
  assert.equal(m.samenvatting, '2 taken · 2 mijlpalen · 2027');
  assert.equal(K.maakModel(K.ontleed('| Taak | Begin | Einde |\n|---|---|---|\n| M | 2027-05 | |\n', 'x.md'), { weergave: null, vandaag: BUITEN }).samenvatting, '0 taken · 1 mijlpaal · 2027', 'ook een mijlpaal alleen bepaalt de jaren');
  const h = K.tekenTijdlijn(m);
  assert.match(h, /<div class="tl-ruit status-klaar" data-act="taak-bewerk" data-nr="1" style="left:20\.8333%" title="Besluit\nMijlpaal: mrt 2027\nKlaar · Anna"><\/div>/);
  assert.match(h, /<div class="tl-ruit status-gepland" data-act="taak-bewerk" data-nr="2" style="left:62\.5%" title="Oplevering\nMijlpaal: Q3 2027\nGepland"><\/div>/);
  assert.equal((h.match(/class="tl-ruit/g) || []).length, 2);
  assert.equal((h.match(/class="tl-balk/g) || []).length, 1, 'een mijlpaal heeft geen balk');
  assert.match(h, /<span class="tl-wanneer">mrt 2027<\/span>/, 'onder de naam staat het moment');
  // de plaats hangt niet van de weergave af
  assert.deepEqual(K.maakModel(K.ontleed(MIJLPALEN, 'x.md'), { weergave: 'kwartalen', vandaag: BUITEN }).rijen.map(function (r) { return r.midden; }), [25, 20.8333, 62.5, 0]);
});

/* ---- fasen (v5) ---- */
const KOP7 = '| Taak | Begin | Einde | Status | Eigenaar | Toelichting | Fase |\n| --- | --- | --- | --- | --- | --- | --- |\n';
const FASEN = '# Plan\n\n' + KOP7 + '| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | Voorbereiding |\n| Bouwen | 2027-04 | 2027-09 | bezig | Bram | | Uitvoering |\n| Los | 2027-03 | 2027-03 | gepland | | | |\n| Contract | 2027-03 | | gepland | Anna | | Voorbereiding |\n| Kapot | x | y | gepland | | | Uitvoering |\n';

test('fasen: de kolom Fase; de namen in de volgorde van het bestand', function () {
  const p = K.ontleed(FASEN, 'x.md');
  assert.equal(p.tabel.index.fase, 6);
  assert.deepEqual(p.taken.map(function (t) { return t.fase; }), ['Voorbereiding', 'Uitvoering', '', 'Voorbereiding', 'Uitvoering']);
  assert.deepEqual(K.faseNamen(p), ['Voorbereiding', 'Uitvoering']);
  assert.deepEqual(K.faseNamen(K.ontleed(PROJECT, 'x.md')), []);
  assert.equal(K.faseNaam('  Fase   een '), 'Fase een');
  assert.equal(K.tekenFaseKeuze(['A & B', 'C"']), '<option value="A &amp; B"></option><option value="C&quot;"></option>');
  assert.equal(K.tekenFaseKeuze([]), '');
});

test('fasen: zetTaak zet de kolom Fase er pas bij als er een fase is; een nieuw project heeft haar niet', function () {
  assert.ok(!/Fase/.test(K.nieuwProject('Nieuw')), 'een nieuw project heeft de zes vaste kolommen');
  assert.ok(!/Fase/.test(K.zetTaak(K.nieuwProject('Nieuw'), null, TAAK)), 'zonder fase komt de kolom er niet bij');
  assert.ok(!/Fase/.test(K.zetTaak('# Leeg\n', null, TAAK)), 'ook niet in een nieuwe tabel');
  const met = K.zetTaak(K.nieuwProject('Nieuw'), null, Object.assign({}, TAAK, { fase: ' Nazorg ' })).split('\n');
  assert.deepEqual(met.slice(2), ['| Taak | Begin | Einde | Status | Eigenaar | Toelichting | Fase |', '| --- | --- | --- | --- | --- | --- | --- |', '| Testen | 2027-09 | 2027-Q4 | gepland | Carla | | Nazorg |', '']);
  assert.match(K.zetTaak('# Leeg\n', null, Object.assign({}, TAAK, { fase: 'Nazorg' })), /\| Toelichting \| Fase \|\n\| --- \| --- \| --- \| --- \| --- \| --- \| --- \|\n\| Testen .* \| Nazorg \|\n$/);
  // een taak in een andere fase zetten of eruit halen raakt alleen haar eigen regel
  const voor = FASEN.split('\n');
  const ander = K.zetTaak(FASEN, 2, { naam: 'Los', begin: '2027-03', einde: '2027-03', status: 'gepland', eigenaar: '', toelichting: '', fase: 'Uitvoering' }).split('\n');
  assert.equal(ander[6], '| Los | 2027-03 | 2027-03 | gepland | | | Uitvoering |');
  ander[6] = voor[6];
  assert.deepEqual(ander, voor);
  assert.equal(K.zetTaak(FASEN, 0, { naam: 'Zoeken', begin: '2027-01', einde: '2027-02', status: 'klaar', eigenaar: 'Anna', toelichting: '', fase: '' }).split('\n')[4], '| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | |');
  assert.equal(K.controleerTaak({ naam: 'x', begin: '2027-01', einde: '2027-02', fase: '  Fase \n 1 ' }).taak.fase, 'Fase 1');
});

test('fasen: hernoemFase wijzigt alleen de cel Fase van de taken in die fase', function () {
  const voor = FASEN.split('\n'), na = K.hernoemFase(FASEN, 'Voorbereiding', ' Start | fase 1 ').split('\n');
  assert.equal(na[4], '| Zoeken | 2027-01 | 2027-02 | klaar | Anna | | Start \\| fase 1 |');
  assert.equal(na[7], '| Contract | 2027-03 | | gepland | Anna | | Start \\| fase 1 |');
  [4, 7].forEach(function (i) { na[i] = voor[i]; });
  assert.deepEqual(na, voor, 'de andere regels zijn onaangeroerd');
  assert.deepEqual(K.faseNamen(K.ontleed(K.hernoemFase(FASEN, 'Voorbereiding', 'Start | fase 1'), 'x.md')), ['Start | fase 1', 'Uitvoering']);
  assert.equal(K.hernoemFase(FASEN, 'Bestaat niet', 'X'), FASEN);
  assert.equal(K.hernoemFase(FASEN, 'Uitvoering', 'Uitvoering'), FASEN, 'dezelfde naam verandert niets');
  assert.equal(K.hernoemFase(PROJECT, 'Voorbereiding', 'X'), PROJECT, 'zonder de kolom Fase verandert er niets');
  // samenvoegen: een fase de naam van een andere geven
  assert.deepEqual(K.faseNamen(K.ontleed(K.hernoemFase(FASEN, 'Uitvoering', 'Voorbereiding'), 'x.md')), ['Voorbereiding']);
  // CRLF en een BOM blijven
  const crlf = '\uFEFF' + FASEN.replace(/\n/g, '\r\n'), uit = K.hernoemFase(crlf, 'Uitvoering', 'Bouw');
  assert.equal(uit.charCodeAt(0), 0xFEFF);
  assert.ok(!/[^\r]\n/.test(uit));
  assert.deepEqual(K.faseNamen(K.ontleed(uit, 'x.md')), ['Voorbereiding', 'Bouw']);
});

test('fasen: in het model per fase de taken, de periode en de balk; zonder fase onder Zonder fase', function () {
  const m = K.maakModel(K.ontleed(FASEN, 'x.md'), { weergave: 'maanden', vandaag: BUITEN, dicht: ['Uitvoering'] });
  assert.deepEqual(m.fasen.map(function (f) { return [f.naam, f.label, f.nrs, f.dicht, f.aantal, f.periode, f.links, f.breedte]; }), [
    ['Voorbereiding', 'Voorbereiding', [0, 3], false, '2 taken', 'jan – mrt 2027', 0, 25],
    ['Uitvoering', 'Uitvoering', [1, 4], true, '2 taken', 'apr – sep 2027', 25, 50],
    ['', 'Zonder fase', [2], false, '1 taak', 'mrt 2027', 16.6667, 8.3333]
  ]);
  assert.deepEqual(m.rijen.map(function (r) { return r.fase; }), ['Voorbereiding', 'Uitvoering', '', 'Voorbereiding', 'Uitvoering']);
  assert.equal(m.samenvatting, '4 taken · 1 mijlpaal · 2027');
  assert.deepEqual(K.maakModel(K.ontleed(PROJECT, 'x.md'), { weergave: null, vandaag: BUITEN }).fasen, [], 'zonder fasen geen koppen');
  // een fase met alleen taken die niet te plaatsen zijn heeft geen balk
  const kapot = K.maakModel(K.ontleed(KOP7 + '| A | x | y | | | | Fase |\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual([kapot.fasen[0].periode, kapot.fasen[0].breedte, kapot.fasen[0].aantal], ['', 0, '1 taak']);
  // namen die op eigenschappen van een object lijken, zijn gewone fasen
  const raar = K.maakModel(K.ontleed(KOP7 + '| A | 2027-01 | 2027-01 | | | | __proto__ |\n| B | 2027-01 | 2027-01 | | | | constructor |\n| C | 2027-01 | 2027-01 | | | | __proto__ |\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual(raar.fasen.map(function (f) { return [f.naam, f.nrs]; }), [['__proto__', [0, 2]], ['constructor', [1]]]);
});

test('fasen: op de tijdlijn een kop per fase met haar taken eronder; een ingeklapte fase toont alleen de kop', function () {
  const p = K.ontleed(FASEN, 'x.md');
  const h = K.tekenTijdlijn(K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN }));
  // de volgorde: de kop van een fase, haar taken, de volgende kop
  assert.deepEqual((h.match(/class="tl-fasenaam"[^>]*>[^<]*|class="tl-taak"[^>]*>[^<]*/g) || []).map(function (x) { return (/tl-fasenaam/.test(x) ? 'fase ' : '') + x.replace(/^[^>]*>/, ''); }),
    ['fase Voorbereiding', 'Zoeken', 'Contract', 'fase Uitvoering', 'Bouwen', 'Kapot', 'fase Zonder fase', 'Los']);
  assert.match(h, /<div class="tl-rij tl-fase"><div class="tl-naam"><button type="button" class="tl-fasenaam" data-act="fase-klap" data-fase="Voorbereiding" aria-expanded="true" title="Fase inklappen">Voorbereiding<\/button><span class="tl-fasetel">2 taken<\/span><button type="button" class="tl-fasepen" data-act="fase-bewerk" data-fase="Voorbereiding" title="Fase hernoemen" aria-label="Fase hernoemen">/);
  assert.match(h, /<div class="tl-fasebalk" style="left:calc\(0% \+ 2px\);width:calc\(25% - 4px\)" title="Voorbereiding\njan – mrt 2027\n2 taken"><\/div>/);
  assert.match(h, /data-act="fase-klap" data-fase="" aria-expanded="true" title="Fase inklappen">Zonder fase<\/button><span class="tl-fasetel">1 taak<\/span><span class="tl-schuif">/, 'Zonder fase is geen echte fase: geen potlood');
  assert.equal((h.match(/data-act="fase-bewerk"/g) || []).length, 2);
  assert.equal((h.match(/class="tl-rij"/g) || []).length, 5, 'elke taak staat er één keer');
  const dicht = K.tekenTijdlijn(K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN, dicht: ['Voorbereiding', ''] }));
  assert.deepEqual((dicht.match(/class="tl-taak"[^>]*>[^<]*/g) || []).map(function (x) { return x.replace(/^[^>]*>/, ''); }), ['Bouwen', 'Kapot']);
  assert.match(dicht, /data-fase="Voorbereiding" aria-expanded="false" title="Fase uitklappen">/);
  assert.equal((dicht.match(/class="tl-fasebalk"/g) || []).length, 3, 'de balk van een ingeklapte fase blijft staan');
  // zonder fasen is de tijdlijn zoals ze was
  assert.ok(!/tl-fase/.test(K.tekenTijdlijn(K.maakModel(K.ontleed(PROJECT, 'x.md'), { weergave: null, vandaag: BUITEN }))));
  // de naam van een fase is tekst van de gebruiker
  const vuil = K.tekenTijdlijn(K.maakModel(K.ontleed(KOP7 + '| A | 2027-01 | 2027-01 | | | | <img src=x onerror="alert(1)"> |\n', 'x.md'), { weergave: null, vandaag: BUITEN }));
  assert.ok(!/<img/.test(vuil));
  assert.equal((vuil.match(/&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/g) || []).length, 4, 'in de knop, de twee kenmerken data-fase en de tooltip van de balk');
});

/* ---- de volgorde wijzigen (v6) ---- */
test('verplaatsTaak: de regel van de taak wisselt met die van haar buur; de regels zelf blijven zoals ze zijn', function () {
  const tekst = '# Plan\n\n| Taak    | Begin   | Einde   |\n|---|---|---|\n| Een     | 2027-01 | 2027-02 |\n| Twee | 2027-03 | 2027-04 | extra |\n|Drie|2027-05|2027-06|\n\nslot\n';
  const voor = tekst.split('\n');
  let r = K.verplaatsTaak(tekst, 0, 1);
  assert.equal(r.nr, 1, 'de taak heeft daarna het nummer van haar buur');
  assert.deepEqual(r.tekst.split('\n'), [voor[0], voor[1], voor[2], voor[3], voor[5], voor[4], voor[6], voor[7], voor[8], voor[9]]);
  r = K.verplaatsTaak(tekst, 2, -1);
  assert.equal(r.nr, 1);
  assert.deepEqual(r.tekst.split('\n').slice(4, 7), [voor[4], voor[6], voor[5]]);
  // heen en terug geeft precies het bestand van het begin
  assert.equal(K.verplaatsTaak(K.verplaatsTaak(tekst, 1, 1).tekst, 2, -1).tekst, tekst);
  // de eerste kan niet omhoog, de laatste niet omlaag, en een taak die niet bestaat verandert niets
  assert.deepEqual(K.verplaatsTaak(tekst, 0, -1), { tekst: tekst, nr: 0 });
  assert.deepEqual(K.verplaatsTaak(tekst, 2, 1), { tekst: tekst, nr: 2 });
  assert.deepEqual(K.verplaatsTaak(tekst, 7, 1), { tekst: tekst, nr: 7 });
  assert.deepEqual(K.verplaatsTaak('# Leeg\n', 0, 1), { tekst: '# Leeg\n', nr: 0 });
});

test('verplaatsTaak: CRLF blijft, ook als de laatste regel van de tabel geen regeleinde heeft', function () {
  const tekst = '\uFEFF# Plan\r\n\r\n| Taak | Begin | Einde |\r\n|---|---|---|\r\n| Een | 2027-01 | 2027-02 |\r\n| Twee | 2027-03 | 2027-04 |';
  const na = K.verplaatsTaak(tekst, 0, 1).tekst;
  assert.equal(na, '\uFEFF# Plan\r\n\r\n| Taak | Begin | Einde |\r\n|---|---|---|\r\n| Twee | 2027-03 | 2027-04 |\r\n| Een | 2027-01 | 2027-02 |');
  assert.equal(K.verplaatsTaak(na, 1, -1).tekst, tekst);
});

test('verplaatsTaak: binnen haar fase, ook als de taken van de fase in het bestand niet bij elkaar staan', function () {
  // FASEN: Zoeken (Voorbereiding), Bouwen (Uitvoering), Los (zonder), Contract (Voorbereiding), Kapot (Uitvoering)
  const voor = FASEN.split('\n');
  const r = K.verplaatsTaak(FASEN, 0, 1), na = r.tekst.split('\n');
  assert.equal(r.nr, 3, 'Zoeken wisselt met Contract, de volgende taak van haar fase');
  assert.deepEqual(na.slice(4, 9), [voor[7], voor[5], voor[6], voor[4], voor[8]]);
  assert.deepEqual(K.verplaatsTaak(FASEN, 3, 1), { tekst: FASEN, nr: 3 }, 'Contract is de laatste van haar fase');
  assert.deepEqual(K.verplaatsTaak(FASEN, 2, -1), { tekst: FASEN, nr: 2 }, 'Los is de enige zonder fase');
  assert.equal(K.verplaatsTaak(FASEN, 4, -1).nr, 1, 'Kapot (niet te plaatsen) schuift gewoon mee');
});

test('verplaatsFase: de hele fase een plaats hoger of lager; de regels komen per fase bij elkaar', function () {
  const voor = FASEN.split('\n');
  // de volgorde is Voorbereiding, Uitvoering, Zonder fase
  let na = K.verplaatsFase(FASEN, 'Uitvoering', -1);
  assert.deepEqual(na.split('\n').slice(4, 9), [voor[5], voor[8], voor[4], voor[7], voor[6]], 'Uitvoering (Bouwen, Kapot), Voorbereiding (Zoeken, Contract), Zonder fase (Los)');
  assert.deepEqual(K.faseNamen(K.ontleed(na, 'x.md')), ['Uitvoering', 'Voorbereiding']);
  assert.deepEqual(na.split('\n').slice(0, 4).concat(na.split('\n').slice(9)), voor.slice(0, 4).concat(voor.slice(9)), 'buiten de regels van de taken verandert niets');
  // de taken zonder fase zijn ook een groep die kan schuiven
  na = K.verplaatsFase(FASEN, '', -1);
  assert.deepEqual(K.maakModel(K.ontleed(na, 'x.md'), { weergave: null, vandaag: BUITEN }).fasen.map(function (f) { return f.label; }), ['Voorbereiding', 'Zonder fase', 'Uitvoering']);
  assert.equal(K.verplaatsFase(FASEN, 'Voorbereiding', -1), FASEN, 'de eerste kan niet omhoog');
  assert.equal(K.verplaatsFase(FASEN, '', 1), FASEN, 'de laatste kan niet omlaag');
  assert.equal(K.verplaatsFase(FASEN, 'Bestaat niet', 1), FASEN);
  assert.equal(K.verplaatsFase(PROJECT, '', 1), PROJECT, 'zonder fasen is er niets te verplaatsen');
  // elke taak staat er daarna nog precies één keer
  assert.deepEqual(K.ontleed(K.verplaatsFase(FASEN, 'Voorbereiding', 1), 'x.md').taken.map(function (t) { return t.naam; }).sort(), ['Bouwen', 'Contract', 'Kapot', 'Los', 'Zoeken']);
});

test('de volgorde in het model en op de tijdlijn: pijlen per taak en per fase, uit waar het niet verder kan', function () {
  const m = K.maakModel(K.ontleed(FASEN, 'x.md'), { weergave: 'maanden', vandaag: BUITEN });
  assert.deepEqual(m.rijen.map(function (r) { return [r.naam, r.op, r.neer]; }), [['Zoeken', false, true], ['Bouwen', false, true], ['Los', false, false], ['Contract', true, false], ['Kapot', true, false]]);
  assert.deepEqual(m.fasen.map(function (f) { return [f.label, f.op, f.neer]; }), [['Voorbereiding', false, true], ['Uitvoering', true, true], ['Zonder fase', true, false]]);
  const h = K.tekenTijdlijn(m);
  assert.match(h, /<span class="tl-schuif"><button type="button" class="tl-pijl" data-act="taak-omhoog" data-nr="0" title="Omhoog" aria-label="Omhoog" disabled><svg [^>]*aria-hidden="true"><path d="[^"]+"\/><\/svg><\/button><button type="button" class="tl-pijl" data-act="taak-omlaag" data-nr="0" title="Omlaag" aria-label="Omlaag"><svg /);
  assert.match(h, /data-act="taak-omhoog" data-nr="3" title="Omhoog" aria-label="Omhoog"><svg .*?data-act="taak-omlaag" data-nr="3" title="Omlaag" aria-label="Omlaag" disabled>/);
  assert.ok(!/data-act="taak-om(hoog|laag)" data-nr="2"/.test(h), 'een taak die alleen in haar groep staat, heeft geen pijlen');
  assert.match(h, /data-act="fase-omhoog" data-fase="Uitvoering" title="Omhoog" aria-label="Omhoog"><svg .*?data-act="fase-omlaag" data-fase="Uitvoering" title="Omlaag" aria-label="Omlaag"><svg /);
  assert.match(h, /data-act="fase-omlaag" data-fase="" title="Omlaag" aria-label="Omlaag" disabled>/);
  // zonder fasen: alle taken zijn één groep
  const zonder = K.maakModel(K.ontleed(PROJECT, 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual(zonder.rijen.map(function (r) { return [r.op, r.neer]; }), [[false, true], [true, true], [true, false]]);
  assert.ok(!/fase-om/.test(K.tekenTijdlijn(zonder)));
  // één taak: niets te verplaatsen, dus geen pijlen
  assert.ok(!/tl-schuif/.test(K.tekenTijdlijn(K.maakModel(K.ontleed('| Taak | Begin | Einde |\n|---|---|---|\n| A | 2027-01 | 2027-01 |\n', 'x.md'), { weergave: null, vandaag: BUITEN }))));
});

/* ---- voorgangers (v7): de kolom Na noemt de taak die eerst klaar moet zijn ---- */
const VOLGT = '# Plan\n\n| Taak | Begin | Einde | Na |\n| --- | --- | --- | --- |\n| Ontwerp | 2027-01 | 2027-03 | |\n| Bouw | 2027-05 | 2027-06 | Ontwerp |\n| Testen | 2027-06 | 2027-07 | Bouw |\n| Live | 2027-07 | | Testen |\n| Nazorg | 2027-08 | 2027-09 | Bestaat niet |\n| Vooraf | 2027-02 | 2027-02 | Live |\n';
function soorten(x) { return x.lijnen.map(function (l) { return l.soort + (l.fout ? '!' : ''); }); }

test('voorgangers: de kolom Na; zetTaak zet de kolom er pas bij als er een voorganger is', function () {
  const p = K.ontleed(VOLGT, 'x.md');
  assert.equal(p.tabel.index.na, 3);
  assert.deepEqual(p.taken.map(function (t) { return t.na; }), ['', 'Ontwerp', 'Bouw', 'Testen', 'Bestaat niet', 'Live']);
  // een bestand zonder de kolom: ze komt erbij als een taak een voorganger krijgt, en anders niet
  assert.equal(K.ontleed(PROJECT, 'x.md').taken[1].na, '');
  assert.equal(K.zetTaak(PROJECT, 1, Object.assign({}, TAAK, { na: '' })).indexOf('| Na |'), -1);
  const met = K.zetTaak(PROJECT, 1, Object.assign({}, TAAK, { na: ' Ontwerp ' }));
  assert.ok(met.indexOf('| Taak | Begin | Einde | Status | Eigenaar | Toelichting | Na |\n| --- | --- | --- | --- | --- | --- | --- |\n| Ontwerp | 2027-01 | 2027-03 | bezig | Anna | Eerste schetsen |\n| Testen | 2027-09 | 2027-Q4 | gepland | Carla | | Ontwerp |\n') >= 0, met);
  assert.equal(K.ontleed(met, 'x.md').taken[1].na, 'Ontwerp');
  // de voorganger weghalen maakt de cel leeg; de kolom blijft
  const zonder = K.zetTaak(VOLGT, 1, { naam: 'Bouw', begin: '2027-05', einde: '2027-06', na: '' });
  assert.ok(zonder.indexOf('| Taak | Begin | Einde | Na | Status |\n') >= 0 && zonder.indexOf('| Bouw | 2027-05 | 2027-06 | | gepland |\n') >= 0, zonder);
  assert.deepEqual(K.controleerTaak({ naam: 'A', begin: '2027-01', einde: '2027-02', status: 'bezig', na: '  Een   ander ' }).taak.na, 'Een ander');
  assert.equal(K.nieuwProject('Nieuw').indexOf('Na'), -1, 'een nieuw project heeft de kolom niet');
});

test('voorgangers: bewaarTaak laat de kolom Na volgen als een taak een andere naam krijgt', function () {
  const na = K.bewaarTaak(VOLGT, 1, { naam: 'Bouwen | fase 2', begin: '2027-05', einde: '2027-06', na: 'Ontwerp' });
  assert.deepEqual(K.ontleed(na, 'x.md').taken.map(function (t) { return t.naam + '<' + t.na; }), ['Ontwerp<', 'Bouwen | fase 2<Ontwerp', 'Testen<Bouwen | fase 2', 'Live<Testen', 'Nazorg<Bestaat niet', 'Vooraf<Live']);
  // vergeleken met zetTaak is alleen de regel van haar opvolger anders
  const oud = K.zetTaak(VOLGT, 1, { naam: 'Bouwen | fase 2', begin: '2027-05', einde: '2027-06', na: 'Ontwerp' }).split('\n'), nieuw = na.split('\n');
  assert.deepEqual(nieuw.map(function (r, i) { return r === oud[i] ? null : i; }).filter(function (i) { return i !== null; }), [6]);
  assert.equal(nieuw[6], '| Testen | 2027-06 | 2027-07 | Bouwen \\| fase 2 |');
  // dezelfde naam, een nieuwe taak, of een naam die twee taken hebben: de kolom Na blijft zoals ze is
  const zelfde = { naam: 'Bouw', begin: '2027-04', einde: '2027-06', na: 'Ontwerp' };
  assert.equal(K.bewaarTaak(VOLGT, 1, zelfde), K.zetTaak(VOLGT, 1, zelfde));
  assert.equal(K.bewaarTaak(VOLGT, null, TAAK), K.zetTaak(VOLGT, null, TAAK));
  assert.equal(K.bewaarTaak(PROJECT, 0, TAAK), K.zetTaak(PROJECT, 0, TAAK), 'zonder de kolom Na is er niets te volgen');
  const dubbel = VOLGT.replace('| Nazorg |', '| Bouw |');
  const d = K.bewaarTaak(dubbel, 1, { naam: 'Anders', begin: '2027-05', einde: '2027-06', na: 'Ontwerp' });
  assert.equal(K.ontleed(d, 'x.md').taken[2].na, 'Bouw', 'er is nog een taak die Bouw heet: Testen blijft daarnaar wijzen');
  assert.throws(function () { K.bewaarTaak(VOLGT, 99, TAAK); }, /taak 99 bestaat niet/);
});

test('voorgangers: het model waarschuwt als een taak begint voordat haar voorganger klaar is, en verschuift niets', function () {
  const p = K.ontleed(VOLGT, 'x.md'), m = K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN });
  assert.deepEqual(m.rijen.map(function (r) { return r.voor; }), [null, 0, 1, 2, null, 3]);
  assert.deepEqual(m.rijen.map(function (r) { return r.waarschuwing; }), ['', '', 'Begint voordat ‘Bouw’ klaar is.', '', 'De voorganger ‘Bestaat niet’ is niet gevonden.', 'Begint voor de mijlpaal ‘Live’.']);
  assert.equal(m.waarschuwingen, 3);
  assert.equal(m.samenvatting, '5 taken · 1 mijlpaal · 2027 · 3 waarschuwingen');
  assert.deepEqual(m.rijen.map(function (r) { return [r.links, r.breedte]; }), K.maakModel(K.ontleed(VOLGT.replace(/ \| [A-Za-z ]* \|\n/g, ' | |\n'), 'x.md'), { weergave: 'maanden', vandaag: BUITEN }).rijen.map(function (r) { return [r.links, r.breedte]; }), 'de balken staan waar ze zonder voorgangers ook staan');
  // de grenzen: direct erna is goed; een mijlpaal mag in de maand vallen waarin haar voorganger eindigt, en een taak mag
  // beginnen in de maand van de mijlpaal waar ze na komt
  const geval = function (a, b) {
    const t = '| Taak | Begin | Einde | Na |\n|---|---|---|---|\n| A | ' + a + ' | |\n| B | ' + b + ' | A |\n';
    const x = K.maakModel(K.ontleed(t, 'x.md'), { weergave: null, vandaag: BUITEN });
    return x.rijen[1].waarschuwing + '/' + x.waarschuwingen + '/' + (/ · 1 waarschuwing$/.test(x.samenvatting));
  };
  assert.equal(geval('2027-01 | 2027-03', '2027-04 | 2027-05'), '/0/false');
  assert.equal(geval('2027-01 | 2027-03', '2027-03 | 2027-05'), 'Begint voordat ‘A’ klaar is./1/true');
  assert.equal(geval('2027-01 | 2027-Q1', '2027-Q1 | 2027-Q2'), 'Begint voordat ‘A’ klaar is./1/true');
  assert.equal(geval('2027-01 | 2027-03', '2027-03 | '), '/0/false');
  assert.equal(geval('2027-01 | 2027-03', '2027-02 | '), 'Valt voordat ‘A’ klaar is./1/true');
  assert.equal(geval('2027-03 | ', '2027-03 | 2027-05'), '/0/false');
  assert.equal(geval('2027-03 | ', '2027-02 | 2027-05'), 'Begint voor de mijlpaal ‘A’./1/true');
  assert.equal(geval('2027-03 | ', '2027-02 | '), 'Valt voor de mijlpaal ‘A’./1/true');
  // een taak die niet te plaatsen is, geeft geen waarschuwing over de volgorde; naar zichzelf wijzen is 'niet gevonden'
  assert.equal(geval('x | y', '2027-02 | 2027-03'), '/0/false');
  const zelf = K.maakModel(K.ontleed('| Taak | Begin | Einde | Na |\n|---|---|---|---|\n| A | 2027-01 | 2027-02 | A |\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual([zelf.rijen[0].voor, zelf.rijen[0].waarschuwing, zelf.rijen[0].lijnen], [null, 'De voorganger ‘A’ is niet gevonden.', []]);
  // twee taken met dezelfde naam: de eerste andere taak met die naam telt
  const twee = K.maakModel(K.ontleed('| Taak | Begin | Einde | Na |\n|---|---|---|---|\n| A | 2027-01 | 2027-02 | A |\n| A | 2027-05 | 2027-06 | A |\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual(twee.rijen.map(function (r) { return r.voor; }), [1, 0]);
});

test('voorgangers: de lijn per rij in stukken; recht, terug of van boven in de balk', function () {
  const m = K.maakModel(K.ontleed(VOLGT, 'x.md'), { weergave: 'maanden', vandaag: BUITEN });
  assert.deepEqual(m.rijen.map(function (r) { return r.plaats; }), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(m.rijen.map(soorten), [
    ['stomp', 'onder'],                               // Ontwerp: de lijn vertrekt naar beneden
    ['boven', 'recht', 'stomp!', 'onder!'],           // Bouw begint later: een knik naar rechts; en vertrekt naar Testen
    ['in-boven!', 'stomp', 'onder'],                  // Testen begint voordat Bouw klaar is: van boven in de balk, rood
    ['boven', 'terug', 'stomp!', 'onder!'],           // Live (mijlpaal) ligt voor het einde van Testen: terug naar links
    ['door!'],                                        // Nazorg: de lijn van Live naar Vooraf loopt erdoor
    ['boven!', 'terug!']
  ]);
  // x is het einde van de voorganger in procenten (bij een mijlpaal haar midden, en dan verder van de ruit af)
  assert.deepEqual(m.rijen[1].lijnen[1], { soort: 'recht', x: 25, dx: 6, tot: 33.3333, mijlpaal: false, fout: false });
  assert.deepEqual(m.rijen[3].lijnen[1], { soort: 'terug', x: 58.3334, dx: 6, tot: 54.1667, mijlpaal: true, fout: false });
  assert.deepEqual(m.rijen[5].lijnen[1], { soort: 'terug', x: 54.1667, dx: 14, tot: 16.6666, mijlpaal: false, fout: true });
  // de opvolger staat boven haar voorganger: dezelfde stukken, omgekeerd
  const om = K.maakModel(K.ontleed('| Taak | Begin | Einde | Na |\n|---|---|---|---|\n| B | 2027-03 | 2027-04 | A |\n| Tussen | 2027-01 | 2027-12 | |\n| A | 2027-01 | 2027-03 | |\n| C | 2027-06 | 2027-07 | A |\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual(om.rijen.map(soorten), [['in-onder!'], ['door!'], ['stomp!', 'boven!', 'stomp', 'onder'], ['boven', 'recht']]);
  const h = K.tekenTijdlijn(m);
  assert.equal((h.match(/class="tl-lijn /g) || []).length, 16);
  assert.match(h, /<div class="tl-spoor"><i class="tl-lijn tl-stomp" style="left:calc\(25% - 2px\)"><\/i><i class="tl-lijn tl-onder" style="left:calc\(25% \+ 6px\)"><\/i><div class="tl-balk /);
  assert.match(h, /<i class="tl-lijn tl-recht" style="left:calc\(25% \+ 6px\);right:calc\(66\.6667% - 2px\)"><\/i>/);
  assert.match(h, /<i class="tl-lijn tl-in-boven fout" style="left:calc\(50% \+ 6px\)"><\/i>/);
  assert.match(h, /<i class="tl-lijn tl-terug" style="left:calc\(54\.1667% \+ 10px\);right:calc\(41\.6666% - 6px\)"><\/i>/);
  assert.match(h, /<i class="tl-lijn tl-stomp fout" style="left:calc\(54\.1667% \+ 6px\)"><\/i><i class="tl-lijn tl-onder fout" style="left:calc\(54\.1667% \+ 14px\)"><\/i><div class="tl-ruit /);
  assert.match(h, /<i class="tl-lijn tl-terug fout" style="left:calc\(16\.6666% - 2px\);right:calc\(45\.8333% - 14px\)"><\/i>/);
});

test('voorgangers met fasen: de lijn loopt door de kop van een fase, en is er niet als een van beide is ingeklapt', function () {
  const tekst = '# Plan\n\n' + KOP7.replace('| Fase |', '| Fase | Na |').replace(/\| --- \|\n$/, '| --- | --- |\n') +
    '| Zoeken | 2027-01 | 2027-02 | klaar | | | Een | |\n| Bouwen | 2027-04 | 2027-09 | bezig | | | Twee | Zoeken |\n| Los | 2027-03 | 2027-03 | | | | | Bouwen |\n| Contract | 2027-03 | | | | | Een | Zoeken |\n';
  const p = K.ontleed(tekst, 'x.md'), open = K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN });
  // op het scherm: kop Een, Zoeken, Contract, kop Twee, Bouwen, kop Zonder fase, Los
  assert.deepEqual(open.fasen.map(function (f) { return f.plaats; }), [0, 3, 5]);
  assert.deepEqual(open.rijen.map(function (r) { return r.plaats; }), [1, 4, 6, 2]);
  assert.deepEqual(open.rijen.map(soorten), [['stomp', 'onder', 'stomp', 'onder'], ['boven', 'recht', 'stomp!', 'onder!'], ['boven!', 'terug!'], ['door', 'boven', 'recht']]);
  assert.deepEqual(open.fasen.map(soorten), [[], ['door'], ['door!']]);
  const h = K.tekenTijdlijn(open);
  assert.match(h, /<div class="tl-rij tl-fase">(?:(?!tl-rij).)*data-fase="Twee"(?:(?!tl-rij).)*<div class="tl-spoor"><i class="tl-lijn tl-door" style="left:calc\(16\.6667% \+ 6px\)"><\/i><div class="tl-fasebalk"/);
  // fase Twee dicht: Bouwen is niet te zien, dus geen lijn van Zoeken naar Bouwen en geen van Bouwen naar Los; de
  // waarschuwing van Los blijft
  const dicht = K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN, dicht: ['Twee'] });
  assert.deepEqual(dicht.rijen.map(function (r) { return r.plaats; }), [1, -1, 5, 2]);
  assert.deepEqual(dicht.rijen.map(soorten), [['stomp', 'onder'], [], [], ['boven', 'recht']]);
  assert.deepEqual(dicht.fasen.map(soorten), [[], [], []]);
  assert.equal(dicht.rijen[2].waarschuwing, 'Begint voordat ‘Bouwen’ klaar is.');
  assert.equal(dicht.waarschuwingen, 1);
});

test('voorgangers: het uitroepteken en de uitleg bij de taak, en de keuze in het taakvenster', function () {
  const p = K.ontleed(VOLGT, 'x.md'), h = K.tekenTijdlijn(K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN }));
  assert.equal((h.match(/class="tl-let"/g) || []).length, 3);
  assert.match(h, /<span class="tl-meta"><span class="status status-gepland">Gepland<\/span><span class="tl-let" role="img" aria-label="Let op: Begint voordat ‘Bouw’ klaar is\." title="Begint voordat ‘Bouw’ klaar is\.">!<\/span><span class="tl-wanneer">jun – jul 2027<\/span><\/span>/);
  assert.match(h, /title="Testen\njun – jul 2027\nGepland\nNa: Bouw\nLet op: Begint voordat ‘Bouw’ klaar is\."><span>/);
  assert.match(h, /title="Bouw\nmei – jun 2027\nGepland\nNa: Ontwerp"><span>/);
  // de keuze: elke andere taak, en een voorganger die niet (meer) bestaat blijft staan
  assert.equal(K.tekenNaKeuze(p, 1, 'Ontwerp'), '<option value="">Geen</option><option value="Ontwerp">Ontwerp</option><option value="Testen">Testen</option><option value="Live">Live</option><option value="Nazorg">Nazorg</option><option value="Vooraf">Vooraf</option>');
  assert.match(K.tekenNaKeuze(p, 4, 'Bestaat niet'), /<option value="Vooraf">Vooraf<\/option><option value="Bestaat niet">Bestaat niet \(niet gevonden\)<\/option>$/);
  assert.equal((K.tekenNaKeuze(p, null, '').match(/<option /g) || []).length, 7);
  assert.equal(K.tekenNaKeuze(K.ontleed('# Leeg\n', 'x.md'), null, ''), '<option value="">Geen</option>');
  // tekst van de gebruiker is ontsnapt, in de keuze en in de waarschuwing; een lange naam wordt in de waarschuwing afgekapt
  const vuil = '<img src=x onerror="alert(1)">&"', lang = 'x'.repeat(60);
  const t = '| Taak | Begin | Einde | Na |\n|---|---|---|---|\n| ' + vuil + ' | 2027-01 | 2027-03 | ' + lang + ' |\n| B | 2027-02 | 2027-03 | ' + vuil + ' |\n';
  const q = K.ontleed(t, 'x.md'), hv = K.tekenTijdlijn(K.maakModel(q, { weergave: null, vandaag: BUITEN })) + K.tekenNaKeuze(q, 1, vuil + '2');
  assert.ok(!/<img/.test(hv));
  assert.ok(hv.indexOf('title="Begint voordat ‘&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&quot;’ klaar is."') >= 0);
  assert.ok(hv.indexOf('<option value="&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&quot;2">&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&quot;2 (niet gevonden)</option>') >= 0);
  assert.ok(hv.indexOf('De voorganger ‘' + 'x'.repeat(40) + '…’ is niet gevonden.') >= 0);
});

/* ---- te laat, en de statussen vertraagd en vervallen (v8) ---- */
// vandaag is 29 november 2026: wat tot en met oktober liep en niet klaar is, is te laat
const STANDEN = '# Standen\n\n| Taak | Begin | Einde | Status | Na |\n| --- | --- | --- | --- | --- |\n' +
  '| Op tijd | 2026-09 | 2026-11 | bezig | |\n| Te laat | 2026-08 | 2026-10 | bezig | |\n| Klaar | 2026-08 | 2026-10 | klaar | |\n' +
  '| Vertraagd | 2026-Q3 | 2026-Q3 | Vertraagd | |\n| Vervallen | 2026-08 | 2026-09 | VERVALLEN | Op tijd |\n| Besluit | 2026-10 | | gepland | |\n' +
  '| Besluit klaar | 2026-10 | | klaar | |\n| Later | 2027-01 | 2027-02 | vertraagd | |\n| Kapot | x | y | bezig | |\n| Onbekend | 2026-12 | 2026-12 | uitgesteld | |\n';

test('statussen: vertraagd en vervallen, ook met hoofdletters in het bestand; wat de pagina niet kent, is gepland', function () {
  const p = K.ontleed(STANDEN, 'x.md');
  assert.deepEqual(p.taken.map(function (t) { return t.status; }), ['bezig', 'bezig', 'klaar', 'vertraagd', 'vervallen', 'gepland', 'klaar', 'vertraagd', 'bezig', 'gepland']);
  const c = function (status) { return K.controleerTaak({ naam: 'A', begin: '2027-01', einde: '2027-02', status: status }).taak.status; };
  assert.deepEqual(['vertraagd', 'vervallen', 'Vertraagd', 'uitgesteld', ''].map(c), ['vertraagd', 'vervallen', 'gepland', 'gepland', 'gepland']);
  // zetTaak schrijft de status in kleine letters, en laat een regel die niet verandert zoals ze is
  const na = K.zetTaak(STANDEN, 0, { naam: 'Op tijd', begin: '2026-09', einde: '2026-11', status: 'vervallen' });
  assert.ok(na.indexOf('| Op tijd | 2026-09 | 2026-11 | vervallen | |\n') >= 0, na);
  assert.ok(na.indexOf('| Vertraagd | 2026-Q3 | 2026-Q3 | Vertraagd | |\n') >= 0, 'de hoofdletter van de gebruiker blijft staan');
  assert.equal(K.zetTaak(STANDEN, 7, { naam: 'Later', begin: '2027-01', einde: '2027-02', status: 'vertraagd' }), STANDEN, 'dezelfde waarden: het bestand blijft gelijk');
  // (een status met hoofdletters wordt bij het bewaren van die taak in kleine letters geschreven, zoals bij elke status)
  assert.ok(K.zetTaak(STANDEN, 4, { naam: 'Vervallen', begin: '2026-08', einde: '2026-09', status: 'vervallen', na: 'Op tijd' }).indexOf('| Vervallen | 2026-08 | 2026-09 | vervallen | Op tijd |\n') >= 0);
});

test('te laat: het einde is voorbij en de status is niet klaar of vervallen', function () {
  const m = K.maakModel(K.ontleed(STANDEN, 'x.md'), { weergave: 'maanden', vandaag: BUITEN });
  assert.deepEqual(m.rijen.map(function (r) { return r.laat; }), ['',
    'Het einde (okt 2026) is voorbij en de status is niet Klaar.', '',
    'Het einde (Q3 2026) is voorbij en de status is niet Klaar.', '',
    'De mijlpaal (okt 2026) is voorbij en de status is niet Klaar.', '', '', '', '']);
  assert.equal(m.teLaat, 3);
  assert.equal(m.samenvatting, '8 taken · 2 mijlpalen · 2026 – 2027 · 3 te laat');
  // de grens is de maand: een taak tot en met deze maand is nog niet te laat, op de eerste dag van de volgende maand wel
  const op = function (jaar, maand, dag) { return K.maakModel(K.ontleed(STANDEN, 'x.md'), { weergave: null, vandaag: { jaar: jaar, maand: maand, dag: dag, dagen: 30 } }); };
  assert.equal(op(2026, 11, 30).rijen[0].laat, '');
  assert.equal(op(2026, 12, 1).rijen[0].laat, 'Het einde (nov 2026) is voorbij en de status is niet Klaar.');
  assert.equal(op(2026, 10, 31).rijen[1].laat, '');
  assert.equal(op(2026, 9, 30).rijen[3].laat, '', 'het kwartaal loopt tot en met september');
  assert.equal(op(2026, 10, 1).rijen[3].laat, 'Het einde (Q3 2026) is voorbij en de status is niet Klaar.');
  assert.deepEqual([op(2030, 1, 1).teLaat, op(2030, 1, 1).samenvatting], [6, '8 taken · 2 mijlpalen · 2026 – 2027 · 6 te laat'], 'klaar, vervallen en niet te plaatsen tellen nooit mee');
  assert.equal(op(2020, 1, 1).teLaat, 0);
  // een vervallen taak krijgt ook geen waarschuwing over haar voorganger (ze begint hier voor het einde van Op tijd)
  assert.deepEqual([m.rijen[4].voor, m.rijen[4].waarschuwing, m.waarschuwingen], [null, '', 0]);
  const bezig = K.maakModel(K.ontleed(STANDEN.replace('| VERVALLEN |', '| bezig |'), 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.deepEqual([bezig.rijen[4].voor, bezig.rijen[4].waarschuwing, bezig.samenvatting], [0, 'Begint voordat ‘Op tijd’ klaar is.', '8 taken · 2 mijlpalen · 2026 – 2027 · 4 te laat · 1 waarschuwing']);
});

test('te laat en de statussen op de tijdlijn: een etiket bij de naam, een rood einde aan de balk, en vervallen doorgestreept', function () {
  const h = K.tekenTijdlijn(K.maakModel(K.ontleed(STANDEN, 'x.md'), { weergave: 'maanden', vandaag: BUITEN }));
  assert.equal((h.match(/class="tl-laat"/g) || []).length, 3);
  assert.match(h, /<span class="tl-meta"><span class="status status-bezig laat">Bezig<\/span><span class="tl-laat" title="Het einde \(okt 2026\) is voorbij en de status is niet Klaar\.">Te laat<\/span><span class="tl-wanneer">aug – okt 2026<\/span><\/span>/);
  assert.match(h, /<div class="tl-balk status-bezig laat" data-act="taak-bewerk" data-nr="1" style="[^"]+" title="Te laat\naug – okt 2026\nBezig\nTe laat: Het einde \(okt 2026\) is voorbij en de status is niet Klaar\."><span>/);
  assert.match(h, /<div class="tl-balk status-vertraagd laat" data-act="taak-bewerk" data-nr="3" /);
  assert.match(h, /<div class="tl-ruit status-gepland laat" data-act="taak-bewerk" data-nr="5" style="[^"]+" title="Besluit\nMijlpaal: okt 2026\nGepland\nTe laat: De mijlpaal \(okt 2026\) is voorbij en de status is niet Klaar\.">/);
  assert.match(h, /<div class="tl-ruit status-klaar" data-act="taak-bewerk" data-nr="6" /);
  assert.match(h, /<div class="tl-balk status-bezig" data-act="taak-bewerk" data-nr="0" /, 'op tijd: geen teken');
  assert.match(h, /<div class="tl-balk status-vertraagd" data-act="taak-bewerk" data-nr="7" /, 'vertraagd, maar het einde is nog niet voorbij');
  // vervallen: de rij heeft haar eigen klasse (doorgestreept), en alleen die rij
  assert.equal((h.match(/class="tl-rij tl-vervallen"/g) || []).length, 1);
  assert.match(h, /<div class="tl-rij tl-vervallen" data-nr="4"><div class="tl-naam"><button type="button" class="tl-taak" data-act="taak-bewerk" data-nr="4" title="Taak wijzigen">Vervallen<\/button><span class="tl-meta"><span class="status status-vervallen">Vervallen<\/span>/);
  assert.match(h, /<div class="tl-balk status-vervallen" data-act="taak-bewerk" data-nr="4" /);
  assert.equal((h.match(/class="tl-rij"/g) || []).length, 9);
});

/* ---- slepen (v10): een balk verschuiven of haar begin of einde verzetten, per kolom van de weergave ---- */
const SLEEP = '# Plan\n\n| Taak | Begin | Einde | Status |\n| --- | --- | --- | --- |\n| Maanden | 2027-03 | 2027-05 | bezig |\n| Kwartalen | 2027-Q2 | 2027-Q3 | |\n| Gemengd | 2027-02 | 2027-Q3 | |\n| Mijlpaal | 2027-06 | | |\n| Kwartaalmijlpaal | 2027-Q3 | | |\n| Kapot | x | y | |\n| Later | 2028-11 | 2028-12 | |\n';
function sleep(weergave, nr, soort, kolommen) {
  const p = K.ontleed(SLEEP, 'x.md');
  return K.versleep(p, K.maakModel(p, { weergave: weergave, vandaag: BUITEN }), nr, soort, kolommen);
}
const kort = function (u) { return u ? u.begin + ' ' + u.einde : null; };

test('versleep: een balk verschuiven houdt de duur; een kwartaal blijft een kwartaal als het weer op een kwartaal valt', function () {
  // de tijdlijn loopt van januari 2027 tot en met december 2028: 24 maanden
  assert.deepEqual(sleep('maanden', 0, 'schuif', 2), { begin: '2027-05', einde: '2027-07', periode: 'mei – jul 2027', stijl: 'left:calc(16.6667% + 2px);width:calc(12.5% - 4px)' });
  assert.equal(kort(sleep('maanden', 0, 'schuif', -1)), '2027-02 2027-04');
  assert.equal(kort(sleep('kwartalen', 0, 'schuif', 1)), '2027-06 2027-08', 'in kwartalen is een kolom drie maanden');
  assert.equal(kort(sleep('kwartalen', 0, 'schuif', -1)), '2027-01 2027-03', 'een kwartaal terug zou december 2026 zijn: niet voor het begin van de tijdlijn, dus zo ver als kan');
  // een taak in kwartalen: per kwartaal verschoven blijft het een kwartaal, per maand worden het maanden
  assert.deepEqual(sleep('kwartalen', 1, 'schuif', 2), { begin: '2027-Q4', einde: '2028-Q1', periode: 'Q4 2027 – Q1 2028', stijl: 'left:calc(37.5% + 2px);width:calc(25% - 4px)' });
  assert.equal(kort(sleep('maanden', 1, 'schuif', 3)), '2027-Q3 2027-Q4');
  assert.equal(kort(sleep('maanden', 1, 'schuif', 1)), '2027-05 2027-10');
  assert.equal(kort(sleep('maanden', 2, 'schuif', 3)), '2027-05 2027-Q4', 'elke kant houdt haar eigen schrijfwijze');
  // de grenzen: binnen de jaren van de tijdlijn, en zo ver als het kan
  assert.equal(kort(sleep('maanden', 0, 'schuif', -99)), '2027-01 2027-03');
  assert.equal(kort(sleep('maanden', 0, 'schuif', 99)), '2028-10 2028-12');
  assert.equal(sleep('maanden', 6, 'schuif', 5), null, 'de laatste taak kan niet verder naar rechts');
  assert.equal(kort(sleep('maanden', 6, 'schuif', -1)), '2028-10 2028-11');
  // niets te doen: nul kolommen, een taak die niet bestaat of niet te plaatsen is, een onbekende soort
  [sleep('maanden', 0, 'schuif', 0), sleep('maanden', 99, 'schuif', 1), sleep('maanden', 5, 'schuif', 1), sleep('maanden', 0, 'anders', 1), sleep('maanden', 0, 'schuif', NaN), sleep('maanden', 0, 'schuif', Infinity)]
    .forEach(function (u, i) { assert.equal(u, null, 'geval ' + i); });
  assert.equal(kort(sleep('maanden', 0, 'schuif', 1.4)), '2027-04 2027-06', 'een gebroken aantal wordt afgerond');
});

test('versleep: het begin of het einde verzetten springt naar de grens van een kolom; de taak blijft minstens één kolom', function () {
  assert.deepEqual(sleep('maanden', 0, 'begin', -2), { begin: '2027-01', einde: '2027-05', periode: 'jan – mei 2027', stijl: 'left:calc(0% + 2px);width:calc(20.8333% - 4px)' });
  assert.equal(kort(sleep('maanden', 0, 'begin', 1)), '2027-04 2027-05');
  assert.equal(kort(sleep('maanden', 0, 'begin', 2)), '2027-05 2027-05');
  assert.equal(kort(sleep('maanden', 0, 'begin', 9)), '2027-05 2027-05', 'niet voorbij het einde');
  assert.equal(kort(sleep('maanden', 0, 'begin', -9)), '2027-01 2027-05', 'niet voor het begin van de tijdlijn');
  assert.equal(kort(sleep('maanden', 0, 'einde', 3)), '2027-03 2027-08');
  assert.equal(kort(sleep('maanden', 0, 'einde', -2)), '2027-03 2027-03');
  assert.equal(kort(sleep('maanden', 0, 'einde', -9)), '2027-03 2027-03', 'niet voor het begin');
  assert.equal(kort(sleep('maanden', 0, 'einde', 99)), '2027-03 2028-12');
  // in kwartalen: maart valt in Q1, mei in Q2
  assert.equal(kort(sleep('kwartalen', 0, 'begin', -1)), '2027-01 2027-05', 'een kwartaal eerder zou oktober 2026 zijn: het begin van de tijdlijn');
  assert.equal(kort(sleep('kwartalen', 0, 'begin', 1)), '2027-04 2027-05', 'naar het begin van het volgende kwartaal');
  assert.equal(kort(sleep('kwartalen', 0, 'begin', 2)), '2027-04 2027-05', 'verder kan niet: april is het begin van het kwartaal van het einde');
  assert.equal(kort(sleep('kwartalen', 2, 'einde', -9)), '2027-02 2027-Q1', 'het einde gaat terug tot het einde van het kwartaal van het begin (en blijft als kwartaal geschreven)');
  assert.equal(kort(sleep('kwartalen', 0, 'einde', 1)), '2027-03 2027-09', 'het einde springt naar het einde van een kwartaal');
  assert.equal(kort(sleep('kwartalen', 0, 'einde', -1)), '2027-03 2027-03', 'naar het einde van het kwartaal van het begin');
  // de schrijfwijze: de kant die niet verandert houdt haar tekst; een kwartaal dat op een kwartaalgrens komt, blijft een kwartaal
  assert.equal(kort(sleep('kwartalen', 1, 'einde', 1)), '2027-Q2 2027-Q4');
  assert.equal(kort(sleep('maanden', 1, 'einde', 1)), '2027-Q2 2027-10');
  assert.equal(kort(sleep('maanden', 1, 'einde', 3)), '2027-Q2 2027-Q4');
  assert.equal(kort(sleep('maanden', 1, 'begin', -3)), '2027-Q1 2027-Q3');
  assert.equal(kort(sleep('maanden', 2, 'einde', 3)), '2027-02 2027-Q4');
  assert.equal(kort(sleep('kwartalen', 2, 'begin', 1)), '2027-04 2027-Q3');
});

test('versleep: een mijlpaal verschuift als geheel en houdt haar lege einde', function () {
  assert.deepEqual(sleep('maanden', 3, 'schuif', 2), { begin: '2027-08', einde: '', periode: 'aug 2027', stijl: 'left:31.25%' });
  assert.equal(sleep('maanden', 3, 'begin', 1), null, 'een mijlpaal heeft geen begin of einde om te verzetten');
  assert.equal(sleep('maanden', 3, 'einde', 1), null);
  assert.deepEqual(sleep('kwartalen', 4, 'schuif', 1), { begin: '2027-Q4', einde: '', periode: 'Q4 2027', stijl: 'left:43.75%' });
  // een mijlpaal in een kwartaal, per maand verschoven: ze wordt de maand waar ze nu midden in staat
  assert.deepEqual(sleep('maanden', 4, 'schuif', 1), { begin: '2027-09', einde: '', periode: 'sep 2027', stijl: 'left:35.4167%' });
  assert.equal(kort(sleep('maanden', 4, 'schuif', 3)), '2027-Q4 ');
});

test('zetPeriode: alleen het begin en het einde van die taak veranderen; sleepSoort en de teksten', function () {
  const na = K.zetPeriode(SLEEP, 0, '2027-05', '2027-07');
  assert.equal(na, SLEEP.replace('| Maanden | 2027-03 | 2027-05 | bezig |', '| Maanden | 2027-05 | 2027-07 | bezig |'));
  assert.equal(K.zetPeriode(SLEEP, 3, '2027-08', null), SLEEP.replace('| Mijlpaal | 2027-06 | | |', '| Mijlpaal | 2027-08 | | |'), 'een mijlpaal houdt haar lege einde');
  assert.equal(K.zetPeriode(SLEEP, 1, '2027-Q2', '2027-Q3'), SLEEP, 'dezelfde periode: het bestand blijft gelijk');
  assert.throws(function () { K.zetPeriode(SLEEP, 99, '2027-01', '2027-02'); }, /taak 99 bestaat niet/);
  // CRLF en een BOM blijven; een eigen kolom ook
  const crlf = '﻿# Plan\r\n\r\n| Prio | Einde | Taak | Begin |\r\n|---|---|---|---|\r\n| 1 | 2027-06 | Een | 2027-04 |\r\n| 2 | 2027-Q4 | Twee | 2027-Q3 |\r\n';
  assert.equal(K.zetPeriode(crlf, 1, '2027-Q2', '2027-Q3'), crlf.replace('| 2 | 2027-Q4 | Twee | 2027-Q3 |', '| 2 | 2027-Q3 | Twee | 2027-Q2 |'));
  // waar je de balk vastpakt: de buitenste 8 px zijn het begin en het einde; bij een smalle balk elk een derde
  assert.deepEqual([0, 7.9, 8, 50, 92, 92.1, 100].map(function (x) { return K.sleepSoort(100, x); }), ['begin', 'begin', 'schuif', 'schuif', 'schuif', 'einde', 'einde']);
  assert.deepEqual([1, 5, 6, 7, 11].map(function (x) { return K.sleepSoort(12, x); }), ['begin', 'schuif', 'schuif', 'schuif', 'einde']);
  assert.equal(K.sleepTekst('schuif', 'mei – jul 2027'), 'Verschuiven naar mei – jul 2027. Laat los om het te bewaren; Escape annuleert.');
  assert.equal(K.sleepTekst('begin', 'jan – mei 2027'), 'Het begin verzetten: jan – mei 2027. Laat los om het te bewaren; Escape annuleert.');
  assert.equal(K.sleepTekst('einde', 'mrt – aug 2027'), 'Het einde verzetten: mrt – aug 2027. Laat los om het te bewaren; Escape annuleert.');
  assert.deepEqual(K.SLEEP_WAT, { schuif: 'Taak verschoven', begin: 'Begin verzet', einde: 'Einde verzet' });
});

/* ---- ongedaan maken (v9): per project een geschiedenis van werkversies ---- */
test('ongedaan maken: onthoud, een stap terug en weer vooruit; een nieuwe wijziging laat Opnieuw vervallen', function () {
  const leeg = K.nieuweGeschiedenis();
  assert.deepEqual(leeg, { terug: [], vooruit: [] });
  assert.equal(K.stap(leeg, -1, 'a'), null);
  assert.equal(K.stap(leeg, 1, 'a'), null);
  // de werkversie ging van a naar b (taak toegevoegd) en van b naar c (taak gewijzigd)
  const g1 = K.onthoud(leeg, 'a', 'Taak toegevoegd'), g2 = K.onthoud(g1, 'b', 'Taak gewijzigd');
  assert.deepEqual(leeg, { terug: [], vooruit: [] }, 'onthoud wijzigt de geschiedenis niet, ze geeft een nieuwe');
  assert.deepEqual(g2, { terug: [{ tekst: 'a', wat: 'Taak toegevoegd' }, { tekst: 'b', wat: 'Taak gewijzigd' }], vooruit: [] });
  const t1 = K.stap(g2, -1, 'c');
  assert.deepEqual(t1, { geschiedenis: { terug: [{ tekst: 'a', wat: 'Taak toegevoegd' }], vooruit: [{ tekst: 'c', wat: 'Taak gewijzigd' }] }, tekst: 'b', wat: 'Taak gewijzigd', melding: 'Ongedaan gemaakt: taak gewijzigd.' });
  const t2 = K.stap(t1.geschiedenis, -1, 'b');
  assert.deepEqual([t2.tekst, t2.melding, t2.geschiedenis.terug.length, t2.geschiedenis.vooruit.map(function (x) { return x.tekst; })], ['a', 'Ongedaan gemaakt: taak toegevoegd.', 0, ['c', 'b']]);
  assert.equal(K.stap(t2.geschiedenis, -1, 'a'), null, 'verder terug kan niet');
  // en weer vooruit: dezelfde werkversies in dezelfde volgorde
  const v1 = K.stap(t2.geschiedenis, 1, 'a');
  assert.deepEqual([v1.tekst, v1.wat, v1.melding], ['b', 'Taak toegevoegd', 'Opnieuw gedaan: taak toegevoegd.']);
  const v2 = K.stap(v1.geschiedenis, 1, 'b');
  assert.deepEqual([v2.tekst, v2.melding], ['c', 'Opnieuw gedaan: taak gewijzigd.']);
  assert.deepEqual(v2.geschiedenis, g2, 'terug en weer vooruit geeft dezelfde geschiedenis');
  assert.equal(K.stap(v2.geschiedenis, 1, 'c'), null);
  // een nieuwe wijziging na een stap terug: wat opnieuw gedaan kon worden, vervalt
  const nieuw = K.onthoud(t1.geschiedenis, 'b', 'Taak verwijderd');
  assert.deepEqual(nieuw, { terug: [{ tekst: 'a', wat: 'Taak toegevoegd' }, { tekst: 'b', wat: 'Taak verwijderd' }], vooruit: [] });
  // een echte reeks: elke bewerking terug geeft precies de tekst van daarvoor
  const reeks = [PROJECT];
  reeks.push(K.bewaarTaak(reeks[0], null, TAAK));
  reeks.push(K.verplaatsTaak(reeks[1], 3, -1).tekst);
  reeks.push(K.verwijderTaak(reeks[2], 0));
  let g = leeg;
  for (let i = 1; i < reeks.length; i++) g = K.onthoud(g, reeks[i - 1], 'Stap ' + i);
  let nu = reeks[3];
  for (let i = 2; i >= 0; i--) { const x = K.stap(g, -1, nu); g = x.geschiedenis; nu = x.tekst; assert.equal(nu, reeks[i], 'stap ' + i); }
  assert.equal(nu, PROJECT);
});

test('ongedaan maken: hooguit honderd stappen en vijf miljoen tekens; de oudste stappen vervallen', function () {
  let g = K.nieuweGeschiedenis();
  for (let i = 0; i < 250; i++) g = K.onthoud(g, 'tekst ' + i, 'Stap ' + i);
  assert.equal(g.terug.length, 100);
  assert.deepEqual([g.terug[0].wat, g.terug[99].wat], ['Stap 150', 'Stap 249']);
  // honderd keer terug, en dan is het op; onderweg blijft ook Opnieuw binnen de grens
  let nu = 'tekst 250', stappen = 0;
  for (let x = K.stap(g, -1, nu); x; x = K.stap(g, -1, nu)) { g = x.geschiedenis; nu = x.tekst; stappen++; }
  assert.deepEqual([stappen, nu, g.vooruit.length], [100, 'tekst 150', 100]);
  // een groot bestand: twee miljoen tekens per stap, dus alleen de laatste twee stappen passen
  const groot = 'x'.repeat(2000000);
  let h = K.nieuweGeschiedenis();
  for (let i = 0; i < 5; i++) h = binnen(500, 'onthoud', function () { return K.onthoud(h, groot + i, 'Stap ' + i); });
  assert.deepEqual(h.terug.map(function (x) { return x.wat; }), ['Stap 3', 'Stap 4']);
  // één tekst boven de grens: er is niets te onthouden, en dat is geen fout
  const reus = K.onthoud(K.nieuweGeschiedenis(), 'x'.repeat(5000001), 'Te groot');
  assert.deepEqual(reus, { terug: [], vooruit: [] });
  assert.deepEqual(K.stapStand(reus), { terug: false, vooruit: false, terugTitel: 'Ongedaan maken (Ctrl+Z)', vooruitTitel: 'Opnieuw (Ctrl+Y)' });
});

test('ongedaan maken: wat de knoppen zeggen (stapStand) en de sneltoetsen (stapToets)', function () {
  const g = K.onthoud(K.onthoud(K.nieuweGeschiedenis(), 'a', 'Taak toegevoegd'), 'b', 'Fase hernoemd');
  assert.deepEqual(K.stapStand(g), { terug: true, vooruit: false, terugTitel: 'Ongedaan maken: fase hernoemd (Ctrl+Z)', vooruitTitel: 'Opnieuw (Ctrl+Y)' });
  assert.deepEqual(K.stapStand(K.stap(g, -1, 'c').geschiedenis), { terug: true, vooruit: true, terugTitel: 'Ongedaan maken: taak toegevoegd (Ctrl+Z)', vooruitTitel: 'Opnieuw: fase hernoemd (Ctrl+Y)' });
  const toets = function (key, extra) { return K.stapToets(Object.assign({ key: key, ctrl: false, meta: false, shift: false, alt: false }, extra)); };
  assert.equal(toets('z', { ctrl: true }), -1);
  assert.equal(toets('Z', { ctrl: true }), -1, 'met Caps Lock');
  assert.equal(toets('z', { meta: true }), -1, 'Cmd op een Mac');
  assert.equal(toets('y', { ctrl: true }), 1);
  assert.equal(toets('z', { ctrl: true, shift: true }), 1);
  assert.equal(toets('Z', { meta: true, shift: true }), 1);
  [toets('z', {}), toets('y', {}), toets('z', { shift: true }), toets('z', { ctrl: true, alt: true }), toets('y', { ctrl: true, shift: true }), toets('a', { ctrl: true }), toets('', { ctrl: true }), toets(undefined, { ctrl: true }), K.stapToets(null)]
    .forEach(function (x, i) { assert.equal(x, 0, 'geen sneltoets: geval ' + i); });
});

test('opslagStand: in een map Opslaan als er iets is gewijzigd, zonder map altijd Downloaden', function () {
  assert.deepEqual(K.opslagStand(false, false), { knop: 'Opslaan', kan: false, weg: false, info: '', nog: 'Nog niet opgeslagen.', pas: 'Het bestand verandert pas als je opslaat.' });
  assert.deepEqual(K.opslagStand(false, true), { knop: 'Opslaan', kan: true, weg: true, info: ' · niet opgeslagen', nog: 'Nog niet opgeslagen.', pas: 'Het bestand verandert pas als je opslaat.' });
  // zonder map ziet de pagina niet of een download is aangekomen: downloaden kan daarom altijd, ook opnieuw
  assert.deepEqual(K.opslagStand(true, false), { knop: 'Downloaden', kan: true, weg: false, info: '', nog: 'Nog niet gedownload.', pas: 'Je bestand verandert niet; download daarna de nieuwe versie.' });
  assert.deepEqual(K.opslagStand(true, true), { knop: 'Downloaden', kan: true, weg: true, info: ' · nog niet gedownload', nog: 'Nog niet gedownload.', pas: 'Je bestand verandert niet; download daarna de nieuwe versie.' });
});

test('stijlen: Standaard, Compact en Presentatie; een stijl die niet bestaat wordt de standaard', function () {
  assert.equal(K.tekenStijlKeuze(), '<option value="standaard">Standaard</option><option value="compact">Compact</option><option value="presentatie">Presentatie</option>');
  assert.equal(K.kiesStijl('compact'), 'compact');
  assert.equal(K.kiesStijl('presentatie'), 'presentatie');
  assert.equal(K.kiesStijl('standaard'), 'standaard');
  [null, undefined, '', 'Compact', 'compact ', 'Presentatie', 'groot', 0, {}].forEach(function (x) { assert.equal(K.kiesStijl(x), 'standaard', String(x)); });
});

test('tekenTijdlijn: een leeg project, een taak zonder naam en een taak die niet te plaatsen is', function () {
  const leeg = K.maakModel(K.ontleed('# Leeg\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  assert.match(K.tekenTijdlijn(leeg), /<div class="tl-leeg">Nog geen taken\. Klik op Taak toevoegen/);
  const m = K.maakModel(K.ontleed('| Taak | Begin | Einde |\n|---|---|---|\n| | 2027-01 | 2027-02 |\n| Fout | x | y |\n', 'x.md'), { weergave: null, vandaag: BUITEN });
  const h = K.tekenTijdlijn(m);
  assert.match(h, />\(zonder naam\)<\/button>/);
  assert.match(h, /<span class="tl-fout">Niet te plaatsen: het begin ‘x’ is geen maand of kwartaal\.<\/span>/);
  assert.equal((h.match(/class="tl-balk/g) || []).length, 1);
  assert.ok(!/met-vandaag|--tl-vandaag/.test(h), 'vandaag valt buiten de tijdlijn');
});

test('alle tekst van de gebruiker wordt ontsnapt voordat ze in HTML komt', function () {
  const vuil = '<img src=x onerror="alert(1)">&"';
  const tekst = K.zetTaak(K.nieuwProject(vuil), null, { naam: vuil, begin: '2027-01', einde: '2027-02', status: 'bezig', eigenaar: vuil, toelichting: vuil });
  const p = K.ontleed(tekst, 'x.md');
  assert.equal(p.titel, vuil);
  assert.equal(p.taken[0].naam, vuil);
  const fout = K.zetTaak(tekst, null, { naam: 'f', begin: '<b>', einde: '2027-02', status: 'bezig', eigenaar: '', toelichting: '' });
  [K.tekenTijdlijn(K.maakModel(K.ontleed(fout, 'x.md'), { weergave: null, vandaag: BUITEN })),
    K.tekenProjecten([{ naam: vuil + '.md', titel: vuil, gewijzigd: true, leesfout: false }, { naam: vuil + '2.md', titel: vuil, gewijzigd: false, leesfout: true }], vuil + '.md'),
    K.tekenVraagKnoppen([{ sleutel: vuil, tekst: vuil, soort: vuil }])
  ].forEach(function (h, i) {
    assert.ok(!/<img|<b>/.test(h), 'geen ruwe tag in uitvoer ' + i);
    assert.ok(h.indexOf('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&quot;') >= 0, 'ontsnapte tekst in uitvoer ' + i);
  });
});

test('tekenProjecten, tekenPeriodeKeuze, tekenStatusKeuze en tekenVraagKnoppen', function () {
  assert.equal(K.tekenProjecten([], null), '<p class="zacht">Nog geen projecten.</p>');
  const h = K.tekenProjecten([{ naam: 'a.md', titel: 'Aap', gewijzigd: true, leesfout: false }, { naam: 'b.md', titel: 'Beer', gewijzigd: false, leesfout: false }, { naam: 'c.md', titel: 'c.md', gewijzigd: false, leesfout: true }], 'b.md');
  assert.match(h, /<button type="button" class="projectknop" data-act="project-open" data-naam="a\.md"><span class="projectnaam">Aap<\/span><span class="stip" title="Niet opgeslagen">●<\/span><\/button>/);
  assert.match(h, /<button type="button" class="projectknop actief" data-act="project-open" data-naam="b\.md" aria-current="true"><span class="projectnaam">Beer<\/span><\/button>/);
  assert.match(h, /<span class="projectknop onleesbaar" title="[^"]+">c\.md \(niet te lezen\)<\/span>/);
  const keuze = K.tekenPeriodeKeuze();
  assert.equal((keuze.match(/<option /g) || []).length, 16);
  assert.match(keuze, /<option value="03">maart<\/option>/);
  assert.match(keuze, /<option value="Q2">Q2 \(apr–jun\)<\/option>/);
  assert.equal(K.tekenStatusKeuze(), '<option value="gepland">Gepland</option><option value="bezig">Bezig</option><option value="vertraagd">Vertraagd</option><option value="klaar">Klaar</option><option value="vervallen">Vervallen</option>');
  assert.deepEqual(K.STATUSSEN, ['gepland', 'bezig', 'vertraagd', 'klaar', 'vervallen']);
  assert.equal(K.tekenVraagKnoppen([{ sleutel: 'annuleer', tekst: 'Annuleren', soort: '' }, { sleutel: 'weg', tekst: 'Weggooien', soort: 'gevaar' }]),
    '<button type="button" class="knop" data-act="vraag-antwoord" data-antwoord="annuleer" id="vraag-annuleer">Annuleren</button><button type="button" class="knop gevaar" data-act="vraag-antwoord" data-antwoord="weg" id="vraag-weg">Weggooien</button>');
  assert.equal(K.CONCEPT, '.concept');
});

/* ---- zoeken, filteren en sorteren (v11): alleen wat je ziet; het bestand verandert er niet door ---- */
// vandaag is 29 november 2026: 'Testen 10' (tot en met september 2026, gepland) is te laat
const ZOEK = '# Plan\n\n| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n' +
  '| Ontwerp website | 2027-03 | 2027-05 | klaar | Anna | Eerste schetsen |\n' +
  '| Bouw | 2027-01 | 2027-06 | bezig | bram | |\n' +
  '| Testen 10 | 2026-08 | 2026-09 | gepland | Anna | Met de website van Bram |\n' +
  '| Testen 2 | 2027-02 | 2027-02 | vertraagd | | |\n' +
  '| Livegang | 2027-07 | | gepland | Étienne <b> | |\n' +
  '| Stuk | | | vervallen | Anna | |\n';
function gefilterd(tekst, filter, opties) { return K.maakModel(K.ontleed(tekst, 'plan.md'), Object.assign({ weergave: 'maanden', vandaag: BUITEN, filter: filter }, opties || {})); }
function toon(filter) { return gefilterd(ZOEK, filter).toon; }
function rijenIn(html) { return (html.match(/<div class="tl-rij[^"]*" data-nr="\d+"/g) || []).map(function (x) { return +/data-nr="(\d+)"/.exec(x)[1]; }); }

test('zonder filter: alle taken in de volgorde van het bestand, en het model zegt dat er niets gefilterd is', function () {
  [undefined, null, {}, { zoek: '', status: '', eigenaar: '', sorteer: '' }, { zoek: '   ' }].forEach(function (f) {
    const m = gefilterd(ZOEK, f);
    assert.deepEqual(m.toon, [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(m.filter, { zoek: '', status: '', eigenaar: '', sorteer: '', actief: false, vast: false });
    assert.ok(!/getoond|gesorteerd/.test(m.samenvatting), m.samenvatting);
    assert.deepEqual(rijenIn(K.tekenTijdlijn(m)), [0, 1, 2, 3, 4, 5]);
    assert.ok(K.tekenTijdlijn(m).indexOf('tl-schuif') > 0, 'de pijlen voor de volgorde staan er');
  });
  // het filter verandert niets aan de schaal, de balken of de tellingen: alleen aan wat er staat
  const alles = gefilterd(ZOEK, null), deel = gefilterd(ZOEK, { zoek: 'bouw' });
  ['weergave', 'start', 'eind', 'jaren', 'kolommen', 'vandaag', 'teLaat', 'waarschuwingen'].forEach(function (k) { assert.deepEqual(deel[k], alles[k], k); });
  assert.deepEqual(deel.rijen.map(function (r) { return [r.nr, r.links, r.breedte, r.laat]; }), alles.rijen.map(function (r) { return [r.nr, r.links, r.breedte, r.laat]; }));
});

test('zoeken: elk woord moet voorkomen, in de naam, de eigenaar, de toelichting, de status of de periode; hoofdletters tellen niet', function () {
  assert.deepEqual(toon({ zoek: 'website' }), [0, 2], 'in de naam en in de toelichting');
  assert.deepEqual(toon({ zoek: 'BRAM' }), [1, 2], 'de eigenaar en de toelichting, zonder op hoofdletters te letten');
  assert.deepEqual(toon({ zoek: '  website   bram ' }), [2], 'elk woord moet voorkomen');
  assert.deepEqual(toon({ zoek: 'bram website' }), [2], 'de volgorde van de woorden telt niet');
  assert.deepEqual(toon({ zoek: 'vertraagd' }), [3], 'de naam van de status');
  assert.deepEqual(toon({ zoek: '2026' }), [2], 'de periode zoals ze op het scherm staat');
  assert.deepEqual(toon({ zoek: 'jul' }), [4]);
  assert.deepEqual(toon({ zoek: 'test' }), [2, 3], 'een deel van een woord');
  assert.deepEqual(toon({ zoek: 'étienne' }), [4]);
  // geen patroon: tekens van een reguliere expressie zijn gewone tekens
  ['.*', '(', '[a-z]', '\\', 'te.ten', '$'].forEach(function (z) { assert.deepEqual(toon({ zoek: z }), [], z); });
  assert.deepEqual(toon({ zoek: '<b>' }), [4]);
  // niets gevonden: dat staat er, met een knop om het filter te wissen; de tijdlijn zelf (de kop) blijft staan
  const m = gefilterd(ZOEK, { zoek: 'bestaat niet' }), h = K.tekenTijdlijn(m);
  assert.deepEqual(m.toon, []);
  assert.deepEqual(rijenIn(h), []);
  assert.match(h, /<div class="tl-leeg">Geen enkele taak past bij wat je zoekt\. <button type="button" class="knop" data-act="filter-wis">Filter wissen<\/button><\/div>/);
  assert.ok(h.indexOf('class="tl-kolom') > 0);
  assert.match(m.samenvatting, / · 0 van 6 getoond$/);
  assert.match(gefilterd(ZOEK, { zoek: 'website' }).samenvatting, /^5 taken · 1 mijlpaal · 2026 – 2027 · 1 te laat · 2 van 6 getoond$/);
  // een project zonder taken houdt zijn eigen tekst
  assert.match(K.tekenTijdlijn(gefilterd('# Leeg\n', { zoek: 'x' })), /Nog geen taken/);
});

test('filteren op status (ook: nog niet af, te laat) en op eigenaar; samen met zoeken', function () {
  assert.deepEqual(toon({ status: 'gepland' }), [2, 4]);
  assert.deepEqual(toon({ status: 'vervallen' }), [5]);
  assert.deepEqual(toon({ status: 'open' }), [1, 2, 3, 4], 'gepland, bezig en vertraagd');
  assert.deepEqual(toon({ status: 'laat' }), [2]);
  assert.deepEqual(toon({ eigenaar: '=Anna' }), [0, 2, 5]);
  assert.deepEqual(toon({ eigenaar: '=bram' }), [1], 'de eigenaar precies zoals hij in het bestand staat');
  assert.deepEqual(toon({ eigenaar: '-' }), [3], 'zonder eigenaar');
  assert.deepEqual(toon({ status: 'open', eigenaar: '=Anna' }), [2]);
  assert.deepEqual(toon({ status: 'open', eigenaar: '=Anna', zoek: 'bouw' }), []);
  assert.deepEqual(toon({ status: 'klaar', zoek: 'schets' }), [0]);
  const m = gefilterd(ZOEK, { status: 'open', eigenaar: '=Anna' });
  assert.deepEqual(m.filter, { zoek: '', status: 'open', eigenaar: '=Anna', sorteer: '', actief: true, vast: true });
  assert.deepEqual(rijenIn(K.tekenTijdlijn(m)), [2]);
});

test('kiesFilter: alleen keuzes die bestaan; een eigenaar die niet (meer) voorkomt vervalt', function () {
  const p = K.ontleed(ZOEK, 'plan.md');
  assert.deepEqual(K.kiesFilter(p, null), { zoek: '', status: '', eigenaar: '', sorteer: '' });
  assert.deepEqual(K.kiesFilter(p, { zoek: '  een \t twee\n', status: 'bezig', eigenaar: '=Anna', sorteer: 'naam' }), { zoek: 'een twee', status: 'bezig', eigenaar: '=Anna', sorteer: 'naam' });
  assert.deepEqual(K.kiesFilter(p, { zoek: 5, status: 'Bezig', eigenaar: '=Niemand', sorteer: 'kleur' }), { zoek: '5', status: '', eigenaar: '', sorteer: '' });
  assert.deepEqual(K.kiesFilter(p, { status: 'laat', eigenaar: '-' }), { zoek: '', status: 'laat', eigenaar: '-', sorteer: '' });
  assert.deepEqual(K.kiesFilter(p, { eigenaar: 'Anna' }).eigenaar, '', 'een naam zonder het teken = ervoor is geen keuze');
  assert.deepEqual(K.kiesFilter(p, { status: 'constructor', sorteer: '__proto__', eigenaar: {} }), { zoek: '', status: '', eigenaar: '', sorteer: '' });
  assert.equal(K.kiesFilter(p, { zoek: 'x'.repeat(5000) }).zoek.length, 100, 'een zoektekst is hooguit 100 tekens');
  // heeft elke taak een eigenaar, of geen enkele, dan bestaat de keuze Zonder eigenaar niet
  assert.equal(K.kiesFilter(K.ontleed(PROJECT, 'p.md'), { eigenaar: '-' }).eigenaar, K.ontleed(PROJECT, 'p.md').taken.some(function (t) { return t.eigenaar === ''; }) ? '-' : '');
  assert.equal(K.kiesFilter(K.ontleed(VOLGT, 'v.md'), { eigenaar: '-' }).eigenaar, '', 'geen enkele taak heeft een eigenaar: er valt niets te kiezen');
  // de keuzelijsten
  assert.equal(K.tekenEigenaarKeuze(p, '=Anna'), '<option value="">Iedereen</option><option value="=Anna" selected>Anna</option><option value="=bram">bram</option><option value="=Étienne &lt;b&gt;">Étienne &lt;b&gt;</option><option value="-">Zonder eigenaar</option>');
  assert.equal(K.tekenEigenaarKeuze(K.ontleed(VOLGT, 'v.md'), ''), '<option value="" selected>Iedereen</option>');
  assert.equal(K.tekenFilterStatus(), '<option value="">Alle statussen</option><option value="open">Nog niet af</option><option value="laat">Te laat</option><option value="gepland">Gepland</option><option value="bezig">Bezig</option><option value="vertraagd">Vertraagd</option><option value="klaar">Klaar</option><option value="vervallen">Vervallen</option>');
  assert.equal(K.tekenSorteerKeuze(), '<option value="">Volgorde van het bestand</option><option value="begin">Op begin</option><option value="einde">Op einde</option><option value="naam">Op naam</option><option value="status">Op status</option>');
});

test('sorteren op begin, einde, naam of status; een taak die niet te plaatsen is komt achteraan; de pijlen voor de volgorde zijn er dan niet', function () {
  assert.deepEqual(toon({ sorteer: 'begin' }), [2, 1, 3, 0, 4, 5]);
  assert.deepEqual(toon({ sorteer: 'einde' }), [2, 3, 0, 1, 4, 5]);
  assert.deepEqual(toon({ sorteer: 'naam' }), [1, 4, 0, 5, 3, 2], 'op naam, met Testen 2 voor Testen 10');
  assert.deepEqual(toon({ sorteer: 'status' }), [2, 4, 1, 3, 0, 5], 'in de volgorde van de statussen; daarbinnen die van het bestand');
  assert.deepEqual(toon({ sorteer: 'naam', eigenaar: '=Anna' }), [0, 5, 2]);
  const m = gefilterd(ZOEK, { sorteer: 'begin' }), h = K.tekenTijdlijn(m);
  assert.deepEqual(m.filter, { zoek: '', status: '', eigenaar: '', sorteer: 'begin', actief: false, vast: true });
  assert.deepEqual(rijenIn(h), [2, 1, 3, 0, 4, 5], 'de rijen staan in die volgorde');
  assert.match(m.samenvatting, / · gesorteerd op begin$/);
  assert.ok(!/getoond/.test(m.samenvatting));
  assert.ok(h.indexOf('tl-schuif') < 0 && m.rijen.every(function (r) { return !r.op && !r.neer; }), 'geen pijlen: de plaats op het scherm is niet de plaats in het bestand');
  assert.ok(K.tekenTijdlijn(gefilterd(ZOEK, { zoek: 'e' })).indexOf('tl-schuif') < 0, 'ook niet met alleen een zoekwoord');
  // gelijke stand: de volgorde van het bestand
  const gelijk = '# Gelijk\n\n| Taak | Begin | Einde |\n| --- | --- | --- |\n| b | 2027-01 | 2027-02 |\n| a | 2027-01 | 2027-02 |\n| B | 2027-01 | 2027-01 |\n';
  assert.deepEqual(gefilterd(gelijk, { sorteer: 'begin' }).toon, [2, 0, 1], 'bij hetzelfde begin eerst wat het eerst eindigt');
  assert.deepEqual(gefilterd(gelijk, { sorteer: 'naam' }).toon, [1, 0, 2], 'b en B zijn dezelfde naam: de volgorde van het bestand');
  assert.deepEqual(gefilterd(gelijk, { sorteer: 'status' }).toon, [0, 1, 2]);
});

test('filteren en sorteren met fasen: de fasen blijven op hun plaats, een fase zonder treffer staat er niet, en lijnen lopen alleen tussen taken die er staan', function () {
  // Voorbereiding: Zoeken (0), Contract (3, mijlpaal); Uitvoering: Bouwen (1), Kapot (4, niet te plaatsen); Zonder fase: Los (2)
  const alles = gefilterd(FASEN, null);
  assert.deepEqual(alles.fasen.map(function (f) { return [f.naam, f.toon, f.weg, f.aantal, f.op, f.neer]; }), [['Voorbereiding', [0, 3], false, '2 taken', false, true], ['Uitvoering', [1, 4], false, '2 taken', true, true], ['', [2], false, '1 taak', true, false]]);
  assert.deepEqual(alles.toon, [0, 3, 1, 4, 2]);
  const anna = gefilterd(FASEN, { eigenaar: '=Anna' }), h = K.tekenTijdlijn(anna);
  assert.deepEqual(anna.fasen.map(function (f) { return [f.naam, f.toon, f.weg, f.aantal, f.op, f.neer]; }), [['Voorbereiding', [0, 3], false, '2 van 2 taken', false, false], ['Uitvoering', [], true, '0 van 2 taken', false, false], ['', [], true, '0 van 1 taak', false, false]]);
  assert.deepEqual(anna.toon, [0, 3]);
  assert.deepEqual(rijenIn(h), [0, 3]);
  assert.deepEqual((h.match(/data-act="fase-klap" data-fase="[^"]*"/g) || []), ['data-act="fase-klap" data-fase="Voorbereiding"'], 'alleen de fase met een treffer');
  assert.ok(h.indexOf('2 van 2 taken') > 0 && h.indexOf('tl-schuif') < 0);
  // sorteren: per fase, de fasen zelf blijven staan; ook hun pijlen zijn er niet
  const opBegin = gefilterd(FASEN + '| Eerder | 2026-11 | 2026-12 | gepland | | | Voorbereiding |\n| Vroeg | 2027-01 | 2027-01 | gepland | | | Uitvoering |\n', { sorteer: 'begin' });
  assert.deepEqual(opBegin.fasen.map(function (f) { return [f.naam, f.toon, f.weg, f.aantal]; }), [['Voorbereiding', [5, 0, 3], false, '3 taken'], ['Uitvoering', [6, 1, 4], false, '3 taken'], ['', [2], false, '1 taak']]);
  assert.deepEqual(rijenIn(K.tekenTijdlijn(opBegin)), [5, 0, 3, 6, 1, 4, 2]);
  assert.ok(opBegin.fasen.every(function (f) { return !f.op && !f.neer; }));
  // een ingeklapte fase blijft ingeklapt; haar kop zegt hoeveel taken passen
  const dicht = gefilterd(FASEN, { zoek: 'o' }, { dicht: ['Voorbereiding'] }), hd = K.tekenTijdlijn(dicht);
  assert.deepEqual(dicht.toon, [0, 3, 1, 4, 2]);
  assert.deepEqual(rijenIn(hd), [1, 4, 2]);
  assert.ok(hd.indexOf('2 van 2 taken') > 0);
  // voorgangers: de lijn loopt alleen als beide taken er staan; de waarschuwing blijft
  const beide = gefilterd(VOLGT, { zoek: 'jul' });   // Testen (jun – jul) en Live (jul); hun voorganger Bouw en hun opvolger Vooraf niet
  assert.deepEqual(beide.toon, [2, 3]);
  assert.deepEqual(beide.rijen.map(function (r) { return r.plaats; }), [-1, -1, 0, 1, -1, -1]);
  assert.deepEqual(beide.rijen.map(function (r) { return soorten(r).slice(0, 2).join(' '); }), ['', '', 'stomp onder', gefilterd(VOLGT, null).rijen[3].lijnen.slice(0, 2).map(function (l) { return l.soort; }).join(' '), '', ''], 'alleen Testen → Live; de lijnen van Bouw en naar Vooraf zijn er niet');
  assert.equal(soorten(beide.rijen[3])[0], 'boven');
  assert.deepEqual(toon({ zoek: 'ontwerp' }), [0], 'de voorganger van een taak telt niet mee bij het zoeken');
  assert.deepEqual(beide.rijen.map(function (r) { return r.waarschuwing !== ''; }), gefilterd(VOLGT, null).rijen.map(function (r) { return r.waarschuwing !== ''; }));
  // gesorteerd: de lijnen volgen de plaats op het scherm
  const om = gefilterd(VOLGT, { sorteer: 'einde' });
  assert.deepEqual(om.toon, [5, 0, 1, 2, 3, 4]);
  assert.deepEqual(om.rijen.map(function (r) { return r.plaats; }), [1, 2, 3, 4, 5, 0]);
  // Live → Vooraf loopt nu omhoog, over vier rijen (met een uitroepteken: Vooraf valt voor de mijlpaal)
  assert.deepEqual(om.rijen.map(function (r) { return soorten(r).join(' '); }), ['stomp onder door!', 'boven recht stomp! onder! door!', 'in-boven! stomp onder door!', 'boven terug stomp! boven!', '', 'onder! terug!']);
});

/* ---- de jaren kiezen (v12): vanzelf de jaren van de taken, of de jaren die de gebruiker kiest ---- */
const JAREN = '# Plan\n\n| Taak | Begin | Einde | Status | Na |\n| --- | --- | --- | --- | --- |\n' +
  '| Vroeg | 2025-03 | 2025-06 | klaar | |\n| Lang | 2025-11 | 2027-02 | bezig | Vroeg |\n| Midden | 2026-04 | 2026-09 | gepland | Lang |\n| Mijlpaal | 2027-Q3 | | gepland | Midden |\n| Laat | 2028-01 | 2028-12 | gepland | Mijlpaal |\n';
function metJaren(periode, weergave) { return K.maakModel(K.ontleed(JAREN, 'plan.md'), { weergave: weergave || 'maanden', vandaag: BUITEN, periode: periode }); }

test('kiesJaren: zonder keuze de jaren van de taken; een keuze geldt als ze kan, en de andere kant schuift zo nodig mee', function () {
  const p = K.ontleed(JAREN, 'plan.md'), kies = function (k) { const j = K.kiesJaren(p, BUITEN, k); return [j.van, j.tot, j.eerste, j.laatste]; };
  assert.deepEqual(K.kiesJaren(p, BUITEN, null), { van: null, tot: null, eerste: 2025, laatste: 2028, autoVan: 2025, autoTot: 2028, min: 2020, max: 2033 });
  assert.deepEqual(kies({ van: '', tot: '' }), [null, null, 2025, 2028]);
  assert.deepEqual(kies({ van: '2026', tot: '2026' }), [2026, 2026, 2026, 2026]);
  assert.deepEqual(kies({ van: 2027 }), [2027, null, 2027, 2028]);
  assert.deepEqual(kies({ tot: '2026' }), [null, 2026, 2025, 2026]);
  assert.deepEqual(kies({ van: 2021, tot: 2033 }), [2021, 2033, 2021, 2033], 'ruimer dan de taken, tot vijf jaar ervoor en erna');
  assert.deepEqual(kies({ van: 2027, tot: 2026 }), [2027, 2027, 2027, 2027], 'het laatste jaar ligt nooit voor het eerste');
  assert.deepEqual(kies({ van: 2031 }), [2031, null, 2031, 2031], 'voorbij het laatste jaar van de taken: het einde schuift mee');
  assert.deepEqual(kies({ tot: 2021 }), [null, 2021, 2021, 2021]);
  // wat geen jaar is of niet te kiezen valt, telt als automatisch
  ['26', 'abcd', '2026x', 2019, 2034, 2026.5, {}, [], true, '0x7EA', ' 2026', -2026, Infinity, NaN].forEach(function (x) {
    assert.deepEqual(kies({ van: x, tot: x }), [null, null, 2025, 2028], String(x));
  });
  // zonder taken: het jaar van vandaag; de grenzen van de kalender van de pagina (1900 tot en met 2200)
  assert.deepEqual(K.kiesJaren(K.ontleed('# Leeg\n', 'leeg.md'), BUITEN, { van: 2030 }), { van: 2030, tot: null, eerste: 2030, laatste: 2030, autoVan: 2026, autoTot: 2026, min: 2021, max: 2031 });
  const oud = K.kiesJaren(K.ontleed('# Oud\n\n| Taak | Begin | Einde |\n| --- | --- | --- |\n| Eeuw | 1900-01 | 2200-12 |\n', 'oud.md'), BUITEN, { van: 1899, tot: 2201 });
  assert.deepEqual([oud.min, oud.max, oud.van, oud.tot, oud.eerste, oud.laatste], [1900, 2200, null, null, 1900, 2200]);
  // de keuzelijsten
  const auto = K.kiesJaren(p, BUITEN, null), gekozen = K.kiesJaren(p, BUITEN, { van: 2031 });
  assert.match(K.tekenJaarKeuze(auto, 'van'), /^<option value="" selected>Automatisch \(2025\)<\/option><option value="2020">2020<\/option>.*<option value="2033">2033<\/option>$/);
  assert.equal((K.tekenJaarKeuze(auto, 'tot').match(/<option/g) || []).length, 15);
  assert.match(K.tekenJaarKeuze(auto, 'tot'), /^<option value="" selected>Automatisch \(2028\)<\/option>/);
  assert.ok(!/ selected>20/.test(K.tekenJaarKeuze(auto, 'van')));
  assert.match(K.tekenJaarKeuze(gekozen, 'van'), /^<option value="">Automatisch \(2025\)<\/option>.*<option value="2031" selected>2031<\/option>/, 'naast een gekozen jaar staat wat automatisch zou zijn');
  assert.match(K.tekenJaarKeuze(gekozen, 'tot'), /^<option value="" selected>Automatisch \(2031\)<\/option>/, 'de kant die meeschuift zegt welk jaar het is geworden');
});

test('gekozen jaren: een taak die er deels buiten valt is afgeknipt, een taak die er helemaal buiten valt heeft geen balk', function () {
  const alles = metJaren(null);
  assert.deepEqual([alles.start, alles.eind, alles.jaren, alles.rijen.map(function (r) { return r.knip; })], [2025 * 12, 2028 * 12 + 11, [2025, 2026, 2027, 2028], ['', '', '', '', '']]);
  assert.ok(!/buiten/.test(alles.samenvatting) && !/knip-|tl-buiten/.test(K.tekenTijdlijn(alles)));
  // alleen 2026
  const m = metJaren({ van: '2026', tot: '2026' }), h = K.tekenTijdlijn(m);
  assert.deepEqual([m.start, m.eind, m.jaren, m.kolommen.length], [2026 * 12, 2026 * 12 + 11, [2026], 12]);
  assert.deepEqual(m.periode, { van: 2026, tot: 2026, eerste: 2026, laatste: 2026, autoVan: 2025, autoTot: 2028, min: 2020, max: 2033 });
  assert.deepEqual(m.rijen.map(function (r) { return [r.naam, r.knip, r.links, r.breedte]; }), [['Vroeg', 'eerder', 0, 0], ['Lang', 'beide', 0, 100], ['Midden', '', 25, 50], ['Mijlpaal', 'later', 0, 0], ['Laat', 'later', 0, 0]]);
  assert.equal(m.samenvatting, '4 taken · 1 mijlpaal · 2026 · 1 te laat · 1 waarschuwing · 3 buiten de gekozen jaren');
  assert.ok(m.vandaag > 80 && m.vandaag < 100, 'vandaag (29 november 2026) staat in het jaar: ' + m.vandaag);
  assert.match(h, /<span class="tl-buiten tl-eerder" title="Vroeg\nmrt – jun 2025\nKlaar">‹ mrt – jun 2025<\/span>/);
  assert.match(h, /<span class="tl-buiten tl-later" title="Laat\njan – dec 2028\nGepland\nNa: Mijlpaal">jan – dec 2028 ›<\/span>/);
  assert.match(h, /<span class="tl-buiten tl-later" title="Mijlpaal\nMijlpaal: Q3 2027\nGepland\nNa: Midden">Q3 2027 ›<\/span>/);
  assert.match(h, /<div class="tl-balk status-bezig knip-begin knip-einde" data-act="taak-bewerk" data-nr="1" style="left:calc\(0% \+ 2px\);width:calc\(100% - 4px\)"/);
  assert.match(h, /<div class="tl-balk status-gepland laat" data-act="taak-bewerk" data-nr="2" style="left:calc\(25% \+ 2px\);width:calc\(50% - 4px\)"/);
  assert.equal((h.match(/class="tl-ruit/g) || []).length, 0, 'de mijlpaal buiten de jaren heeft geen ruit');
  assert.equal((h.match(/class="tl-rij/g) || []).length, 5, 'elke taak houdt haar rij');
  assert.deepEqual(m.rijen.map(function (r) { return r.lijnen.length; }), [0, 0, 0, 0, 0], 'geen lijn van of naar een taak buiten beeld, en niet vanaf een afgeknipt einde');
  assert.equal(m.rijen[2].waarschuwing !== '', true, 'de waarschuwing zelf blijft');
  // 2026 en 2027: Lang is alleen aan het begin afgeknipt; de lijnen naar Midden en naar de mijlpaal lopen weer
  const twee = metJaren({ van: 2026, tot: 2027 });
  assert.deepEqual(twee.rijen.map(function (r) { return [r.knip, r.links, r.breedte, soorten(r).length > 0]; }), [['eerder', 0, 0, false], ['begin', 0, 58.3333, true], ['', 12.5, 25, true], ['', 75, 12.5, true], ['later', 0, 0, false]]);
  assert.equal(twee.rijen[3].midden, 81.25, 'de mijlpaal staat midden in Q3 2027');
  assert.match(K.tekenTijdlijn(twee), /class="tl-balk status-bezig knip-begin" data-act="taak-bewerk" data-nr="1"/);
  // alleen het einde afgeknipt; vandaag buiten de jaren
  const begin = metJaren({ tot: 2025 });
  assert.deepEqual(begin.rijen.map(function (r) { return r.knip; }), ['', 'einde', 'later', 'later', 'later']);
  assert.match(K.tekenTijdlijn(begin), /class="tl-balk status-bezig knip-einde" data-act="taak-bewerk" data-nr="1" style="left:calc\(83\.3333% \+ 2px\);width:calc\(16\.6667% - 4px\)"/);
  assert.equal(begin.vandaag, null);
  // ruimer dan de taken: alles past, en de weergave kiest zichzelf (meer dan 24 maanden: kwartalen)
  const ruim = K.maakModel(K.ontleed(JAREN, 'plan.md'), { vandaag: BUITEN, periode: { van: 2024, tot: 2030 } });
  assert.deepEqual([ruim.jaren.length, ruim.weergave, ruim.kolommen.length, ruim.rijen.map(function (r) { return r.knip; }).join('')], [7, 'kwartalen', 28, '']);
  assert.equal(K.maakModel(K.ontleed(JAREN, 'plan.md'), { vandaag: BUITEN, periode: { van: 2026, tot: 2027 } }).weergave, 'maanden', 'twee jaar: maanden');
  // zoeken en sorteren werken op alle taken, ook die buiten de jaren
  const zoek = K.maakModel(K.ontleed(JAREN, 'plan.md'), { weergave: 'maanden', vandaag: BUITEN, periode: { van: 2026, tot: 2026 }, filter: { zoek: '2028', sorteer: 'begin' } });
  assert.deepEqual([zoek.toon, zoek.samenvatting], [[4], '4 taken · 1 mijlpaal · 2026 · 1 te laat · 1 waarschuwing · 3 buiten de gekozen jaren · 1 van 5 getoond · gesorteerd op begin']);
  // een fase die helemaal buiten de jaren valt heeft geen balk in haar kop; haar taken staan er nog
  const fasen = K.maakModel(K.ontleed(FASEN, 'plan.md'), { weergave: 'kwartalen', vandaag: BUITEN, periode: { van: 2028, tot: 2028 } }), hf = K.tekenTijdlijn(fasen);
  assert.deepEqual(fasen.fasen.map(function (f) { return [f.periode !== '', f.breedte]; }), [[true, 0], [true, 0], [true, 0]]);
  assert.ok(hf.indexOf('tl-fasebalk') < 0 && (hf.match(/tl-buiten tl-eerder/g) || []).length === 4);
  const half = K.maakModel(K.ontleed(FASEN.replace('| Bouwen | 2027-04 | 2027-09 |', '| Bouwen | 2027-04 | 2028-06 |'), 'plan.md'), { weergave: 'kwartalen', vandaag: BUITEN, periode: { van: 2028 } });
  assert.deepEqual(half.fasen.map(function (f) { return [f.naam, f.links, f.breedte]; }), [['Voorbereiding', 0, 0], ['Uitvoering', 0, 50], ['', 0, 0]], 'de balk van een fase is afgeknipt op de jaren');
});

test('slepen met gekozen jaren: binnen de jaren die je ziet (ook voorbij de jaren van de taken); een afgeknipte kant sleep je niet', function () {
  const p = K.ontleed(JAREN, 'plan.md'), sleepIn = function (periode, weergave, nr, soort, k) { return kort(K.versleep(p, K.maakModel(p, { weergave: weergave, vandaag: BUITEN, periode: periode }), nr, soort, k)); };
  // ruimer: Laat (2028) kan naar 2029 en 2030, en niet verder
  assert.equal(sleepIn(null, 'maanden', 4, 'schuif', 12), null, 'zonder keuze houdt de tijdlijn op bij 2028');
  assert.equal(sleepIn({ tot: 2030 }, 'maanden', 4, 'schuif', 12), '2029-01 2029-12');
  assert.equal(sleepIn({ tot: 2030 }, 'kwartalen', 4, 'schuif', 100), '2030-01 2030-12');
  assert.equal(sleepIn({ van: 2023 }, 'maanden', 0, 'schuif', -100), '2023-01 2023-04');
  assert.equal(sleepIn({ tot: 2030 }, 'maanden', 4, 'einde', 14), '2028-01 2030-02');
  // Lang (nov 2025 – feb 2027) in 2026 en 2027: het begin is afgeknipt. Het einde kan, het begin en de hele balk niet
  assert.equal(sleepIn({ van: 2026, tot: 2027 }, 'maanden', 1, 'schuif', 2), null);
  assert.equal(sleepIn({ van: 2026, tot: 2027 }, 'maanden', 1, 'begin', 2), null);
  assert.equal(sleepIn({ van: 2026, tot: 2027 }, 'maanden', 1, 'einde', 1), '2025-11 2027-03');
  assert.equal(sleepIn({ van: 2026, tot: 2027 }, 'maanden', 1, 'einde', -100), '2025-11 2026-01', 'het einde gaat niet verder terug dan de eerste kolom die je ziet');
  assert.equal(sleepIn({ van: 2026, tot: 2027 }, 'kwartalen', 1, 'einde', -100), '2025-11 2026-03');
  const u = K.versleep(p, metJaren({ van: 2026, tot: 2027 }), 1, 'einde', 1);
  assert.equal(u.stijl, 'left:calc(0% + 2px);width:calc(62.5% - 4px)', 'de balk blijft afgeknipt op het eerste jaar');
  // alleen het einde afgeknipt: het begin kan, tot de laatste kolom die je ziet
  assert.equal(sleepIn({ tot: 2026 }, 'maanden', 1, 'einde', -1), null);
  assert.equal(sleepIn({ tot: 2026 }, 'maanden', 1, 'schuif', -1), null);
  assert.equal(sleepIn({ tot: 2026 }, 'maanden', 1, 'begin', 3), '2026-02 2027-02');
  assert.equal(sleepIn({ tot: 2026 }, 'maanden', 1, 'begin', 100), '2026-12 2027-02');
  // aan beide kanten afgeknipt, of helemaal buiten de jaren: niets
  ['schuif', 'begin', 'einde'].forEach(function (soort) {
    assert.equal(sleepIn({ van: 2026, tot: 2026 }, 'maanden', 1, soort, 1), null, 'Lang ' + soort);
    assert.equal(sleepIn({ van: 2026, tot: 2026 }, 'maanden', 0, soort, 1), null, 'Vroeg ' + soort);
    assert.equal(sleepIn({ van: 2026, tot: 2026 }, 'maanden', 4, soort, -1), null, 'Laat ' + soort);
  });
});

/* ---- de lijst (v13): dezelfde taken als de tijdlijn, als tabel ---- */
// de tabel als rijen van cellen (tekst zonder opmaak); een kop van een fase begint met '#'
function lijstRijen(html) {
  return (html.match(/<tr[\s\S]*?<\/tr>/g) || []).map(function (tr) {
    const cellen = (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/g) || []).map(function (c) { return c.replace(/<span class="tl-fasetel">/, ' | ').replace(/<span class="lijst-faseperiode">/, ' | ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); });
    return (/class="lijst-fase"/.test(tr) ? '# ' : '') + cellen.join(' ; ');
  });
}

test('de lijst: een tabel met per taak de naam, het begin, het einde, de status, de eigenaar en de toelichting', function () {
  assert.deepEqual([K.kiesBeeld('lijst'), K.kiesBeeld('tijdlijn'), K.kiesBeeld('Lijst'), K.kiesBeeld(null), K.kiesBeeld({})], ['lijst', 'tijdlijn', 'tijdlijn', 'tijdlijn', 'tijdlijn']);
  const m = gefilterd(ZOEK, null), h = K.tekenLijst(m);
  assert.deepEqual(m.rijen.map(function (r) { return [r.beginLabel, r.eindeLabel]; }), [['mrt 2027', 'mei 2027'], ['jan 2027', 'jun 2027'], ['aug 2026', 'sep 2026'], ['feb 2027', 'feb 2027'], ['jul 2027', ''], ['', '']]);
  assert.deepEqual(lijstRijen(h), [
    'Taak ; Begin ; Einde ; Status ; Eigenaar ; Toelichting',
    'Ontwerp website ; mrt 2027 ; mei 2027 ; Klaar ; Anna ; Eerste schetsen',
    'Bouw ; jan 2027 ; jun 2027 ; Bezig ; bram ; ',
    'Testen 10 ; aug 2026 ; sep 2026 ; GeplandTe laat ; Anna ; Met de website van Bram',
    'Testen 2 ; feb 2027 ; feb 2027 ; Vertraagd ;  ; ',
    'Livegang ; jul 2027 ; Mijlpaal ; Gepland ; Étienne <b> ; ',
    'Stuk ; ' + m.rijen[5].fout + ' ; Vervallen ; Anna ; '
  ]);
  assert.match(h, /^<table class="lijst"><thead><tr><th scope="col">Taak<\/th>/);
  assert.match(h, /<tr data-nr="0"><td><button type="button" class="tl-taak" data-act="taak-bewerk" data-nr="0" title="Taak wijzigen">Ontwerp website<\/button><\/td><td class="lijst-wanneer">mrt 2027<\/td><td class="lijst-wanneer">mei 2027<\/td><td><span class="lijst-status"><span class="status status-klaar">Klaar<\/span><\/span><\/td><td>Anna<\/td><td class="lijst-toelichting">Eerste schetsen<\/td><\/tr>/);
  assert.match(h, /<span class="status status-gepland laat">Gepland<\/span><span class="tl-laat" title="Het einde \(sep 2026\) is voorbij en de status is niet Klaar\.">Te laat<\/span>/);
  assert.match(h, /<td class="lijst-wanneer">jul 2027<\/td><td class="lijst-wanneer"><span class="legenda-ruit">Mijlpaal<\/span><\/td>/);
  assert.match(h, /<tr class="tl-vervallen" data-nr="5">.*<td colspan="2" class="lijst-fout">/);
  assert.ok(h.indexOf('Étienne &lt;b&gt;') > 0 && h.indexOf('<b>') < 0, 'tekst van de gebruiker is ontsnapt');
  assert.ok(!/tl-balk|tl-spoor|tl-schuif|Komt na/.test(h), 'geen balken, geen pijlen, en geen kolom Komt na zonder voorgangers');
  // tekenBeeld kiest tussen de twee
  assert.equal(K.tekenBeeld('lijst', m), h);
  assert.equal(K.tekenBeeld('tijdlijn', m), K.tekenTijdlijn(m));
  assert.equal(K.tekenBeeld('iets anders', m), K.tekenTijdlijn(m));
  // het filter en de sortering gelden ook in de lijst
  assert.deepEqual(lijstRijen(K.tekenLijst(gefilterd(ZOEK, { eigenaar: '=Anna', sorteer: 'naam' }))).slice(1).map(function (r) { return r.split(' ; ')[0]; }), ['Ontwerp website', 'Stuk', 'Testen 10']);
  assert.match(K.tekenLijst(gefilterd(ZOEK, { zoek: 'bestaat niet' })), /<\/thead><tbody><\/tbody><\/table><div class="tl-leeg">Geen enkele taak past bij wat je zoekt\. <button type="button" class="knop" data-act="filter-wis">Filter wissen<\/button><\/div>$/);
  assert.match(K.tekenLijst(gefilterd('# Leeg\n', null)), /<tbody><\/tbody><\/table><div class="tl-leeg">Nog geen taken\. /);
  // gekozen jaren veranderen de lijst niet: ook een taak buiten de jaren staat er gewoon
  assert.equal(K.tekenLijst(K.maakModel(K.ontleed(ZOEK, 'plan.md'), { weergave: 'maanden', vandaag: BUITEN, periode: { van: 2027, tot: 2027 } })), h);
});

test('de lijst met voorgangers en fasen: de kolom Komt na, een uitroepteken bij een waarschuwing, en de fasen als tussenkoppen', function () {
  const v = lijstRijen(K.tekenLijst(gefilterd(VOLGT, null)));
  assert.equal(v[0], 'Taak ; Begin ; Einde ; Status ; Eigenaar ; Komt na ; Toelichting');
  assert.deepEqual(v.slice(1).map(function (r) { return r.split(' ; ').slice(0, 6).join(' ; '); }), ['Ontwerp ; jan 2027 ; mrt 2027 ; Gepland ;  ; ', 'Bouw ; mei 2027 ; jun 2027 ; Gepland ;  ; Ontwerp', 'Testen ; jun 2027 ; jul 2027 ; Gepland! ;  ; Bouw', 'Live ; jul 2027 ; Mijlpaal ; Gepland ;  ; Testen', 'Nazorg ; aug 2027 ; sep 2027 ; Gepland! ;  ; Bestaat niet', 'Vooraf ; feb 2027 ; feb 2027 ; Gepland! ;  ; Live']);
  assert.match(K.tekenLijst(gefilterd(VOLGT, null)), /<span class="tl-let" role="img" aria-label="Let op: De voorganger ‘Bestaat niet’ is niet gevonden\." title="De voorganger ‘Bestaat niet’ is niet gevonden\.">!<\/span>/);
  // fasen: een kop over de hele breedte, met de periode en het aantal; de knop klapt de fase in en uit
  const h = K.tekenLijst(gefilterd(FASEN, null));
  assert.deepEqual(lijstRijen(h).map(function (r) { return r.split(' ; ')[0]; }), ['Taak', '# Voorbereiding | jan – mrt 2027 | 2 taken', 'Zoeken', 'Contract', '# Uitvoering | apr – sep 2027 | 2 taken', 'Bouwen', 'Kapot', '# Zonder fase | mrt 2027 | 1 taak', 'Los']);
  assert.match(h, /<tr class="lijst-fase"><th colspan="6" scope="colgroup"><span class="lijst-fasekop"><button type="button" class="tl-fasenaam" data-act="fase-klap" data-fase="Voorbereiding" aria-expanded="true" title="Fase inklappen">Voorbereiding<\/button>/);
  assert.match(h, /data-act="fase-klap" data-fase="" aria-expanded="true" title="Fase inklappen">Zonder fase<\/button>/);
  const dicht = K.tekenLijst(gefilterd(FASEN, { eigenaar: '=Bram', sorteer: 'naam' }, { dicht: ['Uitvoering'] }));
  assert.deepEqual(lijstRijen(dicht).map(function (r) { return r.split(' ; ')[0]; }), ['Taak', '# Uitvoering | apr – sep 2027 | 1 van 2 taken'], 'een fase zonder treffer staat er niet; een ingeklapte fase toont haar taken niet');
  assert.match(dicht, /aria-expanded="false" title="Fase uitklappen">Uitvoering</);
  assert.equal((K.tekenLijst(gefilterd(FASEN + '| Los 2 | 2027-05 | 2027-05 | gepland | | | <i>x</i> |\n', null)).match(/data-fase="&lt;i&gt;x&lt;\/i&gt;"/g) || []).length, 1);
});

// Grote en rare invoer: een regel van 10.000 tekens en 10.000 regels mogen de ontleder niet laten vastlopen.
function binnen(ms, naam, f) {
  const start = process.hrtime.bigint();
  const r = f();
  const duur = Number(process.hrtime.bigint() - start) / 1e6;
  assert.ok(duur < ms, naam + ' duurde ' + Math.round(duur) + ' ms (grens ' + ms + ' ms)');
  return r;
}

test('grote invoer: 10.000 taken ontleden, wijzigen en tekenen blijft snel', function () {
  const kop = '# Groot\n\n| Taak | Begin | Einde | Status | Eigenaar | Toelichting |\n| --- | --- | --- | --- | --- | --- |\n';
  let rijen = '';
  for (let i = 0; i < 10000; i++) rijen += '| Taak ' + i + ' | ' + (2020 + i % 10) + '-' + (i % 12 + 1) + ' | ' + (2021 + i % 10) + '-Q' + (i % 4 + 1) + ' | bezig | Iemand | Toelichting ' + i + ' |\n';
  const tekst = kop + rijen;
  const p = binnen(1000, 'ontleed', function () { return K.ontleed(tekst, 'groot.md'); });
  assert.equal(p.taken.length, 10000);
  assert.equal(p.taken.filter(function (t) { return t.fout; }).length, 0);
  const na = binnen(1000, 'zetTaak', function () { return K.zetTaak(tekst, 9999, TAAK); });
  assert.equal(K.ontleed(na, 'groot.md').taken[9999].naam, 'Testen');
  binnen(1000, 'verwijderTaak', function () { return K.verwijderTaak(tekst, 5000); });
  assert.equal(binnen(1000, 'verplaatsTaak', function () { return K.verplaatsTaak(tekst, 5000, -1); }).nr, 4999);
  // met fasen: tien fasen door elkaar, en een hele fase verplaatsen
  const metFasen = tekst.replace('| Toelichting |\n| --- |', '| Toelichting | Fase |\n| --- | --- |').replace(/ Toelichting (\d+) \|\n/g, function (x, i) { return ' Toelichting ' + i + ' | Fase ' + (i % 10) + ' |\n'; });
  assert.equal(K.faseNamen(K.ontleed(metFasen, 'groot.md')).length, 10);
  const verplaatst = binnen(1000, 'verplaatsFase', function () { return K.verplaatsFase(metFasen, 'Fase 9', -1); });
  assert.deepEqual(K.faseNamen(K.ontleed(verplaatst, 'groot.md')).slice(7), ['Fase 7', 'Fase 9', 'Fase 8']);
  binnen(3000, 'maakModel en tekenTijdlijn met fasen', function () { return K.tekenTijdlijn(K.maakModel(K.ontleed(metFasen, 'groot.md'), { weergave: 'maanden', vandaag: BUITEN })); });
  const h = binnen(3000, 'maakModel en tekenTijdlijn', function () { return K.tekenTijdlijn(K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN })); });
  assert.equal((h.match(/class="tl-rij"/g) || []).length, 10000);
  // voorgangers: elke taak na de vorige (10.000 korte lijnen), en elke taak na de eerste (lange lijnen: daar is een grens,
  // anders zouden het 50 miljoen stukken zijn)
  const metNa = function (f) { return tekst.replace('| Toelichting |\n| --- |', '| Toelichting | Na |\n| --- | --- |').replace(/ Toelichting (\d+) \|\n/g, function (x, i) { return ' Toelichting ' + i + ' | ' + f(+i) + ' |\n'; }); };
  const keten = binnen(3000, 'voorgangers: een keten', function () { return K.tekenTijdlijn(K.maakModel(K.ontleed(metNa(function (i) { return i ? 'Taak ' + (i - 1) : ''; }), 'groot.md'), { weergave: 'maanden', vandaag: BUITEN })); });
  assert.equal((keten.match(/tl-stomp/g) || []).length, 9999);
  const ster = binnen(3000, 'voorgangers: alles na de eerste taak', function () { return K.maakModel(K.ontleed(metNa(function (i) { return i ? 'Taak 0' : ''; }), 'groot.md'), { weergave: 'maanden', vandaag: BUITEN }); });
  const door = ster.rijen.reduce(function (n, r) { return n + r.lijnen.filter(function (l) { return l.soort === 'door'; }).length; }, 0);
  assert.ok(door > 4000 && door <= 5000, 'de lijnen kruisen samen hooguit 5000 rijen: ' + door);
  assert.equal(ster.rijen.filter(function (r) { return r.voor === 0; }).length, 9999, 'de voorganger zelf is bij elke taak bekend');
  binnen(1000, 'bewaarTaak', function () { return K.bewaarTaak(metNa(function (i) { return i ? 'Taak 0' : ''; }), 0, TAAK); });
  // de lijst (v13)
  const lijst = binnen(3000, 'tekenLijst', function () { return K.tekenLijst(K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN })); });
  assert.equal((lijst.match(/<tr data-nr="/g) || []).length, 10000);
  // zoeken, filteren en sorteren (v11): een lange zoektekst met veel woorden, en sorteren op naam
  const veel = binnen(1500, 'zoeken en sorteren op naam', function () { return K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN, filter: { zoek: 'taak 1 e i o a n g t l ' + 'x '.repeat(40).slice(0, 60), sorteer: 'naam' } }); });
  assert.equal(veel.toon.length, 0, 'geen taak bevat een x');
  const op = binnen(1500, 'filteren en sorteren op naam', function () { return K.maakModel(p, { weergave: 'maanden', vandaag: BUITEN, filter: { zoek: 'taak 99', sorteer: 'naam', status: 'open', eigenaar: '=Iemand' } }); });
  assert.deepEqual(op.toon.slice(0, 5), [99, 199, 299, 399, 499], 'Taak 99 voor Taak 199: getallen in een naam tellen als getal');
  assert.equal(op.toon.length, 280, 'elke taak met 99 in haar nummer');
  // tienduizend fasen en tienduizend eigenaren
  const veelFasen = tekst.replace('| Toelichting |\n| --- |', '| Toelichting | Fase |\n| --- | --- |').replace(/ Iemand \| Toelichting (\d+) \|\n/g, function (x, i) { return ' Eigenaar ' + i + ' | Toelichting ' + i + ' | Fase ' + i + ' |\n'; });
  const vf = binnen(3000, 'filteren met 10.000 fasen en eigenaren', function () { const u = K.ontleed(veelFasen, 'groot.md'); return [K.maakModel(u, { weergave: 'maanden', vandaag: BUITEN, filter: { eigenaar: '=Eigenaar 77', sorteer: 'begin' } }), K.tekenEigenaarKeuze(u, '=Eigenaar 77')]; });
  assert.deepEqual([vf[0].toon, vf[0].fasen.length, vf[0].fasen.filter(function (f) { return !f.weg; }).length], [[77], 10000, 1]);
  assert.equal((vf[1].match(/<option/g) || []).length, 10001);
});

/* ---- het project zelf (v15): hernoemen, kopiëren en verwijderen ---- */
test('hernoemProject: de eerste regel met # krijgt de nieuwe naam; de rest, een BOM en de regeleinden blijven', function () {
  const na = K.hernoemProject(PROJECT, '  Website   2.0 ');
  assert.equal(K.ontleed(na, 'x.md').titel, 'Website 2.0');
  // alleen de titelregel is anders
  const voor = PROJECT.split('\n'), nu = na.split('\n');
  assert.equal(nu.length, voor.length);
  assert.deepEqual(nu.map(function (r, i) { return r === voor[i] ? null : [voor[i], r]; }).filter(Boolean), [['# Website vernieuwen', '# Website 2.0']]);
  assert.deepEqual(K.ontleed(na, 'x.md').taken, K.ontleed(PROJECT, 'x.md').taken);
  // CRLF en een BOM
  assert.equal(K.hernoemProject('﻿# Oud\r\n\r\ntekst\r\n', 'Nieuw'), '﻿# Nieuw\r\n\r\ntekst\r\n');
  assert.equal(K.hernoemProject('# Oud', 'Nieuw'), '# Nieuw');
  // de titel hoeft niet bovenaan te staan; een kop van een lager niveau en een lege # zijn geen titel
  assert.equal(K.hernoemProject('intro\n## Kop\n# \n# Oud\n# Tweede\n', 'Nieuw'), 'intro\n## Kop\n# \n# Nieuw\n# Tweede\n');
  // zonder titel komt ze bovenaan, met de regeleinden van het bestand en na de BOM
  assert.equal(K.hernoemProject('', 'Nieuw'), '# Nieuw\n');
  assert.equal(K.hernoemProject('tekst\n', 'Nieuw'), '# Nieuw\n\ntekst\n');
  assert.equal(K.hernoemProject('﻿tekst\r\nmeer\r\n', 'Nieuw'), '﻿# Nieuw\r\n\r\ntekst\r\nmeer\r\n');
  assert.equal(K.ontleed(K.hernoemProject('| Taak | Begin | Einde |\n| --- | --- | --- |\n| A | 2027-01 | 2027-02 |\n', 'Nieuw'), 'x.md').taken.length, 1);
  // dezelfde naam of geen naam: het bestand blijft letterlijk gelijk
  assert.equal(K.hernoemProject(PROJECT, 'Website vernieuwen'), PROJECT);
  ['', '   ', null, undefined].forEach(function (x) { assert.equal(K.hernoemProject(PROJECT, x), PROJECT); });
  // tekens met een betekenis in HTML of markdown staan er letterlijk; tekenen ontsnapt ze
  const raar = K.hernoemProject(PROJECT, '<b>Plan</b> | "A" & B');
  assert.equal(K.ontleed(raar, 'x.md').titel, '<b>Plan</b> | "A" & B');
  assert.match(K.tekenProjecten([{ naam: 'x.md', titel: K.ontleed(raar, 'x.md').titel, gewijzigd: false, leesfout: false }], 'x.md'), /&lt;b&gt;Plan&lt;\/b&gt; \| &quot;A&quot; &amp; B/);
});

test('kopieTitel en verwijderdNaam: een naam die nog niet bestaat', function () {
  assert.equal(K.kopieTitel('Plan', ['Plan']), 'Plan (kopie)');
  assert.equal(K.kopieTitel('Plan', ['Plan', 'plan (KOPIE)']), 'Plan (kopie 2)');
  assert.equal(K.kopieTitel('Plan', ['Plan (kopie)', 'Plan (kopie 2)', 'Plan (kopie 4)']), 'Plan (kopie 3)');
  assert.equal(K.kopieTitel('Plan (kopie)', ['Plan', 'Plan (kopie)']), 'Plan (kopie) (kopie)');
  assert.equal(K.kopieTitel('  Plan  ', null), 'Plan (kopie)');
  assert.equal(K.kopieTitel('x'.repeat(500), []).length, 108, 'een lange naam wordt ingekort, zodat de kopie een naam houdt die past');
  assert.equal(K.VERWIJDERD, '.verwijderd');
  assert.equal(K.verwijderdNaam('plan.md', ['plan.md', 'ander.md']), 'plan.md.verwijderd');
  assert.equal(K.verwijderdNaam('plan.md', ['plan.md', 'Plan.MD.Verwijderd']), 'plan.md.verwijderd-2');
  assert.equal(K.verwijderdNaam('plan.md', ['plan.md.verwijderd', 'plan.md.verwijderd-2']), 'plan.md.verwijderd-3');
  assert.equal(K.verwijderdNaam('plan.md'), 'plan.md.verwijderd');
  // een verwijderd project is geen project meer: de naam eindigt niet op .md
  assert.ok(!/\.md$/i.test(K.verwijderdNaam('plan.md', [])) && !/\.md$/i.test(K.verwijderdNaam('plan.md', ['plan.md.verwijderd'])));
  // een nieuw project met dezelfde naam als een verwijderd project krijgt gewoon de vrije bestandsnaam
  assert.equal(K.bestandsnaam('Plan', ['plan.md.verwijderd']), 'plan.md');
});

test('verwijderVraag, verwijderFout en beheerUitleg: wat de pagina vraagt en meldt', function () {
  const in_map = K.verwijderVraag({ titel: 'Plan', doel: 'plan.md.verwijderd', zonderMap: false, nieuw: false, gewijzigd: false });
  assert.deepEqual(in_map, {
    kop: 'Project verwijderen?',
    uitleg: '‘Plan’ gaat uit de lijst. Het bestand blijft in je map staan als plan.md.verwijderd; haal .verwijderd van de naam af om het project terug te halen.',
    klaar: '‘Plan’ is verwijderd. Het bestand heet nu plan.md.verwijderd.'
  });
  assert.equal(K.verwijderVraag({ titel: 'Plan', doel: 'plan.md.verwijderd', zonderMap: false, nieuw: false, gewijzigd: true }).uitleg, in_map.uitleg + ' De wijzigingen die je nog niet hebt opgeslagen, gaan verloren.');
  assert.deepEqual(K.verwijderVraag({ titel: 'Plan', doel: '', zonderMap: true, nieuw: false, gewijzigd: true }), {
    kop: 'Project uit de pagina halen?',
    uitleg: '‘Plan’ gaat uit de pagina. Het bestand op je apparaat verandert niet. De wijzigingen die je nog niet hebt gedownload, gaan verloren.',
    klaar: '‘Plan’ is uit de pagina gehaald. Je bestand is niet veranderd.'
  });
  assert.equal(K.verwijderVraag({ titel: 'Plan', doel: '', zonderMap: true, nieuw: false, gewijzigd: false }).uitleg, '‘Plan’ gaat uit de pagina. Het bestand op je apparaat verandert niet.');
  assert.deepEqual(K.verwijderVraag({ titel: 'Plan', doel: '', zonderMap: true, nieuw: true, gewijzigd: true }), { kop: 'Project verwijderen?', uitleg: '‘Plan’ staat nog niet in een bestand. Na het verwijderen is het weg.', klaar: '‘Plan’ is verwijderd.' });
  // elke uitkomst van de gegevenslaag die geen succes is, geeft een melding die zegt wat er aan de hand is
  const fout = function (r) { return K.verwijderFout(r, 'plan.md', 'plan.md.verwijderd'); };
  assert.equal(fout({ uitkomst: 'conflict', tekst: 'x' }), 'plan.md is buiten de pagina gewijzigd en is daarom niet verwijderd.');
  assert.equal(fout({ uitkomst: 'leesfout', reden: 'onleesbaar' }), 'Niet verwijderd: plan.md is niet te lezen.');
  assert.equal(fout({ uitkomst: 'geweigerd', reden: 'bestaat-al' }), 'Niet verwijderd: er staat al een bestand plan.md.verwijderd in de map. Probeer het opnieuw.');
  assert.equal(fout({ uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: false }), 'Verwijderen is niet gelukt. Kijk in de map: het project kan er twee keer staan, als plan.md en als plan.md.verwijderd.');
  const gewoon = 'Verwijderen is niet gelukt. Het project staat er nog. Controleer of je in deze map mag schrijven.';
  assert.equal(fout({ uitkomst: 'schrijffout', fout: 'NotAllowedError', hersteld: true }), gewoon);
  assert.equal(fout({ uitkomst: 'geweigerd', reden: 'alleen-lezen' }), gewoon);
  assert.equal(K.beheerUitleg('plan.md', false, false), 'De naam van het bestand blijft plan.md. De nieuwe naam staat pas in het bestand als je opslaat.');
  assert.equal(K.beheerUitleg('plan.md', true, false), 'De naam van het bestand blijft plan.md.');
  assert.equal(K.beheerUitleg('plan.md', true, true), 'Het project staat nog niet in een bestand.');
});

/* ---- wijzigingen van buitenaf (v16): wat de pagina doet met een bestand dat ze opnieuw heeft gelezen ---- */
test('buitenNamen: elk bekend project en elk nieuw .md-bestand, elk één keer', function () {
  assert.deepEqual(K.buitenNamen(['a.md', 'weg.md'], ['a.md', 'b.md', 'C.MD', 'a.md.concept', 'a.md.verwijderd', 'notitie.txt', 'md', 'b.md']), ['a.md', 'weg.md', 'b.md', 'C.MD']);
  assert.deepEqual(K.buitenNamen([], []), []);
  assert.deepEqual(K.buitenNamen(null, null), []);
});

test('buitenaf: per geval wat er gebeurt; werk dat niet is opgeslagen wordt nooit vervangen', function () {
  const lees = function (tekst) { return tekst === null ? { uitkomst: 'bestaat-niet' } : { uitkomst: 'gelezen', tekst: tekst, lm: 1 }; };
  const p = function (basis, tekst, extra) { return Object.assign({ basis: basis, tekst: tekst, leesfout: false, buiten: null, open: false }, extra); };
  const soort = function (project, r) { const u = K.buitenaf(project, r, 'plan.md'); return u.soort + (u.tekst === null ? '' : ':' + u.tekst); };
  // er is niets veranderd
  assert.equal(soort(p('a', 'a'), lees('a')), 'niets');
  assert.equal(soort(p('a', 'mijn'), lees('a')), 'niets');
  // een leesfout is geen leeg bestand en geen verwijderd bestand: er gebeurt niets, wat de stand van het project ook is
  [{ uitkomst: 'leesfout', reden: 'onleesbaar' }, { uitkomst: 'leesfout', reden: 'geen-utf8' }, null, undefined, { uitkomst: 'iets anders' }].forEach(function (r) {
    [p('a', 'a'), p('a', 'mijn'), p(null, 'mijn'), p(null, null, { leesfout: true }), null].forEach(function (project) { assert.equal(soort(project, r), 'niets'); });
  });
  // buiten de pagina gewijzigd
  assert.equal(soort(p('a', 'a'), lees('b')), 'laad:b', 'niets te verliezen: laden');
  assert.equal(soort(p('a', 'a', { open: true }), lees('b')), 'laad:b');
  assert.equal(soort(p('a', 'a'), lees('')), 'laad:', 'ook een leeggemaakt bestand is een wijziging van de gebruiker');
  assert.equal(soort(p('a', 'mijn'), lees('b')), 'conflict:b', 'eigen werk: de gebruiker kiest');
  assert.equal(soort(p('a', 'mijn', { buiten: 'b' }), lees('b')), 'niets', 'dezelfde keuze staat er al');
  assert.equal(soort(p('a', 'mijn', { buiten: 'b' }), lees('c')), 'conflict:c', 'opnieuw gewijzigd: de keuze gaat over de laatste versie');
  assert.equal(soort(p('a', 'mijn', { buiten: 'b' }), lees('a')), 'rust', 'weer zoals het was: de keuze vervalt');
  assert.equal(soort(p('a', 'mijn'), lees('mijn')), 'gelijk:mijn', 'gelijk aan de werkversie: er is niets meer op te slaan');
  assert.equal(soort(p('a', 'mijn', { buiten: 'b' }), lees('mijn')), 'gelijk:mijn');
  // het bestand staat niet meer in de map
  assert.equal(soort(p('a', 'a'), lees(null)), 'weg');
  assert.equal(soort(p('a', 'a', { open: true }), lees(null)), 'los', 'een open project blijft in de pagina');
  assert.equal(soort(p('a', 'mijn'), lees(null)), 'los', 'een project met werk blijft in de pagina');
  assert.equal(soort(p(null, 'mijn'), lees(null)), 'niets', 'dat wist de pagina al');
  assert.equal(soort(p(null, 'mijn', { open: true }), lees(null)), 'niets');
  // het staat er weer
  assert.equal(soort(p(null, 'mijn'), lees('mijn')), 'gelijk:mijn');
  assert.equal(soort(p(null, 'mijn'), lees('anders')), 'conflict:anders');
  // een bestand dat niet te lezen was
  assert.equal(soort(p(null, null, { leesfout: true }), lees('a')), 'leesbaar:a');
  assert.equal(soort(p(null, null, { leesfout: true }), lees(null)), 'weg');
  // een bestand dat de pagina nog niet kende
  assert.equal(soort(null, lees('# Nieuw\n')), 'nieuw:# Nieuw\n');
  assert.equal(soort(null, lees(null)), 'niets');
  // in geen enkel geval verdwijnt werk dat niet is opgeslagen: alleen 'laad', 'weg', 'leesbaar' en 'nieuw' zetten een andere
  // tekst in de pagina, en die komen alleen voor als de werkversie gelijk is aan het bestand (of er geen is)
  const teksten = [null, '', 'a', 'b', 'mijn'];
  teksten.forEach(function (basis) { teksten.slice(1).forEach(function (tekst) { teksten.forEach(function (schijf) { [null, 'b'].forEach(function (buiten) { [true, false].forEach(function (open) {
    const u = K.buitenaf(p(basis, tekst, { buiten: buiten, open: open }), lees(schijf), 'plan.md');
    if (tekst !== basis) assert.ok(['niets', 'conflict', 'rust', 'gelijk', 'los'].indexOf(u.soort) >= 0, JSON.stringify([basis, tekst, schijf, buiten, open, u.soort]));
    if (u.soort === 'gelijk') assert.equal(u.tekst, tekst);
  }); }); }); }); });
  // de meldingen noemen het bestand en zeggen wat er is gebeurd
  const melding = function (project, r) { return K.buitenaf(project, r, 'plan.md').melding; };
  assert.equal(melding(p('a', 'a'), lees('a')), '');
  assert.equal(melding(p('a', 'a'), lees('b')), 'plan.md is buiten de pagina gewijzigd. De nieuwe versie is geladen.');
  assert.equal(melding(p('a', 'mijn'), lees('b')), 'plan.md is buiten de pagina gewijzigd. Kies boven de tijdlijn welke versie je houdt.');
  assert.equal(melding(p('a', 'mijn'), lees('mijn')), 'plan.md is buiten de pagina gewijzigd en is nu gelijk aan wat je hier had staan.');
  assert.equal(melding(p(null, 'mijn'), lees('mijn')), 'plan.md staat weer in de map.');
  assert.equal(melding(p('a', 'mijn', { buiten: 'b' }), lees('a')), '');
  assert.equal(melding(p('a', 'a'), lees(null)), 'plan.md staat niet meer in de map en is uit de lijst gehaald.');
  assert.equal(melding(p('a', 'mijn'), lees(null)), 'plan.md staat niet meer in de map. Het project staat nog in de pagina.');
  assert.equal(melding(p(null, null, { leesfout: true }), lees('a')), 'plan.md is weer te lezen.');
  assert.equal(melding(null, lees('a')), 'Nieuw in de map: plan.md.');
});

test('buitenMelding en buitenStand: één regel bovenaan, en de balk boven de tijdlijn', function () {
  assert.equal(K.buitenMelding(['a.']), 'a.');
  assert.equal(K.buitenMelding(['a.', 'b.']), 'a. b.');
  assert.equal(K.buitenMelding(['a.', 'b.', 'c.']), 'In de map zijn 3 bestanden veranderd; de pagina is bijgewerkt.');
  const geen = { soort: '', tekst: '' };
  assert.deepEqual(K.buitenStand(null, '', false), geen);
  assert.deepEqual(K.buitenStand({ basis: 'a', tekst: 'a', leesfout: false, buiten: null }, 'plan.md', false), geen);
  assert.deepEqual(K.buitenStand({ basis: 'a', tekst: 'mijn', leesfout: false, buiten: null }, 'plan.md', false), geen);
  assert.deepEqual(K.buitenStand({ basis: 'a', tekst: 'mijn', leesfout: false, buiten: 'b' }, 'plan.md', false),
    { soort: 'gewijzigd', tekst: 'Het bestand plan.md is buiten de pagina gewijzigd, en je hebt hier wijzigingen die nog niet zijn opgeslagen. Kies welke versie je houdt.' });
  assert.deepEqual(K.buitenStand({ basis: 'b', tekst: 'mijn', leesfout: false, buiten: 'b' }, 'plan.md', false), geen, 'de keuze is gemaakt');
  assert.deepEqual(K.buitenStand({ basis: null, tekst: 'mijn', leesfout: false, buiten: null }, 'plan.md', false),
    { soort: 'weg', tekst: 'Het bestand plan.md staat niet meer in de map. Met Opslaan zet je het er weer in; met Wijzigingen weggooien haal je het project uit de lijst.' });
  // zonder map is er geen bewaking: een nieuw project staat daar gewoon nog in geen bestand
  assert.deepEqual(K.buitenStand({ basis: null, tekst: 'mijn', leesfout: false, buiten: null }, 'plan.md', true), geen);
  assert.deepEqual(K.buitenStand({ basis: null, tekst: null, leesfout: true, buiten: null }, 'plan.md', false), geen);
});

/* ---- instellingen (v17): het bestand timeline-instellingen.json ---- */
const GEEN_KEUZES = { stijl: 'standaard', beeld: 'tijdlijn', sorteer: '', projecten: {} };
const lees = function (tekst) { const i = K.leesInstellingen(tekst); return JSON.parse(JSON.stringify(i)); };

test('leesInstellingen: geen bestand is de standaard; een bestand dat niet klopt wordt niet gebruikt en niet overschreven', function () {
  assert.equal(K.INSTELLINGEN, 'timeline-instellingen.json');
  assert.ok(!/\.md$/i.test(K.INSTELLINGEN), 'het bestand is geen project');
  const leeg = { ok: true, ruw: null, stijl: '', beeld: '', sorteer: '', projecten: {} };
  assert.deepEqual(lees(null), leeg);
  assert.deepEqual(lees(undefined), leeg);
  // geen JSON, of geen object: niet ok
  ['', '   ', 'tekst', '{ "stijl": "compact", ', '[1, 2]', '"compact"', '12', 'null', 'true', '{"a":1}x'].forEach(function (t) {
    assert.deepEqual(lees(t), Object.assign({}, leeg, { ok: false }), JSON.stringify(t));
  });
  // een geldig bestand; ook met een BOM en CRLF
  const tekst = '\uFEFF{\r\n  "versie": 1,\r\n  "stijl": "compact",\r\n  "beeld": "lijst",\r\n  "sorteer": "einde",\r\n  "projecten": { "plan.md": { "weergave": "kwartalen", "van": "2026", "tot": "2028", "dicht": ["Fase 1", "Fase 2"] } }\r\n}\r\n';
  const i = lees(tekst);
  assert.deepEqual([i.ok, i.stijl, i.beeld, i.sorteer, i.projecten], [true, 'compact', 'lijst', 'einde', { 'plan.md': { weergave: 'kwartalen', van: '2026', tot: '2028', dicht: ['Fase 1', 'Fase 2'] } }]);
  assert.equal(i.ruw.versie, 1);
  // elke waarde die niet klopt, telt als niet gekozen; de rest geldt wel
  const raar = lees(JSON.stringify({ stijl: 'presentatie', beeld: 'kaart', sorteer: 'toeval', projecten: {
    'a.md': { weergave: 'weken', van: 'altijd', tot: 2028, dicht: 'alles' }, 'b.md': { weergave: 'maanden', van: '20270', tot: '2028', dicht: ['goed', 7, null, 'x'.repeat(201), ['genest']] }, 'c.md': 'niets', 'd.md': null, 'e.md': [1]
  } }));
  assert.deepEqual([raar.ok, raar.stijl, raar.beeld, raar.sorteer], [true, '', '', '']);
  assert.deepEqual(raar.projecten, { 'a.md': { weergave: '', van: '', tot: '', dicht: [] }, 'b.md': { weergave: 'maanden', van: '', tot: '2028', dicht: ['goed'] } });
  [{ stijl: 7 }, { stijl: null }, { stijl: ['compact'] }, { stijl: 'Compact' }, { projecten: [] }, { projecten: 'x' }, { projecten: null }].forEach(function (o) {
    const u = lees(JSON.stringify(o));
    assert.deepEqual([u.ok, u.stijl, u.projecten], [true, '', {}], JSON.stringify(o));
  });
  // namen met een betekenis in JavaScript zijn gewone namen
  const eng = lees('{"projecten":{"__proto__":{"weergave":"maanden"},"constructor":{"weergave":"kwartalen"},"toString":{"dicht":["x"]}}}');
  assert.deepEqual(Object.keys(eng.projecten).sort(), ['__proto__', 'constructor', 'toString']);
  assert.equal(({}).weergave, undefined, 'het prototype van objecten is niet geraakt');
  // een bestand van meer dan een miljoen tekens is niet van de pagina
  assert.equal(lees('{"x":"' + 'a'.repeat(1000000) + '"}').ok, false);
});

test('instellingenTekst: alleen wat afwijkt van de standaard; wat de pagina niet kent blijft staan', function () {
  const tekst = function (ruw, k) { return K.instellingenTekst(ruw, Object.assign({}, GEEN_KEUZES, k)); };
  // geen bestand en niets gekozen: er komt geen bestand
  assert.equal(tekst(null, {}), null);
  assert.equal(tekst(null, { projecten: { 'plan.md': { weergave: '', van: '', tot: '', dicht: [] } } }), null);
  // een keuze: leesbare JSON met een regel per sleutel, in een vaste volgorde, en een regeleinde aan het eind
  assert.equal(tekst(null, { stijl: 'compact' }), '{\n  "versie": 1,\n  "stijl": "compact"\n}\n');
  const alles = { stijl: 'compact', beeld: 'lijst', sorteer: 'naam', projecten: { 'plan.md': { weergave: 'maanden', van: '2026', tot: '2028', dicht: ['A', 'B'] }, 'leeg.md': { weergave: '', van: '', tot: '', dicht: [] } } };
  assert.deepEqual(JSON.parse(tekst(null, alles)), { versie: 1, stijl: 'compact', beeld: 'lijst', sorteer: 'naam', projecten: { 'plan.md': { weergave: 'maanden', van: '2026', tot: '2028', dicht: ['A', 'B'] } } });
  assert.deepEqual(Object.keys(JSON.parse(tekst(null, alles))), ['versie', 'stijl', 'beeld', 'sorteer', 'projecten']);
  // heen en terug: wat geschreven is, wordt zo gelezen, en schrijven daarna geeft dezelfde tekst
  const terug = K.leesInstellingen(tekst(null, alles));
  assert.deepEqual([terug.stijl, terug.beeld, terug.sorteer, JSON.parse(JSON.stringify(terug.projecten))], ['compact', 'lijst', 'naam', { 'plan.md': alles.projecten['plan.md'] }]);
  assert.equal(K.instellingenTekst(terug.ruw, { stijl: terug.stijl, beeld: terug.beeld, sorteer: terug.sorteer, projecten: { 'plan.md': terug.projecten['plan.md'] } }), tekst(null, alles));
  // terug naar de standaard: de sleutels verdwijnen, het bestand blijft
  const ruw = JSON.parse(tekst(null, alles));
  assert.equal(tekst(ruw, { projecten: { 'plan.md': { weergave: '', van: '', tot: '', dicht: [] } } }), '{\n  "versie": 1\n}\n');
  // Presentatie wordt niet onthouden: de stijl die er stond blijft staan, of er staat geen stijl
  assert.equal(JSON.parse(tekst({ stijl: 'compact' }, { stijl: 'presentatie' })).stijl, 'compact');
  assert.equal(tekst(null, { stijl: 'presentatie' }), null);
  assert.equal(tekst({}, { stijl: 'presentatie' }), '{\n  "versie": 1\n}\n');
  assert.equal(JSON.parse(tekst({ stijl: 'presentatie' }, { stijl: 'presentatie' })).stijl, undefined);
  // wat de pagina niet kent: eigen sleutels, eigen sleutels per project, en projecten die nu niet in de pagina staan
  const eigen = { versie: 1, stijl: 'compact', opmerking: 'van mij', lijst: [1, 2], projecten: { 'plan.md': { weergave: 'maanden', kleur: 'rood' }, 'elders.md': { weergave: 'kwartalen', dicht: ['X'] }, 'los.md': 'tekst' } };
  const na = JSON.parse(tekst(eigen, { stijl: 'standaard', beeld: 'lijst', projecten: { 'plan.md': { weergave: '', van: '2027', tot: '', dicht: [] } } }));
  assert.deepEqual(na, { versie: 1, beeld: 'lijst', projecten: { 'elders.md': { weergave: 'kwartalen', dicht: ['X'] }, 'los.md': 'tekst', 'plan.md': { van: '2027', kleur: 'rood' } }, opmerking: 'van mij', lijst: [1, 2] });
  assert.deepEqual(eigen.projecten['plan.md'], { weergave: 'maanden', kleur: 'rood' }, 'wat is meegegeven, wordt niet gewijzigd');
  // een project waarvan alleen een eigen sleutel overblijft, blijft staan
  assert.deepEqual(JSON.parse(tekst(eigen, { projecten: { 'plan.md': { weergave: '', van: '', tot: '', dicht: [] } } })).projecten['plan.md'], { kleur: 'rood' });
  // tekens met een betekenis in JSON of HTML staan er veilig in
  const lastig = 'a"b\\c\n<script>|é😀.md';
  const veilig = JSON.parse(tekst(null, { projecten: Object.fromEntries([[lastig, { weergave: 'maanden', van: '', tot: '', dicht: ['"</script>'] }]]) }));
  assert.deepEqual(veilig.projecten[lastig], { weergave: 'maanden', dicht: ['"</script>'] });
});

test('rare invoer: regels van 10.000 tekens lopen niet vast', function () {
  const kop = '| Taak | Begin | Einde |\n| --- | --- | --- |\n';
  const gevallen = {
    'een cel van 10.000 tekens': kop + '| ' + 'x'.repeat(10000) + ' | ' + '2'.repeat(10000) + ' | ' + '-'.repeat(10000) + ' |\n',
    '10.000 strepen': kop + '|'.repeat(10000) + '\n',
    '10.000 backslashes en strepen': kop + '| ' + '\\|'.repeat(5000) + ' | 2027-01 | 2027-02 |\n',
    '10.000 spaties': kop + '| a' + ' '.repeat(10000) + 'b | 2027-01 | 2027-02 |\n',
    'een scheidingsregel van 10.000 streepjes die net niet klopt': '| Taak | Begin | Einde |\n| ' + '-'.repeat(10000) + 'x | --- | --- |\n| A | 2027-01 | 2027-02 |\n',
    'een titel van 10.000 tekens met spaties': '# ' + ' a'.repeat(5000) + '\n' + kop,
    '10.000 lege regels': '\n'.repeat(10000) + kop + '| A | 2027-01 | 2027-02 |\n',
    '10.000 regels met een streep die geen tabel zijn': '| nee |\n'.repeat(10000),
    '10.000 regels CRLF zonder tabel': 'tekst\r\n'.repeat(10000)
  };
  Object.keys(gevallen).forEach(function (naam) {
    const tekst = gevallen[naam];
    const p = binnen(1000, naam + ': ontleed', function () { return K.ontleed(tekst, 'x.md'); });
    const na = binnen(1000, naam + ': zetTaak', function () { return K.zetTaak(tekst, null, TAAK); });
    assert.ok(K.ontleed(na, 'x.md').taken.some(function (t) { return t.naam === 'Testen'; }), naam + ': de nieuwe taak staat erin');
    binnen(1000, naam + ': tekenen', function () { return K.tekenTijdlijn(K.maakModel(p, { weergave: null, vandaag: BUITEN })); });
  });
  binnen(200, 'leesPeriode en controleerTaak', function () {
    assert.equal(K.leesPeriode('2'.repeat(10000) + '-03'), null);
    assert.equal(K.leesPeriode(' '.repeat(10000) + '2027-03' + ' '.repeat(10000)).nr, 3);
    assert.equal(K.controleerTaak({ naam: ' x'.repeat(5000), begin: '2027-01', einde: '2027-02', status: 'bezig', eigenaar: '', toelichting: '\n'.repeat(10000) }).ok, true);
    assert.equal(K.bestandsnaam('é '.repeat(5000), []), 'e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e-e.md');
  });
  // het project hernoemen in een groot bestand, en een naam zoeken tussen 10.000 bestaande
  const groot = '\n'.repeat(10000) + '# ' + 'x'.repeat(10000) + '\r\n' + 'tekst\r\n'.repeat(10000);
  binnen(300, 'hernoemProject', function () {
    assert.equal(K.ontleed(K.hernoemProject(groot, 'y '.repeat(5000)), 'x.md').titel.length, 9999);
    assert.equal(K.hernoemProject('tekst\n'.repeat(10000), 'Nieuw').length, 60009);
  });
  binnen(300, 'kopieTitel en verwijderdNaam met 10.000 namen', function () {
    const titels = Array.from({ length: 10000 }, function (_, i) { return i === 0 ? 'Plan (kopie)' : 'Plan (kopie ' + (i + 1) + ')'; });
    assert.equal(K.kopieTitel('Plan', titels), 'Plan (kopie 10001)');
    const namen = Array.from({ length: 10000 }, function (_, i) { return 'plan.md.verwijderd' + (i === 0 ? '' : '-' + (i + 1)); });
    assert.equal(K.verwijderdNaam('plan.md', namen), 'plan.md.verwijderd-10001');
  });
  // instellingen met 6.000 projecten, 3.000 ingeklapte fasen, een regel van 10.000 tekens en 10.000 niveaus diep
  const veel = { stijl: 'compact', beeld: 'lijst', sorteer: 'naam', projecten: {} };
  for (let i = 0; i < 6000; i++) veel.projecten['p' + i + '.md'] = { weergave: 'maanden', van: '', tot: '', dicht: [] };
  veel.projecten['lang.md'] = { weergave: '', van: '', tot: '', dicht: Array.from({ length: 3000 }, function (_, i) { return 'x'.repeat(i % 250); }) };
  binnen(1500, 'instellingen schrijven en lezen', function () {
    const t = K.instellingenTekst(null, veel), i = K.leesInstellingen(t);
    assert.ok(t.length > 500000 && t.length < 1000000, 'de proef blijft onder de grens van een miljoen tekens: ' + t.length);
    assert.equal(i.ok, true);
    assert.equal(Object.keys(i.projecten).length, 5000, 'er worden hooguit 5000 projecten gelezen');
    assert.equal(K.instellingenTekst(i.ruw, veel), t, 'opnieuw schrijven geeft dezelfde tekst');
    // diep genest of afgebroken: een antwoord, geen vastloper en geen fout naar buiten
    assert.equal(typeof K.leesInstellingen('{"a":' + '['.repeat(10000) + ']'.repeat(10000) + '}').ok, 'boolean');
    assert.equal(K.leesInstellingen('{'.repeat(10000)).ok, false);
    assert.equal(K.leesInstellingen('{"stijl":"' + 'x'.repeat(10000) + '"}').stijl, '');
  });
});
