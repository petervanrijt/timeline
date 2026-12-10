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
// De pagina bepaalt bij het laden of de browser showDirectoryPicker kent (zonder venster niet). Daarom wordt de nep-map
// vóór het laden klaargezet, de pagina opnieuw geladen en de map gekozen.
// opties.mapOnleesbaar: namen van mappen die al bij het openen niet te doorlopen zijn (zie window.__mapOnleesbaar).
async function openMetNepMap(p, bestanden, mappen, opties) {
  const onleesbaar = {}; ((opties && opties.mapOnleesbaar) || []).forEach(function (n) { onleesbaar[n] = true; });
  await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: NEPMAP + `
    window.__mapOnleesbaar = ${JSON.stringify(onleesbaar)};
    window.__map = window.__maakNepMap(${JSON.stringify(bestanden)}, ${JSON.stringify(mappen || {})});
    window.showDirectoryPicker = async function () { return window.__map; };` });
  await p.cdp('Page.reload', {}); await p.wacht(1500);
  await p.evalJs(`WIB.document.kiesMap(); 0`);
  // v231: ontbreken werkdruk.md of instellingen.md, dan vraagt de pagina eerst of ze die mag aanmaken.
  // opties.antwoord: 'ja' (aanmaken), 'anders' (andere map kiezen) of 'nee' (annuleren); zonder antwoord blijft de vraag staan.
  if (opties && opties.antwoord) {
    for (let i = 0; i < 30 && !(await p.evalJs(`!document.getElementById('vraag').hidden`)); i++) await p.wacht(100);
    await p.evalJs(`document.getElementById('vraag-${({ ja: 'ja', anders: 'anders', nee: 'nee' })[opties.antwoord]}').click(); 0`);
  }
  await p.wacht(1200);
}
// Stap 0 van het plan voor de gegevenslaag: één vaste reeks handelingen op de nagebootste map, met de gedeelde functies
// van de pagina (WIB.hulp.leesBestand, tekstVan, schrijf). Draait ongewijzigd in Node (kernMetMap, tests/gegevens.test.js)
// en in de browser (tests/gegevensacties.browser.test.js); beide moeten precies dezelfde uitkomst geven. De functie gebruikt
// niets van buiten zichzelf, want in de browser gaat ze als tekst naar binnen (nepReeks.toString()).
// maak(bestanden, mappen) maakt de map (window.__maakNepMap); win is window (in Node: de vm-omgeving).
async function nepReeks(maak, WIB, win) {
  const uit = [];
  const stap = async function (naam, f) {
    try { const r = await f(); uit.push([naam, r === undefined ? null : r]); } catch (e) { uit.push([naam, 'fout: ' + (e && e.name)]); }
  };
  const lees = async function (dir, n) { const r = await WIB.hulp.leesBestand(dir, n); return r ? { tekst: r.tekst, lm: r.lm } : null; };
  const kopie = function (x) { return JSON.parse(JSON.stringify(x)); };
  const map = maak({
    'lf.md': 'a\nb\n', 'crlf.md': 'a\r\nb\r\n', 'gemengd.md': 'a\r\nb\nc\r\n', 'bom.md': '﻿a\nb\n', 'losse-cr.md': 'a\rb\r\n',
    'tabs.md': '\ta\tb\n', 'zonder-eind.md': 'a\nb', 'leeg.md': '', 'emoji.md': 'Café 😀 ë\n',
    'ansi.md': { bytes: [0x43, 0x61, 0x66, 0xE9, 0x0A] }, 'utf16.md': { bytes: [0xFF, 0xFE, 0x61, 0x00, 0x0A, 0x00] },
    'bezet.md': 'BEZET', 'onleesbaar.md': 'ONLEESBAAR', 'a.md': 'boven'
  }, { notities: { 'a.md': 'onder', 'ONB-001.md': '# ONB-001\n' }, 'notities/ONB-001': { 'offerte.pdf': { bytes: [37, 80, 0, 255] } } });
  for (const n of ['lf.md', 'crlf.md', 'gemengd.md', 'bom.md', 'losse-cr.md', 'tabs.md', 'zonder-eind.md', 'leeg.md', 'emoji.md', 'ansi.md', 'utf16.md', 'bezet.md', 'onleesbaar.md', 'bestaat-niet.md']) {
    await stap('lees ' + n, function () { return lees(map, n); });
  }
  // schrijven: nieuw, vervangen, achteraan met en zonder voorvoegsel, bytes; de wijzigingstijd loopt op
  await stap('schrijf nieuw', async function () { const h = await map.getFileHandle('nieuw.md', { create: true }); const f = await WIB.hulp.schrijf(h, 'een\r\n'); return [f.lastModified, f.size]; });
  await stap('achteraan, voorvoegsel', async function () { const h = await map.getFileHandle('nieuw.md'); await WIB.hulp.schrijf(h, 'twee\n', { achteraan: true, voorvoegsel: '\n' }); return lees(map, 'nieuw.md'); });
  await stap('achteraan op leeg bestand: geen voorvoegsel', async function () { const h = await map.getFileHandle('leeg.md'); await WIB.hulp.schrijf(h, 'eerste\n', { achteraan: true, voorvoegsel: '\n' }); return lees(map, 'leeg.md'); });
  await stap('vervangen met BOM', async function () { const h = await map.getFileHandle('lf.md'); await WIB.hulp.schrijf(h, '﻿x\n'); return lees(map, 'lf.md'); });
  await stap('bytes schrijven', async function () { const h = await map.getFileHandle('b.bin', { create: true }); await WIB.hulp.schrijf(h, new win.Blob([new Uint8Array([1, 2, 255])])); return kopie(map.bestanden['b.bin']); });
  // fouten
  await stap('schrijffout', async function () { win.__schrijfFout = { 'crlf.md': true }; try { const h = await map.getFileHandle('crlf.md'); await WIB.hulp.schrijf(h, 'weg'); } finally { win.__schrijfFout = {}; } });
  await stap('na schrijffout ongewijzigd', function () { return lees(map, 'crlf.md'); });
  await stap('getFileHandle zonder create', function () { return map.getFileHandle('nee.md').then(function () { return 'gevonden'; }); });
  // van buitenaf
  await stap('zetVanBuiten', function () { map.zetVanBuiten('tabs.md', 'buiten\n'); return lees(map, 'tabs.md'); });
  await stap('zetVanBuiten met tijd', function () { map.zetVanBuiten('tabs.md', 'buiten 2\n', 5000000); return lees(map, 'tabs.md'); });
  // submappen
  await stap('submap lezen', async function () { const d = await map.getDirectoryHandle('notities'); return lees(d, 'a.md'); });
  await stap('dezelfde naam in twee mappen deelt standaard één tijd', async function () {
    const d = await map.getDirectoryHandle('notities'); await WIB.hulp.schrijf(await d.getFileHandle('a.md'), 'onder 2');
    return [(await lees(map, 'a.md')).lm === (await lees(d, 'a.md')).lm];
  });
  await stap('doorlopen', async function () { const d = await map.getDirectoryHandle('notities'); const it = d.entries(), r = []; for (;;) { const x = await it.next(); if (x.done) break; r.push([x.value[0], x.value[1].kind]); } return r; });
  await stap('map aanmaken en erin schrijven', async function () { const d = await map.getDirectoryHandle('nieuwe-map', { create: true }); await WIB.hulp.schrijf(await d.getFileHandle('x.md', { create: true }), 'x'); return kopie(map.inMap('nieuwe-map')); });
  await stap('niet-lege map weghalen zonder recursive', async function () { await map.removeEntry('nieuwe-map'); });
  await stap('niet-lege map weghalen met recursive', async function () { await map.removeEntry('nieuwe-map', { recursive: true }); return map.inMap('nieuwe-map'); });
  await stap('verwijderfout', async function () { win.__verwijderFout = { 'a.md': true }; try { await map.removeEntry('a.md'); } finally { win.__verwijderFout = {}; } });
  await stap('bestand weghalen', async function () { await map.removeEntry('a.md'); return lees(map, 'a.md'); });
  await stap('weghalen wat niet bestaat', async function () { await map.removeEntry('a.md'); });
  await stap('onleesbare map doorlopen', async function () { win.__mapOnleesbaar = { notities: true }; try { const d = await map.getDirectoryHandle('notities'); await d.entries().next(); } finally { win.__mapOnleesbaar = {}; } });
  // de uitbreidingen van stap 0
  await stap('logboek', async function () {
    win.__nepLog = [];
    try { await lees(map, 'emoji.md'); const d = await map.getDirectoryHandle('notities'); await WIB.hulp.schrijf(await d.getFileHandle('ONB-001.md'), 'n', { achteraan: true }); return kopie(win.__nepLog); } finally { win.__nepLog = undefined; }
  });
  await stap('afkap', async function () { win.__nepAfkap = { 'notities/ONB-001.md': 3 }; try { const d = await map.getDirectoryHandle('notities'); await WIB.hulp.schrijf(await d.getFileHandle('ONB-001.md'), '123456'); return lees(d, 'ONB-001.md'); } finally { win.__nepAfkap = undefined; } });
  await stap('haak gooit bij close', async function () { win.__nepHaak = async function (m, p) { if (m === 'close' && p === 'emoji.md') throw new win.DOMException('x', 'NoModificationAllowedError'); }; try { await WIB.hulp.schrijf(await map.getFileHandle('emoji.md'), 'weg'); } finally { win.__nepHaak = undefined; } });
  await stap('tijd per pad', async function () {
    win.__nepTijdPerPad = true;
    try { const d = await map.getDirectoryHandle('notities'); await WIB.hulp.schrijf(await map.getFileHandle('a.md', { create: true }), 'boven 2'); return [(await lees(map, 'a.md')).lm === (await lees(d, 'a.md')).lm]; } finally { win.__nepTijdPerPad = undefined; }
  });
  const sorteer = function (o) { return Object.keys(o).sort().reduce(function (u, k) { u[k] = o[k]; return u; }, {}); };
  return { stappen: uit, bestanden: sorteer(kopie(map.bestanden)), notities: sorteer(kopie(map.inMap('notities'))), bijlagen: kopie(map.inMap('notities/ONB-001')), geschreven: kopie(win.__geschreven) };
}
module.exports = { NEPMAP: NEPMAP, openMetNepMap: openMetNepMap, nepReeks: nepReeks };
