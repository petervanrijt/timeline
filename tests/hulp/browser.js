'use strict';
// Hulp voor tests in een echte browser: start Brave (of Chrome/Edge als die er zijn) zonder venster, met een tijdelijk
// eigen profiel (in .tmp/browserprofielen in de projectmap) en zonder netwerkfuncties, en bestuurt de pagina via het
// DevTools-protocol (WebSocket, ingebouwd in Node). Er wordt niets gedownload of geïnstalleerd. Is er geen browser, dan geeft
// browserPad() null en slaan de tests zichzelf over.
// De hulp praat alleen met de eigen browser op 127.0.0.1; de pagina zelf doet nooit een netwerkverzoek.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { BESTAND, KLOK_BASIS } = require('./laad');

// vaste macOS-paden; op een ander systeem geef je het pad mee met TIMELINE_BROWSER
const KANDIDATEN = [
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium'
];
// TIMELINE_BROWSER=<pad>: deze browser gebruiken; een pad dat niet bestaat geldt als "geen browser" (snelle ronde zonder browser)
function browserPad() {
  if (process.env.TIMELINE_BROWSER) return fs.existsSync(process.env.TIMELINE_BROWSER) ? process.env.TIMELINE_BROWSER : null;
  return KANDIDATEN.find(function (p) { return fs.existsSync(p); }) || null;
}
// Het tijdelijke profiel staat binnen de projectmap (werkregel: niets buiten de werkdirectory, ook geen tijdelijke bestanden)
const PROFIELMAP = path.join(__dirname, '..', '..', '.tmp', 'browserprofielen');
const VOORVOEGSEL = 'timeline-browsertest-';
const wacht = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

// Geen achtergebleven browsers: elke gestarte browser staat in OPEN tot hij is gesloten. Loopt een test tegen zijn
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
  try { namen = fs.readdirSync(PROFIELMAP).filter(function (n) { return n.indexOf(VOORVOEGSEL) === 0; }); } catch (e) { return; }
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

/* De klok van de pagina. In elke browsertest staat de datum van de pagina vast op 29 november 2026, 12:00 (KLOK_BASIS in
   laad.js, maand vanaf 0), en loopt van daar gewoon verder. Zo hangt de uitkomst van een test niet af van de dag waarop hij
   draait. Een test die zelf een datum uitrekent, gebruikt paginaDatum() in plaats van new Date(). TIMELINE_ECHTE_KLOK=1 zet
   dit uit (om iets met de echte datum na te gaan). De klok wordt gezet vóór elk script van de pagina, ook na herladen. */
const KLOK = '(function () { if (window.__timelineKlok) return; window.__timelineKlok = true; const Echt = Date, start = Echt.now(), basis = new Echt(' + KLOK_BASIS.join(', ') + ').getTime();' +
  ' const nu = function () { return basis + (Echt.now() - start); };' +
  ' function NepDate() { if (!new.target) return new Echt(nu()).toString(); return arguments.length ? new (Function.prototype.bind.apply(Echt, [null].concat([].slice.call(arguments))))() : new Echt(nu()); }' +
  ' NepDate.prototype = Echt.prototype; NepDate.now = nu; NepDate.parse = Echt.parse; NepDate.UTC = Echt.UTC; window.Date = NepDate; })();';
/* De timer van de pagina. De pagina kijkt om de paar seconden of er in de map iets is veranderd (setInterval). In een test
   loopt die timer niet vanzelf: anders hangt de uitkomst af van het moment. De functies staan in window.__intervallen
   ([{ f, ms }]) en de test laat ze lopen met window.__tik(); wacht daarna met wachtTot op wat er moet gebeuren. */
const TIMER = '(function () { if (window.__intervallen) return; window.__intervallen = [];' +
  ' window.setInterval = function (f, ms) { window.__intervallen.push({ f: f, ms: ms }); return window.__intervallen.length; }; window.clearInterval = function () { };' +
  ' window.__tik = function () { window.__intervallen.forEach(function (i) { i.f(); }); return window.__intervallen.length; }; })();';
const ECHTE_KLOK = process.env.TIMELINE_ECHTE_KLOK === '1';
// de datum die de pagina in een test als vandaag ziet (de echte datum met TIMELINE_ECHTE_KLOK=1)
function paginaDatum() { return ECHTE_KLOK ? new Date() : new Date(KLOK_BASIS[0], KLOK_BASIS[1], KLOK_BASIS[2], KLOK_BASIS[3], KLOK_BASIS[4], KLOK_BASIS[5]); }

// de pagina is er als het document klaar is en het schermdeel heeft geladen
const GELADEN = "document.readyState === 'complete' && location.protocol === 'file:' && !!(window.TIMELINE && window.TIMELINE.tijdlijn)";

