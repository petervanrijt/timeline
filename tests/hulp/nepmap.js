'use strict';
// Een nagebootste map voor tests in een echte browser (v133, gedeeld sinds v138). Gedraagt zich als de File System
// Access API: getFileHandle, getFile (met wijzigingstijd), createWritable, entries, removeEntry, getDirectoryHandle.
// bestanden: { naam: tekst | 'ONLEESBAAR' | { bytes: [..] } }; bytes (v203): een bestand dat niet als UTF-8 is opgeslagen.
// In de pagina: window.__map, window.__geschreven (namen in volgorde),
// window.__map.zetVanBuiten(naam, tekst) bootst een wijziging door een ander programma na;
// window.__schrijfFout = { naam: true } laat het schrijven van dat bestand mislukken.
// Uitbreidingen: 'BEZET' als inhoud: getFile lukt (met wijzigingstijd), maar het lezen van de inhoud geeft NotReadableError;
// window.__verwijderFout = { naam: true } laat removeEntry van dat bestand mislukken (NotAllowedError);
// window.__mapOnleesbaar = { mapnaam: true } laat het doorlopen (entries) van die map mislukken (NotReadableError);
// zetVanBuiten(naam, tekst, tijd) zet desgewenst ook de wijzigingstijd (ms sinds 1970) van het bestand.
// v236 (bijlagen): submappen blijven bestaan en kunnen zelf submappen hebben; mappen mag een pad als sleutel hebben
// ({ 'notities/482828': { 'offerte.pdf': { bytes: [..] } } }); entries() geeft ook de submappen (kind 'directory');
// write() neemt behalve tekst ook een Blob, File, ArrayBuffer of getypte reeks (opgeslagen als { bytes: [..] });
// removeEntry(naam, { recursive }) haalt ook een map weg (een niet-lege map alleen met recursive);
// window.__map.inMap('notities/482828') geeft de bestanden van die submap ({ naam: inhoud }) of null.
// Stap 0 van het plan voor de gegevenslaag: uitbreidingen die allemaal uit staan tot een test ze aanzet, zodat de bestaande
// browsertests er niets van merken. Een pad loopt vanaf de gekozen map, met '/': 'werkdruk.md', 'notities/ONB-001.md'.
// - window.__nepHaak = async function (moment, pad) {…}: wordt afgewacht op de momenten getFileHandle, getFile, lees (text en
//   arrayBuffer), createWritable, write, close, removeEntry en entries (elke stap van het doorlopen). Gooit de haak een fout,
//   dan mislukt die handeling; de haak kan ook zetVanBuiten aanroepen of een belofte teruggeven die de test later vrijgeeft.
// - window.__nepLog = []: elke handeling komt erin als { moment, pad }, op dezelfde momenten.
// - window.__nepAfkap = { pad: n }: close slaagt, maar er komen maar n tekens (of bytes) in het bestand.
// - window.__nepTijdPerPad = true: de wijzigingstijd per pad in plaats van per naam (anders delen a.md in twee mappen één tijd).
// Gelijkgetrokken met de browser (25 november 2026, backlog C; nagemeten in Chromium 158 met de echte API op de eigen
// opslag van de browser, navigator.storage.getDirectory, die dezelfde handvatten en foutsoorten heeft):
// - getFileHandle op een naam die een map is, en getDirectoryHandle op een naam die een bestand is: TypeMismatchError, ook met
//   create: true (tot nu NotFoundError, of met create een bestand en een map met dezelfde naam naast elkaar).
// - Een naam '', '.', '..' of met '/' of '\' geeft TypeError (getFileHandle, getDirectoryHandle, removeEntry).
// - Handvatten werken op het pad, zoals in de browser: is de map (of een map erboven) weggehaald, dan geeft elk gebruik van een
//   handvat daarin NotFoundError (getFile, createWritable, getFileHandle, getDirectoryHandle, removeEntry, entries); wordt
//   de map opnieuw gemaakt, dan werkt het oude handvat weer.
// - Een File van getFile is een momentopname: is het bestand daarna gewijzigd (geschreven, zetVanBuiten), dan geeft text() of
//   arrayBuffer() NotReadableError; is het weggehaald, NotFoundError (tot nu kwam de oude inhoud).
// - Schrijven werkt op bytes, zoals in de browser: seek telt bytes (tot nu tekens), write overschrijft vanaf de positie zonder
//   de rest af te kappen, seek voorbij het einde vult met nullen, tekst en bytes in één writable komen na elkaar in het
//   bestand, en achteraan bijschrijven in een bestand dat geen UTF-8 is laat de bytes staan (tot nu werd het bestand eerst
//   als UTF-8 gelezen: elke ongeldige byte werd stil een vervangteken). Het bestand blijft als tekst opgeslagen zolang er
//   alleen tekst in is geschreven en het geldige UTF-8 is, anders als { bytes }.
// - resolve(handvat) geeft het pad vanaf deze map (['notities', 'a.md'], [] voor de map zelf), en null voor een handvat
//   buiten deze map of dat niet uit deze nagebootste map komt (tot nu altijd ['x']); isSameEntry vergelijkt soort en pad.
// - Niet nagebootst, wel bekend (aan te zetten): window.__nepHoofdletters = true: hoofdletters maken bij het zoeken geen
//   verschil, zoals op Windows (NTFS) en macOS (APFS); het bestand houdt de naam waaronder het is gemaakt. Standaard uit:
//   de opslag van de browser zelf, en Linux, kennen wel verschil. window.__nepSwap = true: zolang een writable open is,
//   staat er naast het bestand een '<naam>.crswap' (Chromium schrijft eerst daarin); standaard uit.
// - Ongewijzigd en gelijk aan de browser: removeEntry van een niet-lege map zonder recursive (InvalidModificationError), van
//   iets dat niet bestaat (NotFoundError), van een bestand met recursive (gelukt); createWritable op een handvat van een
//   weggehaald bestand maakt het bestand bij close opnieuw; de volgorde van entries ligt in de browser niet vast.
const NEPMAP = `window.__maakNepMap = function (bestanden, mappen) {
  window.__geschreven = [];
  let klok = 1000; const tijden = {}, versies = {};
  const eigen = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  function fout(naam) { return new DOMException(naam, naam); }
  function padVan(mapPad, n) { return mapPad ? mapPad + '/' + n : n; }
  function tijdSleutel(n, mapPad) { return window.__nepTijdPerPad ? padVan(mapPad, n) : n; }
  // het logboek is synchroon; alleen met een haak wordt er gewacht (zonder haak verandert de volgorde van de beloften niet)
  function log(moment, pad) { if (Array.isArray(window.__nepLog)) window.__nepLog.push({ moment: moment, pad: pad }); }
  async function haak(moment, pad) { if (typeof window.__nepHaak === 'function') await window.__nepHaak(moment, pad); }
  // submappen per map: de bestanden van een map (bak) -> { naam: de bestanden van de submap }
  const subs = new Map();
  function subVan(bak) { if (!subs.has(bak)) subs.set(bak, {}); return subs.get(bak); }
  mappen = mappen || {};
  Object.keys(mappen).filter(function (k) { return k.indexOf('/') > 0; }).forEach(function (k) {
    const delen = k.split('/'), inhoud = mappen[k]; let sub = mappen;
    delete mappen[k];
    delen.forEach(function (d, i) { if (i === delen.length - 1) sub[d] = inhoud; else { if (!sub[d]) sub[d] = {}; sub = subVan(sub[d]); } });
  });
  subs.set(bestanden, mappen);
  // de sleutel waaronder een naam in o staat (met __nepHoofdletters: zonder verschil in hoofdletters)
  function sleutel(o, n) {
    if (eigen(o, n) || !window.__nepHoofdletters) return n;
    const l = String(n).toLowerCase();
    return Object.keys(o).find(function (k) { return k.toLowerCase() === l; }) || n;
  }
  function gelijkPad(a, b) { return window.__nepHoofdletters ? a.toLowerCase() === b.toLowerCase() : a === b; }
  function geldig(n, wat) {
    if (typeof n !== 'string' || n === '' || n === '.' || n === '..' || /[\\\\/]/.test(n)) throw new TypeError("Failed to execute '" + wat + "' on 'FileSystemDirectoryHandle': Name is not allowed.");
  }
  // de bestanden van de map op dit pad (delen vanaf de gekozen map); NotFoundError als die map (of een map erboven) weg is
  function bakVan(delen) {
    let b = bestanden;
    for (let i = 0; i < delen.length; i++) { const s = subVan(b), k = sleutel(s, delen[i]); if (!eigen(s, k)) throw fout('NotFoundError'); b = s[k]; }
    return b;
  }
  function bakOfNull(delen) { try { return bakVan(delen); } catch (e) { return null; } }
  // handvat -> { soort, delen } (het pad vanaf de gekozen map), voor resolve en isSameEntry
  const herkomst = new WeakMap();
  const enc = new TextEncoder();
  function bytesVan(t) { return typeof t === 'string' ? Array.from(enc.encode(t)) : Array.from(t.bytes); }
  function bestand(naam, mapDelen) {
    const mapPad = mapDelen.join('/'), pad = padVan(mapPad, naam), ts = tijdSleutel(naam, mapPad);
    const h = {
      kind: 'file', name: naam,
      getFile: async function () {
        log('getFile', pad); await haak('getFile', pad);
        const bak = bakVan(mapDelen), k = sleutel(bak, naam);
        if (bak[k] === 'ONLEESBAAR') throw fout('NotReadableError');
        if (!eigen(bak, k)) throw fout('NotFoundError');
        const t = bak[k], lm = tijden[ts] || 1000, vk = padVan(mapPad, k), v = versies[vk] || 0;
        // de browser leest met text() altijd UTF-8 en maakt van onleesbare bytes stil een vervangteken
        // v289: size in bytes (UTF-8), zoals in de browser; tot v288 het aantal tekens van een tekst (verschilt bij é, ·, emoji)
        const bytes = typeof t === 'string' ? enc.encode(t) : new Uint8Array(t.bytes);
        // een momentopname: is het bestand intussen gewijzigd, dan NotReadableError; weggehaald: NotFoundError (zoals Chromium)
        const nogZo = function () {
          const b2 = bakOfNull(mapDelen);
          if (!b2 || !eigen(b2, sleutel(b2, naam))) throw fout('NotFoundError');
          if ((versies[vk] || 0) !== v) throw fout('NotReadableError');
        };
        return { name: naam, size: bytes.length, lastModified: lm,
          text: async function () { log('lees', pad); await haak('lees', pad); if (t === 'BEZET') throw fout('NotReadableError'); nogZo(); return new TextDecoder().decode(bytes); },
          arrayBuffer: async function () { log('lees', pad); await haak('lees', pad); if (t === 'BEZET') throw fout('NotReadableError'); nogZo(); return bytes.slice().buffer; } };
      },
      createWritable: async function (o) {
        log('createWritable', pad); await haak('createWritable', pad);
        const bak0 = bakVan(mapDelen), k0 = sleutel(bak0, naam), oud = eigen(bak0, k0) ? bak0[k0] : '';
        const houd = !!(o && o.keepExistingData);
        // tekst: alleen tekst geschreven en het bestand was tekst (of begon leeg); anders worden het bytes
        let buf = houd ? bytesVan(oud) : [], pos = 0, tekst = !houd || typeof oud === 'string';
        if (window.__nepSwap) bak0[k0 + '.crswap'] = houd ? oud : '';
        return { seek: async function (p) { pos = p; },
          write: async function (t) {
            log('write', pad); await haak('write', pad);
            let b;
            if (typeof t === 'string') b = enc.encode(t);
            else { tekst = false; b = t && typeof t.arrayBuffer === 'function' ? new Uint8Array(await t.arrayBuffer()) : ArrayBuffer.isView(t) ? new Uint8Array(t.buffer, t.byteOffset, t.byteLength) : new Uint8Array(t); }
            while (buf.length < pos) buf.push(0);
            for (let i = 0; i < b.length; i++) buf[pos + i] = b[i];
            pos += b.length;
          },
          abort: async function () { if (window.__nepSwap) { const b = bakOfNull(mapDelen); if (b) delete b[k0 + '.crswap']; } },
          close: async function () {
            log('close', pad); await haak('close', pad);
            if (window.__schrijfFout && window.__schrijfFout[naam]) throw fout('NotAllowedError');
            const bak = bakVan(mapDelen), k = sleutel(bak, naam);
            if (window.__nepSwap) delete bak[k0 + '.crswap'];
            let waarde = { bytes: buf };
            if (tekst) { try { waarde = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(buf)); } catch (e) { waarde = { bytes: buf }; } }
            const afkap = window.__nepAfkap && Object.prototype.hasOwnProperty.call(window.__nepAfkap, pad) ? window.__nepAfkap[pad] : -1;
            if (afkap >= 0) { if (typeof waarde === 'string') waarde = waarde.slice(0, afkap); else waarde = { bytes: waarde.bytes.slice(0, afkap) }; }
            bak[k] = waarde; tijden[ts] = ++klok; versies[padVan(mapPad, k)] = (versies[padVan(mapPad, k)] || 0) + 1; window.__geschreven.push(naam);
          } };
      },
      isSameEntry: async function (ander) { const a = herkomst.get(ander); return !!a && a.soort === 'file' && gelijkPad(a.delen.join('/'), pad); },
      queryPermission: async function () { return 'granted'; }, requestPermission: async function () { return 'granted'; }
    };
    herkomst.set(h, { soort: 'file', delen: mapDelen.concat([naam]) });
    return h;
  }
  function map(naam, mapDelen) {
    const mapPad = mapDelen.join('/');
    const h = {
      kind: 'directory', name: naam,
      queryPermission: async function () { return 'granted'; }, requestPermission: async function () { return 'granted'; },
      getFileHandle: async function (n, o) {
        geldig(n, 'getFileHandle');
        log('getFileHandle', padVan(mapPad, n)); await haak('getFileHandle', padVan(mapPad, n));
        const bak = bakVan(mapDelen), sub = subVan(bak);
        if (eigen(sub, sleutel(sub, n))) throw fout('TypeMismatchError');
        if (!eigen(bak, sleutel(bak, n))) { if (o && o.create) bak[n] = ''; else throw fout('NotFoundError'); }
        return bestand(n, mapDelen);
      },
      getDirectoryHandle: async function (n, o) {
        geldig(n, 'getDirectoryHandle');
        const bak = bakVan(mapDelen), sub = subVan(bak);
        if (eigen(bak, sleutel(bak, n))) throw fout('TypeMismatchError');
        if (!eigen(sub, sleutel(sub, n))) { if (o && o.create) sub[n] = {}; else throw fout('NotFoundError'); }
        return map(n, mapDelen.concat([n]));
      },
      removeEntry: async function (n, o) {
        geldig(n, 'removeEntry');
        log('removeEntry', padVan(mapPad, n)); await haak('removeEntry', padVan(mapPad, n));
        const bak = bakVan(mapDelen), sub = subVan(bak), kb = sleutel(bak, n), ks = sleutel(sub, n);
        if (!eigen(bak, kb) && !eigen(sub, ks)) throw fout('NotFoundError');
        if (window.__verwijderFout && window.__verwijderFout[n]) throw fout('NotAllowedError');
        if (eigen(bak, kb)) { delete bak[kb]; versies[padVan(mapPad, kb)] = (versies[padVan(mapPad, kb)] || 0) + 1; return; }
        if (!(o && o.recursive) && (Object.keys(sub[ks]).length || Object.keys(subVan(sub[ks])).length)) throw fout('InvalidModificationError');
        subs.delete(sub[ks]); delete sub[ks];
      },
      resolve: async function (ander) {
        const a = herkomst.get(ander);
        if (!a || a.delen.length < mapDelen.length) return null;
        for (let i = 0; i < mapDelen.length; i++) if (!gelijkPad(a.delen[i], mapDelen[i])) return null;
        return a.delen.slice(mapDelen.length);
      },
      isSameEntry: async function (ander) { const a = herkomst.get(ander); return !!a && a.soort === 'directory' && gelijkPad(a.delen.join('/'), mapPad); },
      entries: function () {
        let lijst = null, i = 0;
        const it = { next: async function () {
          log('entries', mapPad); await haak('entries', mapPad);
          if (window.__mapOnleesbaar && window.__mapOnleesbaar[naam]) throw fout('NotReadableError');
          if (!lijst) { const bak = bakVan(mapDelen), sub = subVan(bak); lijst = Object.keys(bak).map(function (n) { return [n, bestand(n, mapDelen)]; }).concat(Object.keys(sub).map(function (n) { return [n, map(n, mapDelen.concat([n]))]; })); }
          return i < lijst.length ? { done: false, value: lijst[i++] } : { done: true };
        } };
        it[Symbol.asyncIterator] = function () { return it; };
        return it;
      },
      get bestanden() { return bakOfNull(mapDelen); },
      get mappen() { const b = bakOfNull(mapDelen); return b ? subVan(b) : null; },
      inMap: function (pad) { let s = subVan(bakVan(mapDelen)), b = null; String(pad).split('/').forEach(function (d) { b = s && s[d] ? s[d] : null; s = b ? subVan(b) : null; }); return b; },
      zetVanBuiten: function (n, t, tijd) { const k = tijdSleutel(n, mapPad), bak = bakVan(mapDelen); bak[sleutel(bak, n)] = t; tijden[k] = ++klok; if (tijd) tijden[k] = tijd; const p = padVan(mapPad, sleutel(bak, n)); versies[p] = (versies[p] || 0) + 1; }
    };
    herkomst.set(h, { soort: 'directory', delen: mapDelen });
    return h;
  }
  return map('testmap', []);
};`;
// De pagina bepaalt bij het laden of de browser showDirectoryPicker kent. Daarom wordt de nep-map vóór het laden
// klaargezet, de pagina opnieuw geladen en de map gekozen met de knop Map kiezen, zoals een gebruiker dat doet.
// opties.mapOnleesbaar: namen van mappen die al bij het openen niet te doorlopen zijn (zie window.__mapOnleesbaar);
// staat 'testmap' (de gekozen map zelf) erbij, dan wacht de test zelf op wat de pagina dan laat zien.
// Staat er na het openen een vraag (bijvoorbeeld over een reservekopie), dan handelt de test die zelf af.
async function openMetNepMap(p, bestanden, mappen, opties) {
  const onleesbaar = {}; ((opties && opties.mapOnleesbaar) || []).forEach(function (n) { onleesbaar[n] = true; });
  await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: NEPMAP + `
    window.__mapOnleesbaar = ${JSON.stringify(onleesbaar)};
    window.__map = window.__maakNepMap(${JSON.stringify(bestanden || {})}, ${JSON.stringify(mappen || {})});
    window.showDirectoryPicker = async function () { return window.__map; };` });
  await p.evalJs('window.__oudePagina = true; 0');
  await p.cdp('Page.reload', {});
  await p.wachtTot("!window.__oudePagina && !!window.__map && document.readyState === 'complete' && !!(window.TIMELINE && window.TIMELINE.tijdlijn)", 20000);
  await p.evalJs(`document.querySelector('#start [data-act="map-kies"]').click(); 0`);
  if (!onleesbaar.testmap) await p.wachtTot("document.body.dataset.map === 'schrijven'");
}

