'use strict';
// Hulp voor de tests: leest timeline.html, haalt de scripts eruit en voert ze uit in een afgeschermde Node-omgeving (vm).
// Er is geen browser, jsdom of ander extern pakket nodig.
//
// - html()          : de volledige tekst van het HTML-bestand
// - scripts()       : alle uitvoerbare <script>-blokken als { deel, attrs, code, regel }
// - kern()          : een omgeving met alleen de DOM-vrije delen (KERN_DELEN); geeft { ctx, TIMELINE, haal(naam) } terug.
//                     TIMELINE is omhuld: uitkomsten zijn gewone Node-objecten (voor assert.deepEqual).
// - kernMetMap(b, m): als kern(), met de nagebootste map uit nepmap.js erin; geeft { ctx, TIMELINE, map, gewoon } terug.
//                     TIMELINE is hier niet omhuld; zet een uitkomst zelf om met gewoon().
// - pagina()        : de complete pagina, opgebouwd in een toegeeflijke nep-DOM (rooktest); geeft { ctx, TIMELINE, element }.
// - nepDom()        : de nep-DOM zelf.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// TIMELINE_BESTAND: een ander HTML-bestand testen (bijvoorbeeld een kopie van de vorige versie); standaard het bestand in de projectmap
const BESTAND = process.env.TIMELINE_BESTAND || path.join(__dirname, '..', '..', 'timeline.html');
const NAAM = path.basename(BESTAND);
let cache = null;

function html() {
  if (cache === null) cache = fs.readFileSync(BESTAND, 'utf8');
  return cache;
}

function scripts() {
  const tekst = html(), uit = [];
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(tekst))) {
    const attrs = m[1] || '';
    if (/type\s*=\s*"text\/markdown"/.test(attrs)) continue;
    const deel = (/data-deel\s*=\s*"([^"]+)"/.exec(attrs) || [])[1] || null;
    const regel = tekst.slice(0, m.index).split('\n').length;
    uit.push({ deel: deel, attrs: attrs, code: m[2], regel: regel });
  }
  return uit;
}

// De klok van de tests: 29 november 2026, 12:00 (dezelfde als in tests/hulp/browser.js). new Date() zonder argumenten geeft
// dit moment; met argumenten werkt Date gewoon.
const KLOK_BASIS = [2026, 10, 29, 12, 0, 0];
class VasteDate extends Date {
  constructor() {
    if (arguments.length) super(...arguments);
    else super(KLOK_BASIS[0], KLOK_BASIS[1], KLOK_BASIS[2], KLOK_BASIS[3], KLOK_BASIS[4], KLOK_BASIS[5]);
  }
  static now() { return new VasteDate().getTime(); }
}

// Minimale omgeving voor de DOM-vrije delen. setTimeout en setInterval doen hier niets: de functie die je meegeeft wordt
// nooit aangeroepen. Kerncode die op een timer wacht, krijgt in een test een eigen klok of timer mee.
function minimaleOmgeving() {
  const document = {
    addEventListener: function () { }, removeEventListener: function () { },
    hidden: false, activeElement: null, body: { style: {} }, contains: function () { return false; },
    createElement: function () { return { style: {}, click: function () { }, remove: function () { } }; }
  };
  const ctx = {
    document: document, console: console,
    setTimeout: function () { return 0; }, clearTimeout: function () { }, setInterval: function () { return 0; }, clearInterval: function () { },
    URL: { createObjectURL: function () { return ''; }, revokeObjectURL: function () { } }, Blob: function () { },
    TextDecoder: TextDecoder, TextEncoder: TextEncoder
  };
  ctx.window = ctx;
  return ctx;
}

// De kernen, in de volgorde van het HTML-bestand. Een nieuwe kern komt hier bij, en in de uitkomst van kern().
// ALS_HET_BESTAAT: delen die mogen ontbreken, zodat een kopie van een oudere versie (TIMELINE_BESTAND) testbaar blijft.
const KERN_DELEN = ['gedeeld', 'gegevens-kern', 'tijdlijn-kern'];
const ALS_HET_BESTAAT = [];

function laadKern(ctx) {
  const alle = scripts();
  KERN_DELEN.forEach(function (deel) {
    const s = alle.find(function (x) { return x.deel === deel; });
    if (!s && ALS_HET_BESTAAT.indexOf(deel) >= 0) return;
    if (!s) throw new Error('script met data-deel="' + deel + '" niet gevonden in ' + NAAM);
    vm.runInContext(s.code, ctx, { filename: NAAM + '#' + deel, lineOffset: s.regel - 1 });
  });
}

function kern() {
  const ctx = vm.createContext(minimaleOmgeving());
  laadKern(ctx);
  return {
    ctx: ctx,
    TIMELINE: { kern: { tijdlijn: omhul(ctx.TIMELINE.kern.tijdlijn) }, hulp: omhul(ctx.TIMELINE.hulp), gegevens: omhul(ctx.TIMELINE.gegevens) },
    haal: function (naam) { return omhul(vm.runInContext(naam, ctx)); }
  };
}