// Opent het HTML-bestand op de gegeven breedte en hoogte. Geeft { evalJs, wachtTot, klik, cdp, fouten, console, wacht, sluit, nieuwTab }.
// opties.donker: de pagina ziet een donker systeemthema (prefers-color-scheme).
async function openPagina(breedte, hoogte, opties) {
  const pad = browserPad();
  if (!pad) throw new Error('geen Chromium-browser gevonden');
  fs.mkdirSync(PROFIELMAP, { recursive: true });
  const profiel = fs.mkdtempSync(path.join(PROFIELMAP, VOORVOEGSEL));
  // poort 0: de browser kiest zelf een vrije poort en schrijft die in DevToolsActivePort in het profiel.
  // (Een willekeurige vaste poort botste soms als meerdere testbestanden tegelijk een browser startten.)
  const proces = spawn(pad, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profiel,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--disable-sync', '--disable-extensions', '--window-size=' + breedte + ',' + (hoogte || 900), 'about:blank'
  ], { stdio: 'ignore' });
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
  const cdp = function (method, params, ms) {
    return new Promise(function (r, f) {
      if (ws.readyState !== 1) { f(new Error('de verbinding met de browser is gesloten (' + method + ')')); return; }
      const i = ++id;
      const klok = setTimeout(function () { delete wachtend[i]; f(new Error('de browser gaf na ' + ((ms || 60000) / 1000) + ' s geen antwoord op ' + method)); }, ms || 60000);
      wachtend[i] = { method: method, r: function (d) { clearTimeout(klok); r(d); }, f: function (e) { clearTimeout(klok); f(e); } };
      ws.send(JSON.stringify({ id: i, method: method, params: params }));
    });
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
  // Wachten tot iets er is, met een maximum (standaard 10 s): de uitdrukking wordt steeds opnieuw in de pagina uitgerekend
  // tot ze waar is. Een fout in de uitdrukking (bijvoorbeeld tijdens het herladen) telt als "nog niet".
  async function wachtTot(expr, ms) {
    const tot = Date.now() + (ms || 10000);
    for (;;) {
      let waarde = false;
      try { waarde = await evalJs('!!(' + expr + ')', 5000); } catch (e) { if (ws.readyState !== 1) throw e; }
      if (waarde) return;
      if (Date.now() > tot) throw new Error('na ' + ((ms || 10000) / 1000) + ' s nog niet waar: ' + expr.slice(0, 200));
      await wacht(40);
    }
  }
  // Een echte klik met de muis, midden op het element. De pagina ziet dan een handeling van de gebruiker (de browser doet
  // sommige dingen alleen daarna: zo sluit Escape zonder zo'n handeling alle open vensters tegelijk in plaats van het
  // bovenste), en een element dat onder iets anders ligt, wordt niet geraakt. Wacht tot het element er is en te raken is.
  async function klik(sel, ms) {
    const plek = '(function () { const e = document.querySelector(' + JSON.stringify(sel) + '); if (!e || !e.getClientRects().length) return null;' +
      " e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, raak = document.elementFromPoint(x, y);" +
      ' return { x: x, y: y, raak: !!raak && (raak === e || e.contains(raak)) }; })()';
    const tot = Date.now() + (ms || 10000);
    let p = null;
    for (;;) {
      p = await evalJs(plek);
      if (p && p.raak) break;
      if (Date.now() > tot) throw new Error('na ' + ((ms || 10000) / 1000) + ' s niet aan te klikken: ' + sel + (p ? ' (er ligt iets overheen)' : ' (niet te zien)'));
      await wacht(40);
    }
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  }
  const fouten = [];
  const console = [];
  try {
    await cdp('Runtime.enable');
    ws.addEventListener('message', function (m) {
      const d = JSON.parse(m.data);
      if (d.method === 'Runtime.exceptionThrown') fouten.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text);
      if (d.method === 'Runtime.consoleAPICalled') console.push({ soort: d.params.type, tekst: d.params.args.map(function (a) { return a.value !== undefined ? String(a.value) : (a.description || ''); }).join(' ') });
    });
    await cdp('Emulation.setDeviceMetricsOverride', { width: breedte, height: hoogte || 900, deviceScaleFactor: 1, mobile: false });
    if (opties && opties.donker) await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await cdp('Page.enable');
    if (!ECHTE_KLOK) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: KLOK });
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: TIMER });
    await cdp('Page.navigate', { url: 'file://' + BESTAND });
    await wachtTot(GELADEN, 20000);
  } catch (e) { ruimOpNu(b); throw e; }
  // sluiten mag vaker (finally én de after-hook); wacht tot de browser echt weg is (max 5 s) voordat het profiel weggaat
  let sluiting = null;
  b.sluit = function () {
    if (!sluiting) sluiting = (async function () {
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
    // Een tweede tabblad in dezelfde browser (hetzelfde profiel), met dezelfde pagina. Geeft evalJs, cdp, fouten en wacht;
    // het sluit mee met de browser van het eerste tabblad. Let op: het tweede tabblad krijgt niet de vaste klok en niet de
    // nagebootste map (die zijn alleen op het eerste tabblad aangemeld), en zijn opdrachten hebben geen tijdslimiet.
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
      const evalJs2 = async function (expr) {
        const r = await cdp2('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.result.exceptionDetails) throw new Error('fout in de pagina: ' + JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description));
        return r.result.result.value;
      };
      await cdp2('Runtime.enable'); await cdp2('Page.enable');
      for (let i = 0; i < 250 && !(await evalJs2(GELADEN)); i++) await wacht(40);
      return {
        cdp: cdp2, fouten: fouten2, wacht: wacht, evalJs: evalJs2,
        sluit: async function () { await cdp2('Page.close'); try { ws2.close(); } catch (e) { /* het tabblad is al dicht */ } }
      };
    },
    evalJs: evalJs,
    wachtTot: wachtTot,
    klik: klik,
    cdp: cdp,
    fouten: fouten,
    console: console,
    wacht: wacht,
    sluit: b.sluit
  };
}

module.exports = { browserPad: browserPad, openPagina: openPagina, PROFIELMAP: PROFIELMAP, GELADEN: GELADEN, paginaDatum: paginaDatum };