// De pagina opnieuw laden met een showDirectoryPicker die de gebruiker annuleert (aan), of juist zonder (uit: de pagina
// werkt dan zonder map, met losse bestanden). Zo hangt een test niet af van welke browser er op de computer staat.
// Met aan telt window.__gevraagd hoe vaak de kiezer is gevraagd.
async function herlaadMetKiezer(p, aan) {
  await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: aan
    ? 'window.showDirectoryPicker = async function () { window.__gevraagd = (window.__gevraagd || 0) + 1; throw new DOMException("geannuleerd", "AbortError"); };'
    : 'Object.defineProperty(window, "showDirectoryPicker", { value: undefined, configurable: true, writable: true });' });
  await p.evalJs('window.__oudePagina = true; 0');
  await p.cdp('Page.reload', {});
  await p.wachtTot("!window.__oudePagina && document.readyState === 'complete' && !!(window.TIMELINE && window.TIMELINE.tijdlijn)", 20000);
}

// Eén vaste reeks handelingen op de nagebootste map, via de gegevenslaag van de pagina (TIMELINE.gegevens). Draait
// ongewijzigd in Node (kernMetMap, tests/gegevens.test.js) en in de browser (tests/tijdlijn.browser.test.js); beide moeten
// precies dezelfde uitkomst geven, en die ligt vast in tests/gouden/gegevensreeks.json. De functie gebruikt niets van buiten
// zichzelf, want in de browser gaat ze als tekst naar binnen (nepReeks.toString()).
// maak(bestanden, mappen) maakt de map (window.__maakNepMap); win is window (in Node: de vm-omgeving).
async function nepReeks(maak, TIMELINE, win) {
  const uit = [];
  const kopie = function (x) { return x === undefined ? null : JSON.parse(JSON.stringify(x)); };
  const stap = async function (naam, f) {
    try { uit.push([naam, kopie(await f())]); } catch (e) { uit.push([naam, 'fout: ' + (e && e.name)]); }
  };
  const LF = '# LF\n\n| Taak | Begin | Einde |\n| --- | --- | --- |\n| A | 2027-01 | 2027-03 |\n';
  const GROOT = '# Groot\n\n' + new Array(31).join('| Taak | 2027-01 | 2027-02 | gepland | | |\n');
  const map = maak({
    'lf.md': LF, 'crlf.md': '# CRLF\r\n\r\nvrije tekst\r\n', 'bom.md': '\uFEFF# BOM\n', 'leeg.md': '', 'groot.md': GROOT, 'emoji.md': 'Café 😀 ë\n',
    'ansi.md': { bytes: [0x43, 0x61, 0x66, 0xE9, 0x0A] }, 'utf16.md': { bytes: [0xFF, 0xFE, 0x61, 0x00, 0x0A, 0x00] },
    'bezet.md': 'BEZET', 'onleesbaar.md': 'ONLEESBAAR', 'lf.md.concept': 'niet opgeslagen\n', 'notitie.txt': 'geen project\n'
  }, { archief: { 'oud.md': '# Oud\n' } });
  const laag = TIMELINE.gegevens.open(map);

  await stap('lijst', function () { return laag.lijst(); });
  for (const n of ['lf.md', 'crlf.md', 'bom.md', 'leeg.md', 'emoji.md', 'ansi.md', 'utf16.md', 'bezet.md', 'onleesbaar.md', 'bestaat-niet.md', 'archief']) {
    await stap('lees ' + n, function () { return laag.lees(n); });
  }
  // schrijven: nieuw, ongewijzigd, met de juiste basis; regeleinden en een BOM blijven
  await stap('schrijf nieuw', function () { return laag.schrijf('nieuw.md', '# Nieuw\n', { basis: null }); });
  await stap('zonder basis op een bestaand bestand: conflict', function () { return laag.schrijf('lf.md', 'x\n', {}); });
  await stap('dezelfde tekst: ongewijzigd, ook met een verkeerde basis', function () { return laag.schrijf('nieuw.md', '# Nieuw\n', { basis: 'iets anders' }); });
  await stap('met de juiste basis', function () { return laag.schrijf('nieuw.md', '# Nieuw\n\ntekst\n', { basis: '# Nieuw\n' }); });
  await stap('CRLF blijft', async function () { await laag.schrijf('crlf.md', '# CRLF\r\n\r\nvrije tekst\r\nmeer\r\n', { basis: '# CRLF\r\n\r\nvrije tekst\r\n' }); return laag.lees('crlf.md'); });
  await stap('BOM blijft', async function () { await laag.schrijf('bom.md', '\uFEFF# BOM\n\nx\n', { basis: '\uFEFF# BOM\n' }); return laag.lees('bom.md'); });
  await stap('een leeg bestand vullen', function () { return laag.schrijf('leeg.md', '# Leeg\n', { basis: '' }); });
  // van buitenaf gewijzigd of verwijderd: nooit stil overschrijven
  await stap('van buitenaf gewijzigd: conflict', function () { map.zetVanBuiten('lf.md', 'buiten\n'); return laag.schrijf('lf.md', 'mijn\n', { basis: LF }); });
  await stap('na het conflict staat de versie van buiten er nog', function () { return laag.lees('lf.md'); });
  await stap('met wat er nu staat als basis', function () { return laag.schrijf('lf.md', 'mijn\n', { basis: 'buiten\n' }); });
  await stap('van buitenaf verwijderd: conflict met null', async function () { await map.removeEntry('emoji.md'); return laag.schrijf('emoji.md', 'x\n', { basis: 'Café 😀 ë\n' }); });
  // de rem op leegmaken
  await stap('leegmaken: geweigerd', function () { return laag.schrijf('groot.md', '', { basis: GROOT }); });
  await stap('bijna leegmaken: geweigerd', function () { return laag.schrijf('groot.md', '# Groot\n', { basis: GROOT }); });
  await stap('bijna leegmaken met magLeeg', function () { return laag.schrijf('groot.md', '# Groot\n', { basis: GROOT, magLeeg: true }); });
  // een leesfout is geen leeg bestand: wat niet te lezen is, wordt niet overschreven
  await stap('onleesbaar niet overschrijven', function () { return laag.schrijf('onleesbaar.md', 'x\n', { basis: null }); });
  await stap('bezet niet overschrijven', function () { return laag.schrijf('bezet.md', 'x\n', { basis: '' }); });
  await stap('geen UTF-8 niet overschrijven', function () { return laag.schrijf('ansi.md', 'x\n', { eigen: true }); });
  await stap('geen UTF-8 staat er nog', function () { return map.bestanden['ansi.md']; });
  // schrijffouten
  await stap('schrijffout', async function () { win.__schrijfFout = { 'nieuw.md': true }; try { return await laag.schrijf('nieuw.md', 'weg\n', { basis: '# Nieuw\n\ntekst\n' }); } finally { win.__schrijfFout = {}; } });
  await stap('na de schrijffout ongewijzigd', function () { return laag.lees('nieuw.md'); });
  await stap('schrijffout bij een nieuw bestand', async function () { win.__schrijfFout = { 'vers.md': true }; try { return await laag.schrijf('vers.md', 'x\n', { basis: null }); } finally { win.__schrijfFout = {}; } });
  await stap('er blijft geen leeg bestand achter', function () { return laag.lees('vers.md'); });
  // teruglezen en vergelijken: __nepAfkap laat close slagen met te weinig tekens; de haak zet dat na n keer sluiten uit
  const afkap = async function (aantal, tekst) {
    let n = 0;
    win.__nepAfkap = { 'nieuw.md': 3 };
    win.__nepHaak = async function (moment, pad) { if (moment === 'close' && pad === 'nieuw.md' && ++n === aantal) win.__nepAfkap = undefined; };
    try { return [await laag.schrijf('nieuw.md', tekst, { basis: '# Nieuw\n\ntekst\n' }), await laag.lees('nieuw.md')]; } finally { win.__nepAfkap = undefined; win.__nepHaak = undefined; }
  };
  await stap('afgekapt, twee keer: de oude inhoud terug', function () { return afkap(3, 'afgekapt\n'); });
  await stap('afgekapt, blijvend: niet hersteld', function () { return afkap(99, 'afgekapt\n'); });
  await stap('herstel na het afkappen', function () { return laag.schrijf('nieuw.md', '# Nieuw\n\ntekst\n', { eigen: true }); });
  await stap('afgekapt, één keer: de tweede poging slaagt', function () { return afkap(2, 'tweede poging\n'); });
  // hulpbestanden van de pagina zelf, en verwijderen
  await stap('eigen: zonder vergelijking', function () { return laag.schrijf('lf.md.concept', 'concept 2\n', { eigen: true }); });
  await stap('verwijder met een verkeerde basis: conflict', function () { return laag.verwijder('notitie.txt', { basis: 'anders' }); });
  await stap('verwijder met de juiste basis', function () { return laag.verwijder('notitie.txt', { basis: 'geen project\n' }); });
  await stap('verwijder wat niet bestaat', function () { return laag.verwijder('notitie.txt', { basis: 'geen project\n' }); });
  await stap('verwijder eigen', function () { return laag.verwijder('lf.md.concept', { eigen: true }); });
  await stap('verwijderfout', async function () { win.__verwijderFout = { 'leeg.md': true }; try { return await laag.verwijder('leeg.md', { basis: '# Leeg\n' }); } finally { win.__verwijderFout = {}; } });
  await stap('verwijder onleesbaar: niet', function () { return laag.verwijder('onleesbaar.md', { eigen: true }); });
  // om de beurt per bestand: de tweede ziet wat de eerste schreef
  await stap('om de beurt', function () { return Promise.all([laag.schrijf('rij.md', 'een\n', { basis: null }), laag.schrijf('rij.md', 'twee\n', { basis: null }), laag.lees('rij.md')]); });
  await stap('logboek van één schrijfactie', async function () { win.__nepLog = []; try { await laag.schrijf('log.md', 'x\n', { basis: null }); return win.__nepLog; } finally { win.__nepLog = undefined; } });
  // alleen lezen, en een map die niet te doorlopen is
  await stap('alleen lezen', async function () { const lees = TIMELINE.gegevens.open(map, { alleenLezen: true }); return [await lees.schrijf('rij.md', 'x\n', { basis: 'een\n' }), await lees.verwijder('rij.md', { eigen: true }), await lees.lees('rij.md')]; });
  await stap('map niet te doorlopen', async function () { win.__mapOnleesbaar = { testmap: true }; try { return await laag.lijst(); } finally { win.__mapOnleesbaar = {}; } });
  await stap('lijst aan het eind', function () { return laag.lijst(); });
  // hernoemen (v15): als één geheel, nooit over een bestaand bestand heen, en met terugzetten als een stap mislukt
  await stap('hernoem', async function () { await laag.schrijf('naam.md', 'naam\n', { basis: null }); return [await laag.hernoem('naam.md', 'naam.md.verwijderd', { basis: 'naam\n' }), await laag.lees('naam.md'), await laag.lees('naam.md.verwijderd')]; });
  await stap('hernoem met een verkeerde basis: conflict', function () { return laag.hernoem('log.md', 'log2.md', { basis: 'anders\n' }); });
  await stap('hernoem wat niet bestaat: conflict met null', function () { return laag.hernoem('naam.md', 'naam2.md', { basis: 'naam\n' }); });
  await stap('hernoem naar een naam die bestaat: geweigerd', function () { return laag.hernoem('log.md', 'lf.md', { basis: 'x\n' }); });
  await stap('hernoem naar dezelfde naam: geweigerd', function () { return laag.hernoem('log.md', 'LOG.md', { basis: 'x\n' }); });
  await stap('hernoem onleesbaar: niet', function () { return laag.hernoem('onleesbaar.md', 'leesbaar.md', { basis: '' }); });
  await stap('hernoem: het oude bestand is niet weg te halen', async function () { win.__verwijderFout = { 'log.md': true }; try { return [await laag.hernoem('log.md', 'log2.md', { basis: 'x\n' }), await laag.lees('log.md'), await laag.lees('log2.md')]; } finally { win.__verwijderFout = {}; } });
  await stap('hernoem: de kopie is niet te schrijven', async function () { win.__schrijfFout = { 'log2.md': true }; try { return [await laag.hernoem('log.md', 'log2.md', { basis: 'x\n' }), await laag.lees('log.md'), await laag.lees('log2.md')]; } finally { win.__schrijfFout = {}; } });
  await stap('hernoem alleen lezen: geweigerd', function () { return TIMELINE.gegevens.open(map, { alleenLezen: true }).hernoem('log.md', 'log2.md', { basis: 'x\n' }); });

  const sorteer = function (o) { return Object.keys(o).sort().reduce(function (u, k) { u[k] = o[k]; return u; }, {}); };
  return { stappen: uit, bestanden: sorteer(kopie(map.bestanden)), geschreven: kopie(win.__geschreven) };
}
module.exports = { NEPMAP: NEPMAP, openMetNepMap: openMetNepMap, herlaadMetKiezer: herlaadMetKiezer, nepReeks: nepReeks };
