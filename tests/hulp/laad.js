'use strict';
// Hulp voor de tests: leest index.html (tot v358 werkdruk-in-beeld.html), haalt de scripts eruit en voert ze uit in een
// afgeschermde Node-omgeving (vm). Er is geen browser, jsdom of ander extern pakket nodig.
//
// - html()          : de volledige tekst van het HTML-bestand
// - scripts()       : alle uitvoerbare <script>-blokken als { deel, attrs, code, regel }
// - kern()          : een omgeving met alleen de DOM-vrije delen (gedeeld, rekenkern en de *-kern-blokken);
//                     geeft { ctx, WIB, haal(naam) } terug. haal('parseMarkdown') haalt een naam uit de
//                     rekenkern (die declareert zijn namen op het hoogste niveau van het script).
// - kernMetMap(b, m): als kern(), met de nagebootste map uit nepmap.js erin (stap 0 van het plan voor de gegevenslaag);
//                     geeft { ctx, WIB, map, gewoon } terug
// - nepDom()        : een toegeeflijke nep-DOM, waarmee de complete pagina kan worden opgebouwd (rooktest).

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// WIB_BESTAND: een ander HTML-bestand testen (bijvoorbeeld een kopie); standaard het bestand in de projectmap
const BESTAND = process.env.WIB_BESTAND || path.join(__dirname, '..', '..', 'index.html');
let cache = null;

// WIB_DEKKING=<map> (24 november 2026): meet welke code de tests in dit proces uitvoeren (V8, blokdetail, via de inspector
// in dit proces) en schrijf dat bij het einde van het proces naar <map> (zie tests/hulp/dekking.js). Zonder de variabele
// gebeurt hier niets. Dekt alles wat met vm onder de naam "index.html#<deel>" draait (laad.js, laden.test.js).
if (process.env.WIB_DEKKING) {
  const dekking = require('./dekking');
  const sessie = new (require('node:inspector').Session)();
  sessie.connect();
  sessie.post('Profiler.enable');
  sessie.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
  // de inspector antwoordt in hetzelfde proces synchroon, dus dit kan nog in process.on('exit')
  dekking.bijAfsluiten(function () {
    let r = null;
    sessie.post('Profiler.takePreciseCoverage', function (e, res) { if (!e) r = res; });
    if (r) dekking.verwerk('node', r.result); else dekking.verloren('node: geen opname bij afsluiten');
  });
}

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

// Minimale omgeving voor de DOM-vrije delen. Het gedeelde script (WIB.venster, WIB.bewaking) meldt bij het
// laden alleen luisteraars en een timer aan; die worden hier opgevangen en doen niets.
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

// v284: gegevens-kern (de gegevenslaag) staat na gedeeld; het wordt alleen geladen als het bestaat, zodat een kopie van een
// oudere versie (WIB_BESTAND) nog te testen is
const KERN_DELEN = ['gedeeld', 'gegevens-kern', 'rekenkern', 'document-kern', 'werkdruk-kern', 'notities-kern'];
const ALS_HET_BESTAAT = ['gegevens-kern'];

function laadKern(ctx) {
  const alle = scripts();
  KERN_DELEN.forEach(function (deel) {
    const s = alle.find(function (x) { return x.deel === deel; });
    if (!s && ALS_HET_BESTAAT.indexOf(deel) >= 0) return;
    if (!s) throw new Error('script met data-deel="' + deel + '" niet gevonden in index.html');
    vm.runInContext(s.code, ctx, { filename: 'index.html#' + deel, lineOffset: s.regel - 1 });
  });
}

function kern() {
  const ctx = vm.createContext(minimaleOmgeving());
  laadKern(ctx);
  return {
    ctx: ctx,
    WIB: { kern: { document: omhul(ctx.WIB.kern.document), werkdruk: omhul(ctx.WIB.kern.werkdruk), notities: omhul(ctx.WIB.kern.notities) }, hulp: omhul(ctx.WIB.hulp) },
    haal: function (naam) { return omhul(vm.runInContext(naam, ctx)); }
  };
}

// Stap 0 van het plan voor de gegevenslaag: dezelfde omgeving als kern(), met de nagebootste map uit tests/hulp/nepmap.js
// erin (ongewijzigd, dezelfde tekst als in de browser). Daarvoor zijn DOMException en de echte Blob nodig; de Blob van
// minimaleOmgeving kan niets. WIB is hier niet omhuld (ctx.WIB), zodat objecten met functies bruikbaar blijven; zet een
// uitkomst met gewoon() om naar gewone Node-objecten voor assert.deepEqual.
// bestanden en mappen: zoals bij openMetNepMap. Geeft { ctx, WIB, map, gewoon } terug; ctx.window is ctx, dus
// ctx.__nepHaak, ctx.__nepLog, ctx.__nepAfkap, ctx.__schrijfFout enzovoort werken zoals window.… in de browser.
function kernMetMap(bestanden, mappen) {
  const { NEPMAP } = require('./nepmap');
  const ctx = vm.createContext(Object.assign(minimaleOmgeving(), { DOMException: DOMException, Blob: Blob }));
  ctx.window = ctx;
  laadKern(ctx);
  vm.runInContext(NEPMAP, ctx, { filename: 'tests/hulp/nepmap.js#NEPMAP' });
  // de bestanden gaan als JSON naar binnen, net als in de browser (openMetNepMap)
  const map = vm.runInContext('window.__maakNepMap(' + JSON.stringify(bestanden || {}) + ', ' + JSON.stringify(mappen || {}) + ')', ctx);
  return { ctx: ctx, WIB: ctx.WIB, map: map, gewoon: gewoon };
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
  const opgeslagen = new WeakMap();
  function nep() {
    const eigen = {};
    const doel = function () { };
    const p = new Proxy(doel, {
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
    opgeslagen.set(p, eigen);
    return p;
  }
  return nep;
}

module.exports = { html: html, scripts: scripts, kern: kern, kernMetMap: kernMetMap, nepDom: nepDom, minimaleOmgeving: minimaleOmgeving, BESTAND: BESTAND };