// Dezelfde omgeving als kern(), met de nagebootste map uit tests/hulp/nepmap.js erin (dezelfde tekst als in de browser).
// Daarvoor zijn DOMException en de echte Blob nodig; de Blob van minimaleOmgeving kan niets. TIMELINE is hier niet omhuld,
// zodat objecten met functies bruikbaar blijven; zet een uitkomst met gewoon() om naar gewone Node-objecten.
// bestanden en mappen: zoals bij openMetNepMap. ctx.window is ctx, dus ctx.__nepHaak, ctx.__nepLog, ctx.__nepAfkap,
// ctx.__schrijfFout enzovoort werken zoals window.… in de browser.
function kernMetMap(bestanden, mappen) {
  const { NEPMAP } = require('./nepmap');
  const ctx = vm.createContext(Object.assign(minimaleOmgeving(), { DOMException: DOMException, Blob: Blob }));
  ctx.window = ctx;
  laadKern(ctx);
  vm.runInContext(NEPMAP, ctx, { filename: 'tests/hulp/nepmap.js#NEPMAP' });
  // de bestanden gaan als JSON naar binnen, net als in de browser (openMetNepMap)
  const map = vm.runInContext('window.__maakNepMap(' + JSON.stringify(bestanden || {}) + ', ' + JSON.stringify(mappen || {}) + ')', ctx);
  return { ctx: ctx, TIMELINE: ctx.TIMELINE, map: map, gewoon: gewoon };
}

// De complete pagina in een nep-DOM, met de vaste klok. element(id) geeft het nep-element met die id (steeds hetzelfde),
// zodat een test kan nalezen wat de pagina erin zette (innerHTML, textContent, hidden). Met opties.metMap komt ook de
// nagebootste map erin (ctx.__maakNepMap).
function pagina(opties) {
  const nep = nepDom(), elementen = {};
  const document = nep();
  const element = function (id) { if (!elementen[id]) elementen[id] = nep(); return elementen[id]; };
  document.getElementById = element;
  document.querySelector = function () { return nep(); };
  document.addEventListener = function () { };
  const ctx = vm.createContext(Object.assign(minimaleOmgeving(), {
    document: document, Date: VasteDate, DOMException: DOMException, Blob: Blob, addEventListener: function () { }
  }));
  ctx.window = ctx;
  if (opties && opties.metMap) vm.runInContext(require('./nepmap').NEPMAP, ctx, { filename: 'tests/hulp/nepmap.js#NEPMAP' });
  scripts().forEach(function (s) { vm.runInContext(s.code, ctx, { filename: NAAM + '#' + (s.deel || 'zonder-deel'), lineOffset: s.regel - 1 }); });
  return { ctx: ctx, TIMELINE: ctx.TIMELINE, document: document, element: element };
}

// Objecten uit de vm-omgeving hebben eigen prototypes (Array, Object), waardoor assert.deepEqual ze afwijst.
// Uitkomsten van functies worden daarom omgezet naar gewone Node-objecten, voor zover dat kan.
function gewoon(x) {
  if (x === null || typeof x !== 'object') return x;
  try { return structuredClone(x); } catch (e) { return x; }
}
function omhul(x) {
  if (typeof x === 'function') {
    return function () {
      const r = x.apply(this, arguments);
      // een belofte (async functie): de uitkomst pas omzetten als hij er is
      if (r && typeof r.then === 'function') return Promise.resolve(r).then(gewoon);
      return gewoon(r);
    };
  }
  if (x && typeof x === 'object' && !(x instanceof RegExp) && Object.prototype.toString.call(x) !== '[object RegExp]') {
    const uit = {};
    for (const k of Object.keys(x)) uit[k] = typeof x[k] === 'function' ? omhul(x[k]) : (Object.prototype.toString.call(x[k]) === '[object RegExp]' ? x[k] : gewoon(x[k]));
    return uit;
  }
  return x;
}

// Een nep-DOM die op alles "ja" zegt: elk opgevraagd element bestaat, elke eigenschap is weer een nep-object
// dat ook als functie of constructor te gebruiken is. Daarmee kan de hele pagina in Node worden opgebouwd;
// een fout bij het opbouwen (bijvoorbeeld een naam die niet bestaat) wordt zo zichtbaar.
function nepDom() {
  function nep() {
    const eigen = {};
    const doel = function () { };
    return new Proxy(doel, {
      get: function (t, k) {
        if (k in eigen) return eigen[k];
        if (k === Symbol.toPrimitive) return function (hint) { return hint === 'number' ? 0 : ''; };
        if (k === Symbol.iterator) return function () { return [][Symbol.iterator](); };
        if (k === 'then') return undefined;               // geen belofte
        if (k === 'length') return 0;
        if (k === 'toString' || k === 'valueOf') return function () { return ''; };
        if (k === 'hidden' || k === 'checked' || k === 'disabled' || k === 'open' || k === 'matches') return false;
        if (k === 'contains') return function () { return false; };
        if (k === 'closest' || k === 'querySelector' || k === 'getElementById') return function () { return null; };
        const n = nep(); eigen[k] = n; return n;
      },
      set: function (t, k, v) { eigen[k] = v; return true; },
      has: function () { return true; },
      apply: function () { return nep(); },
      construct: function () { return nep(); }
    });
  }
  return nep;
}

module.exports = { html: html, scripts: scripts, kern: kern, kernMetMap: kernMetMap, pagina: pagina, nepDom: nepDom, minimaleOmgeving: minimaleOmgeving, BESTAND: BESTAND, NAAM: NAAM, KLOK_BASIS: KLOK_BASIS };
