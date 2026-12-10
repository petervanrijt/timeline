'use strict';
// Hulp voor tests in een echte browser: start Brave (of Chrome/Edge als die er zijn) zonder venster, met een tijdelijk
// eigen profiel (in .tmp/browserprofielen in de projectmap, sinds v201) en zonder netwerkfuncties, en bestuurt de pagina via het DevTools-protocol (WebSocket, ingebouwd in Node).
// Er wordt niets gedownload of geïnstalleerd. Is er geen browser, dan geeft browserPad() null en slaan de tests zichzelf over.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { BESTAND } = require('./laad');

const KANDIDATEN = [
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium'
];
function browserPad() {
  if (process.env.WIB_BROWSER) return fs.existsSync(process.env.WIB_BROWSER) ? process.env.WIB_BROWSER : null;
  return KANDIDATEN.find(function (p) { return fs.existsSync(p); }) || null;
}
// Het tijdelijke profiel staat binnen de projectmap (werkregel: niets buiten de werkdirectory, ook geen tijdelijke bestanden)
const PROFIELMAP = path.join(__dirname, '..', '..', '.tmp', 'browserprofielen');
const wacht = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

// Geen achtergebleven browsers (na v289): elke gestarte browser staat in OPEN tot hij is gesloten. Loopt een test tegen zijn
// tijdslimiet, dan breekt de testrunner de functie af en loopt finally { await p.sluit() } misschien nooit; dan sluit:
// - de laatste after-hook van het testbestand (alleen onder node --test) de browsers die dan nog open zijn;
// - bij het einde van het proces (ook bij een fout) een harde kill, en het profiel gaat weg.
// Elke opdracht aan de browser heeft bovendien een tijdslimiet en faalt als de verbinding wegvalt, zodat een afgebroken
// test niet eeuwig op een antwoord blijft wachten en het proces niet openhoudt.
const OPEN = new Set();
function ruimOpNu(b) {   // synchroon, voor process.on('exit')
  OPEN.delete(b);
  try { b.ws.close(); } catch (e) { /* al dicht */ }
  try { b.proces.kill('SIGKILL'); } catch (e) { /* al weg */ }
  // de browser kan tijdens zijn afsluiten nog bestanden in het profiel zetten: een paar keer proberen (samen hooguit ±1 s)
  for (let i = 0; i < 20 && fs.existsSync(b.profiel); i++) {
    try { fs.rmSync(b.profiel, { recursive: true, force: true }); } catch (e) { /* nog in gebruik */ }
    if (fs.existsSync(b.profiel)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
}
process.on('exit', function () { Array.from(OPEN).forEach(ruimOpNu); });
// afgebroken met een signaal (Ctrl+C, timeout, de testrunner): eerst opruimen, daarna het signaal zijn gewone werk laten doen
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach(function (sig) {
  process.once(sig, function () { Array.from(OPEN).forEach(ruimOpNu); process.kill(process.pid, sig); });
});
// Een run die van buitenaf hard is afgebroken (timeout, Ctrl+C), kan profielen laten staan. Bij het laden ruimt deze hulp
// profielen op waarvan de browser niet meer draait: SingletonLock wijst naar "<computer>-<pid>" en dat proces bestaat niet
// meer, of er is geen lock en het profiel is ouder dan tien minuten. Een profiel van een browser die nog draait, blijft staan.
function ruimOudeProfielenOp() {
  let namen = [];
  try { namen = fs.readdirSync(PROFIELMAP).filter(function (n) { return n.indexOf('wib-browsertest-') === 0; }); } catch (e) { return; }
  namen.forEach(function (n) {
    const map = path.join(PROFIELMAP, n);
    let dood = false;
    try {
      const pid = +String(fs.readlinkSync(path.join(map, 'SingletonLock'))).split('-').pop();
      try { process.kill(pid, 0); } catch (e) { dood = e.code === 'ESRCH'; }
    } catch (e) {
      try { dood = Date.now() - fs.statSync(map).mtimeMs > 10 * 60000; } catch (e2) { /* al weg */ }
    }
    if (dood) try { fs.rmSync(map, { recursive: true, force: true }); } catch (e) { /* volgende keer */ }
  });
}
ruimOudeProfielenOp();
if (process.env.NODE_TEST_CONTEXT) {
  require('node:test').after(async function () { for (const b of Array.from(OPEN)) await b.sluit(); });
}
// wacht tot het browserproces weg is, met een maximum; daarna hard afsluiten
function wachtOpEinde(proces, ms) {
  if (proces.exitCode !== null || proces.signalCode !== null) return Promise.resolve();
  return new Promise(function (r) {
    const klok = setTimeout(function () { try { proces.kill('SIGKILL'); } catch (e) { } r(); }, ms);
    proces.once('exit', function () { clearTimeout(klok); r(); });
  });
}

// Opent het HTML-bestand op de gegeven breedte; geeft { evalJs, sluit } terug.
/* De klok van de pagina (30 november 2026). In elke browsertest staat de datum van de pagina vast op 29 november 2026, 12:00,
   en loopt van daar gewoon verder. Aanleiding: veel tests gebruiken vaste datums in november 2026, en Historie en Daginvoer tonen
   alleen de laatste vier weken uitgeklapt; op 30 november 2026 vielen de vermeldingen van 1 november daarbuiten en faalden zeven
   tests die de dag ervoor slaagden, zonder dat er iets aan de pagina was veranderd. Met een vaste klok hangt de uitkomst van een
   test niet meer af van de dag waarop hij draait. Een test die zelf een datum uitrekent, gebruikt paginaDatum() in plaats van
   new Date(). WIB_ECHTE_KLOK=1 zet dit uit (om iets met de echte datum na te gaan). De klok wordt gezet vóór elk script van de
   pagina, ook na herladen; een scenario dat zelf een klok zet (tests/hulp/gegevensscenario.js), legt de zijne eroverheen. */
const KLOK_BASIS = [2026, 10, 29, 12, 0, 0];
const KLOK = '(function () { if (window.__wibKlok) return; window.__wibKlok = true; const Echt = Date, start = Echt.now(), basis = new Echt(' + KLOK_BASIS.join(', ') + ').getTime();' +
  ' const nu = function () { return basis + (Echt.now() - start); };' +
  ' function NepDate() { if (!new.target) return new Echt(nu()).toString(); return arguments.length ? new (Function.prototype.bind.apply(Echt, [null].concat([].slice.call(arguments))))() : new Echt(nu()); }' +
  ' NepDate.prototype = Echt.prototype; NepDate.now = nu; NepDate.parse = Echt.parse; NepDate.UTC = Echt.UTC; window.Date = NepDate; })();';
const ECHTE_KLOK = process.env.WIB_ECHTE_KLOK === '1';
// de datum die de pagina in een test als vandaag ziet (de echte datum met WIB_ECHTE_KLOK=1)
function paginaDatum() { return ECHTE_KLOK ? new Date() : new Date(KLOK_BASIS[0], KLOK_BASIS[1], KLOK_BASIS[2], KLOK_BASIS[3], KLOK_BASIS[4], KLOK_BASIS[5]); }

/* De melding voor een klein scherm (v364). Tot 720 px breed opent de pagina met een schermvullende melding. Veel tests draaien
   op telefoonbreedte en gaan over wat erachter staat; daarom klikt de testbrowser bij elke keer laden zelf op Toch doorgaan,
   zoals een gebruiker zou doen (de pagina heeft er geen testingang voor). openPagina(b, h, { kleinScherm: true }) laat de
   melding staan: zo test tests/kleinscherm.browser.test.js de melding zelf. */
const KLEIN_DOOR = "document.addEventListener('DOMContentLoaded', function () { var k = document.getElementById('klein-door'), m = document.getElementById('kleinscherm'); if (k && m && !m.hidden) k.click(); });";

async function openPagina(breedte, hoogte, opties) {
  const pad = browserPad();
  if (!pad) throw new Error('geen Chromium-browser gevonden');
  fs.mkdirSync(PROFIELMAP, { recursive: true });
  const profiel = fs.mkdtempSync(path.join(PROFIELMAP, 'wib-browsertest-'));
  // poort 0: de browser kiest zelf een vrije poort en schrijft die in DevToolsActivePort in het profiel.
  // (Een willekeurige vaste poort botste soms als meerdere testbestanden tegelijk een browser startten.)
  const proces = spawn(pad, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profiel,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--disable-sync', '--disable-extensions', '--window-size=' + breedte + ',' + (hoogte || 900)
  ].concat(process.env.WIB_DEKKING ? ['--js-flags=--no-compilation-cache'] : [], ['about:blank']), { stdio: 'ignore' });
  // al bijhouden voordat er een poort is: ook een browser die niet goed opstart, wordt opgeruimd
  const b = { proces: proces, profiel: profiel, ws: null, sluit: async function () { ruimOpNu(b); } };
  OPEN.add(b);
  let poort = null;
  for (let i = 0; i < 100 && !poort; i++) {
    try { poort = +fs.readFileSync(path.join(profiel, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) { }
    if (!poort) await wacht(100);
  }
  if (!poort) { ruimOpNu(b); throw new Error('browser geeft geen poort door'); }
  let doelen = [];
  for (let i = 0; i < 60 && !doelen.length; i++) {
    try { doelen = (await (await fetch('http://127.0.0.1:' + poort + '/json')).json()).filter(function (d) { return d.type === 'page'; }); } catch (e) { }
    if (!doelen.length) await wacht(200);
  }
  if (!doelen.length) { ruimOpNu(b); throw new Error('browser start niet'); }
  const ws = new WebSocket(doelen[0].webSocketDebuggerUrl);
  b.ws = ws;
  try { await new Promise(function (r, f) { ws.onopen = r; ws.onerror = f; }); } catch (e) { ruimOpNu(b); throw new Error('geen verbinding met de browser'); }
  let id = 0; const wachtend = {};
  ws.onmessage = function (m) { const d = JSON.parse(m.data); if (d.id && wachtend[d.id]) { wachtend[d.id].r(d); delete wachtend[d.id]; } };
  // valt de verbinding weg (browser gesloten of gestorven), dan krijgt elke wachtende opdracht een fout in plaats van niets
  ws.onclose = function () { Object.keys(wachtend).forEach(function (i) { wachtend[i].f(new Error('de verbinding met de browser is gesloten (' + wachtend[i].method + ')')); delete wachtend[i]; }); };
  // elke opdracht heeft een tijdslimiet (standaard 60 s): een vastgelopen pagina laat de test falen in plaats van hangen
  const cdpRuw = function (method, params, ms) {
    return new Promise(function (r, f) {
      if (ws.readyState !== 1) { f(new Error('de verbinding met de browser is gesloten (' + method + ')')); return; }
      const i = ++id;
      const klok = setTimeout(function () { delete wachtend[i]; f(new Error('de browser gaf na ' + ((ms || 60000) / 1000) + ' s geen antwoord op ' + method)); }, ms || 60000);
      wachtend[i] = { method: method, r: function (d) { clearTimeout(klok); r(d); }, f: function (e) { clearTimeout(klok); f(e); } };
      ws.send(JSON.stringify({ id: i, method: method, params: params }));
    });
  };
  // WIB_DEKKING=<map> (24 november 2026): precieze dekking van de inline scripts (zie tests/hulp/dekking.js). V8 vergeet de
  // scripts van een pagina die weggaat, dus de opname gebeurt vóór elk herladen of navigeren en bij het sluiten.
  // Zonder de variabele is cdp precies cdpRuw.
  const dekking = process.env.WIB_DEKKING ? require('./dekking') : null;
  const dekKaart = new Map();   // scriptId -> deel, voor opnames waarin V8 het hoogste bereik weglaat
  async function neemDekking(waar) {
    try { const r = await cdpRuw('Profiler.takePreciseCoverage', {}, 30000); dekking.verwerk('browser', r.result && r.result.result, dekKaart); }
    catch (e) { dekking.verloren('browser ' + waar + ': ' + e.message); }
  }
  const cdp = !dekking ? cdpRuw : async function (method, params, ms) {
    if (method === 'Page.reload' || method === 'Page.navigate') await neemDekking(method);
    return cdpRuw(method, params, ms);
  };
  // met een eigen tijdslimiet: een belofte in de pagina die nooit klaar is, laat de test falen in plaats van hangen
  async function evalJs(expr, ms) {
    let klok;
    const r = await Promise.race([
      cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, (ms || 30000) + 5000),
      new Promise(function (_, f) { klok = setTimeout(function () { f(new Error('de pagina gaf na ' + ((ms || 30000) / 1000) + ' s geen antwoord op: ' + expr.slice(0, 120))); }, ms || 30000); })
    ]).finally(function () { clearTimeout(klok); });
    if (r.result.exceptionDetails) throw new Error('fout in de pagina: ' + JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description));
    return r.result.result.value;
  }
  const fouten = [];
  const console = [];
  try {
    await cdp('Runtime.enable');
    if (dekking) { await cdpRuw('Profiler.enable'); await cdpRuw('Profiler.startPreciseCoverage', { callCount: true, detailed: true }); }
    ws.addEventListener('message', function (m) {
      const d = JSON.parse(m.data);
      if (d.method === 'Runtime.exceptionThrown') fouten.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text);
      if (d.method === 'Runtime.consoleAPICalled') console.push({ soort: d.params.type, tekst: d.params.args.map(function (a) { return a.value !== undefined ? String(a.value) : (a.description || ''); }).join(' ') });
    });
    await cdp('Emulation.setDeviceMetricsOverride', { width: breedte, height: hoogte || 900, deviceScaleFactor: 1, mobile: false });
    await cdp('Page.enable');
    if (!ECHTE_KLOK) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: KLOK });
    if (!(opties && opties.kleinScherm)) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: KLEIN_DOOR });
    await cdp('Page.navigate', { url: 'file://' + BESTAND });
    await wacht(1500);
  } catch (e) { ruimOpNu(b); throw e; }
  // sluiten mag vaker (finally én de after-hook); wacht tot de browser echt weg is (max 5 s) voordat het profiel weggaat
  let sluiting = null;
  b.sluit = function () {
    if (!sluiting) sluiting = (async function () {
      if (dekking) await neemDekking('sluiten');
      try { ws.close(); } catch (e) { }
      proces.kill();
      await wachtOpEinde(proces, 5000);
      OPEN.delete(b);
      fs.rmSync(profiel, { recursive: true, force: true });
      try { fs.rmdirSync(PROFIELMAP); } catch (e) { /* nog in gebruik door een andere test */ }
    })();
    return sluiting;
  };
  return {
    // v245: een tweede tabblad in dezelfde browser (hetzelfde profiel), met dezelfde pagina. Geeft evalJs, cdp, fouten en wacht;
    // het sluit mee met de browser van het eerste tabblad.
    nieuwTab: async function () {
      const d = await (await fetch('http://127.0.0.1:' + poort + '/json/new?' + encodeURIComponent('file://' + BESTAND), { method: 'PUT' })).json();
      const ws2 = new WebSocket(d.webSocketDebuggerUrl);
      await new Promise(function (r, f) { ws2.onopen = r; ws2.onerror = f; });
      let id2 = 0; const wachtend2 = {}, fouten2 = [];
      ws2.onmessage = function (m) {
        const x = JSON.parse(m.data);
        if (x.id && wachtend2[x.id]) { wachtend2[x.id](x); delete wachtend2[x.id]; }
        if (x.method === 'Runtime.exceptionThrown') fouten2.push(x.params.exceptionDetails.exception ? x.params.exceptionDetails.exception.description : x.params.exceptionDetails.text);
      };
      const cdp2 = function (method, params) { return new Promise(function (r) { const i = ++id2; wachtend2[i] = r; ws2.send(JSON.stringify({ id: i, method: method, params: params })); }); };
      await cdp2('Runtime.enable'); await cdp2('Page.enable');
      // dekking: het tweede tabblad is al geladen voordat er een verbinding is, dus alleen wat daarna gebeurt telt mee
      const dekKaart2 = new Map();
      if (dekking) { await cdp2('Profiler.enable'); await cdp2('Profiler.startPreciseCoverage', { callCount: true, detailed: true }); }
      await wacht(1500);
      return {
        cdp: cdp2, fouten: fouten2, wacht: wacht,
        evalJs: async function (expr) {
          const r = await cdp2('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
          if (r.result.exceptionDetails) throw new Error('fout in de pagina: ' + JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description));
          return r.result.result.value;
        },
        sluit: async function () {
          if (dekking) { try { const r = await cdp2('Profiler.takePreciseCoverage', {}); dekking.verwerk('browser', r.result && r.result.result, dekKaart2); } catch (e) { dekking.verloren('tweede tabblad: ' + e.message); } }
          await cdp2('Page.close'); try { ws2.close(); } catch (e) { /* het tabblad is al dicht */ } }
      };
    },
    evalJs: evalJs,
    cdp: cdp,
    fouten: fouten,
    console: console,
    wacht: wacht,
    sluit: b.sluit
  };
}

module.exports = { browserPad: browserPad, openPagina: openPagina, PROFIELMAP: PROFIELMAP, paginaDatum: paginaDatum };
