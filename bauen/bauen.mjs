// Baut aus dem Kern (quelle/kern.html) und der Schicht (quelle/v2-schicht.js)
// die zwei Programme: guthabenkasse-terminal.html und guthabenkasse-verkauf.html
import { readFileSync, writeFileSync } from 'node:fs';
const wurzel = new URL('../', import.meta.url).pathname;
const lies = p => readFileSync(wurzel + p, 'utf8');
const VERSION = '3.3.0';
const kern = lies('quelle/kern.html');
const schicht = lies('quelle/v2-schicht.js');

const css = `
#reiter-karten>.karte>.titel[data-akk]{cursor:pointer;-webkit-user-select:none;user-select:none}#reiter-karten>.karte>.titel[data-akk]:hover{background:rgba(30,92,62,.05)}.akkPfeil{margin-left:auto;font-size:18px;line-height:1;color:var(--tinteWeich);transition:transform .15s}.karte.zu>.titel .akkPfeil{transform:rotate(-90deg)}.karte.zu>.titel{border-bottom-color:transparent}.karte.zu>.inhalt{display:none}
#reiter-karten>.karte>.titel:focus-visible{outline:2px solid var(--watt);outline-offset:-2px}
.azKarte{border-radius:8px;padding:14px;text-align:center;background:#F7F0DC}.azKarte:empty{display:none}.azKarte.az-bereit{background:#E5EFE8}.azKarte.az-fertig{background:#D6EADB}.azKarte.az-nein{background:#F7E7E2}.azGross{font-family:'Newsreader',Georgia,serif;font-size:44px;line-height:1.1;margin:2px 0}.azNr{font-size:20px;font-weight:600}.azKnopf{width:100%;margin-top:10px;font-size:22px;padding:16px}
#reiter-auszahlung video{width:100%;max-height:46vh;border-radius:8px;background:#000}
.syncChip{display:inline-block;font-size:12px;padding:3px 9px;border-radius:99px;background:rgba(255,255,255,.12);color:#fff;white-space:nowrap;font-weight:600}
.syncChip.s-ok{background:#2f6b44}.syncChip.s-warte{background:#8a6a12}.syncChip.s-offline{background:#8a4a12}.syncChip.s-fehler{background:#9a2b22}.syncChip.s-aus{background:#555}.syncChip.s-ok,.syncChip.s-warte,.syncChip.s-offline,.syncChip.s-fehler,.syncChip.s-aus{color:#fff}
.s-ok{color:#1f6b3f}.s-warte{color:#8a6a12}.s-offline{color:#a0560f}.s-fehler{color:#9a2b22}
div.rolle{overflow-x:auto}table.tab{width:100%;border-collapse:collapse;font-size:13px}table.tab td,table.tab th{padding:5px 6px;border-bottom:1px solid var(--linieFein);text-align:left;vertical-align:top}table.tab td.n{text-align:right;white-space:nowrap}
.schmalKopf .syncChip{font-size:11px;padding:2px 7px}
.artikelRaster{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px}
.artikelRaster button{position:relative;min-height:58px;border:1px solid var(--messingRand);background:var(--messingHell);color:var(--tinte);border-radius:8px;font-size:14px;line-height:1.15;padding:6px 4px;cursor:pointer}
.artikelRaster button:active{transform:translateY(1px)}.artikelRaster button small{display:block;color:var(--messing);font-weight:600;margin-top:2px}
.artikelRaster .zahl{position:absolute;top:2px;right:4px;background:var(--messing);color:#fff;border-radius:9px;padding:0 6px;font-size:12px}
.warenkorb{margin-top:6px;font-size:14px;display:flex;gap:8px;align-items:center;justify-content:space-between}.warenkorb span{flex:1}
.ohneZiffern .tasten,.ohneZiffern .schnell{display:none}
.tGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.tTile{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;min-height:74px;padding:8px 10px;border:2px solid var(--linieFein);background:#fff;border-radius:10px;text-align:left;cursor:pointer;color:var(--tinte);font:inherit}
.tTile b{font-size:19px;line-height:1.1}.tTile span{font-size:13px;margin-top:3px;color:var(--muted)}
.tTile.bereit{border-color:var(--watt);background:var(--wattHell,#E7F0EA)}.tTile.bereit span{color:var(--watt);font-weight:700}
.tTile.wartet{border-color:var(--messingRand);background:var(--messingHell)}.tTile.frei{opacity:.55}
.tChips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.tChips button{padding:8px 13px;border:1px solid var(--messingRand);background:#fff;color:var(--messing);border-radius:8px;font-weight:700;cursor:pointer}.tChips button[aria-pressed=true]{background:var(--messing);color:#fff}
.tPos{display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--linieFein)}.tPos:last-child{border-bottom:0}.tPos.nein{opacity:.55}
.tStep{display:flex;align-items:center;gap:4px}.tStep button{width:38px;height:38px;border-radius:8px;border:1px solid var(--linie);background:#fff;font-size:20px;font-weight:700;cursor:pointer}.tStep b{min-width:24px;text-align:center;font-size:18px}
.tKopf{display:flex;align-items:baseline;gap:10px;margin:0 0 8px}.tKopf b{font-size:30px;line-height:1}
details.mehr{margin-top:14px}details.mehr>summary{cursor:pointer;font-weight:600;padding:8px 0}
@media print{#syncChip,#syncChip2{display:none}}
`;

function bau(modus) {
  let h = kern;
  const ersetze = (a, b, alle = false) => {
    if (!h.includes(a)) throw new Error('Anker fehlt (' + modus + '): ' + a.slice(0, 60));
    h = alle ? h.split(a).join(b) : h.replace(a, () => b);
  };
  const name = modus === 'terminal' ? 'Guthabenkasse Terminal' : 'Guthabenkasse Verkauf';
  ersetze('var VERSION = "0.12.0";', 'var VERSION = "' + VERSION + '";');
  ersetze('<title>Guthabenkasse · Fering Vereinsmanager</title>', '<title>' + name + ' · Fering Vereinsmanager</title>');
  ersetze('href="manifest.webmanifest"', 'href="manifest-' + modus + '.webmanifest"');
  ersetze('content="Guthabenkasse"', 'content="' + (modus === 'terminal' ? 'GK Terminal' : 'GK Verkauf') + '"');
  ersetze('qrSvg(kartenCode(nr))', 'qrSvg(qrText(nr))');
  // „Guthabenkarte“ nicht doppelt: ohne Anlass-Namen steht es nur einmal da
  ersetze("_t('<div class=\"art\">Guthabenkarte</div>')+", "(a.name?_t('<div class=\"art\">Guthabenkarte</div>'):\"\")+");
  ersetze('id="btnKartenDrucken">Karten drucken</button>', 'id="btnKartenDrucken">Vorschau der Karten</button>');
  ersetze('</style>\n</head>', css + '</style>\n</head>');
  // Statusanzeige in Kopf und schmaler Leiste
  ersetze('<span class="schmalFassung" id="schmalFassung"></span>', '<span class="schmalFassung" id="schmalFassung"></span><span class="syncChip" id="syncChip2"></span>');
  ersetze('<span class="version" id="version"></span>', '<span class="version" id="version"></span> <span class="syncChip" id="syncChip"></span>');
  ersetze('<div class="marke">Fering Vereinsmanager · Guthabenkasse', '<div class="marke">Fering Vereinsmanager · ' + (modus === 'terminal' ? 'Guthabenkasse Terminal' : 'Guthabenkasse Verkauf'));

  // Reiter
  if (modus === 'terminal') {
    ersetze('<button data-reiter="auf" aria-current="true">Aufbuchen</button>', '<button data-reiter="uebersicht">Start</button>\n    <button data-reiter="auf" aria-current="true">Aufbuchen</button>');
    ersetze('<button data-reiter="karten">Karten</button>', '<button data-reiter="auszahlung"><span class="lang">Auszahlung</span><span class="kurz">Auszahl.</span></button>\n    <button data-reiter="karten">Karten</button>');
    ersetze('<button data-reiter="einstellungen">', '<button data-reiter="verwaltung">Verwaltung</button>\n    <button data-reiter="einstellungen">');
    ersetze('<div class="karte"><div class="titel"><h2>Alle Karten</h2></div>', '<div class="karte"><div class="titel"><h2>Rückseite der Karten</h2></div><div class="inhalt">\n      <p class="muted" style="margin-top:0">Standard ist die Rückseite mit der Gebrauchsanleitung (Deutsch/Englisch), für jede Veranstaltung nutzbar. Wer will, wählt ein eigenes Bild (zum Beispiel mit dem Logo des Betriebs), achtmal auf A4 im selben Raster wie die Vorderseite. Gestaltet wird es mit der Schablone (Ordner <span class="mono">docs/kartenrueckseite</span>): 88 × 57 mm mit 1,5 mm Anschnitt, wichtiges mindestens 4 mm vom Rand.</p>\n      <div class="reihe umbruch"><label class="knopf" style="cursor:pointer">Bild wählen<input type="file" id="rBild" accept="image/*" class="hide"></label><button class="knopf" id="rWeg">Standard wiederherstellen</button></div>\n      <div id="rVorschau" style="margin:8px 0"></div>\n      <label style="display:flex;gap:8px;align-items:center;margin:6px 0;font-size:14px"><input type="checkbox" id="rAnschnitt" style="width:auto;height:auto" checked> Bild enthält 1,5 mm Anschnitt (88 × 57 mm)</label>\n      <label style="display:flex;gap:8px;align-items:center;margin:6px 0;font-size:14px"><input type="checkbox" id="rDreh" style="width:auto;height:auto"> Blatt steht auf dem Kopf (um 180° gedreht einlegen)</label>\n      <div class="reihe umbruch" style="align-items:flex-end"><label class="feld" style="width:110px"><span>Versatz X (mm)</span><input id="rX" class="mono" inputmode="decimal" value="0"></label><label class="feld" style="width:110px"><span>Versatz Y (mm)</span><input id="rY" class="mono" inputmode="decimal" value="0"></label><label class="feld" style="width:110px"><span>Blätter</span><input id="rBlaetter" class="mono" inputmode="numeric" value="1"></label></div>\n      <div class="reihe umbruch" style="margin-top:10px"><button class="knopf" id="rProbe">Passprobe drucken</button><button class="knopf voll" id="rDruck">Rückseite drucken</button></div>\n      <p class="muted">Ablauf: Erst die Vorderseiten drucken, dann dieselben Blätter in den Drucker zurücklegen und die Rückseite drucken (Wenden an der langen Kante). Die Passprobe zeigt vorab, ob die Linien genau auf den Rändern der Vorderseite liegen; Abweichung als Versatz eintragen (X nach rechts, Y nach unten).</p>\n    </div></div>\n\n  <div class="karte"><div class="titel"><h2>Bestehende Karten nochmal drucken</h2></div><div class="inhalt">\n      <p class="muted" style="margin-top:0">Von und Bis leer lassen: alle aktiven Karten. Die Karten behalten Nummer, Name und Prüfnummer; gesperrte und gelöschte werden nicht gedruckt.</p>\n      <div class="reihe umbruch" style="align-items:flex-end"><label class="feld" style="width:130px"><span>Von</span><input id="bVon" class="mono" placeholder="T0001" autocomplete="off" spellcheck="false"></label><label class="feld" style="width:130px"><span>Bis</span><input id="bBis" class="mono" placeholder="T0020" autocomplete="off" spellcheck="false"></label><button class="knopf voll" id="bDruck">Drucken</button></div>\n      <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:14px"><input type="checkbox" id="bGuth" style="width:auto;height:auto"> nur Karten mit Guthaben</label></div></div>\n\n  <div class="karte"><div class="titel"><h2>Alle Karten</h2></div>');
    ersetze('</main>', `<section id="reiter-uebersicht" class="hide"><div id="uebersichtInhalt"></div></section>
<section id="reiter-auszahlung" class="hide"><div class="karte"><div class="titel"><h2>Auszahlung am Ende</h2></div><div class="inhalt">
      <div id="azSumme"></div>
      <div class="bild" style="margin-top:10px"><video id="video3" class="hide" playsinline muted></video><div class="hinweis hide" id="kameraHinweis3"></div>
        <div class="kamerareihe"><button class="knopf" id="btnKamera3">Kamera</button></div></div>
      <div class="eingabe"><input id="azCode" placeholder="Nummer eintippen" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="knopf voll" id="azSuchen">Suchen</button></div>
      <div id="azKarte" style="margin-top:10px"></div>
      <div class="feldTitel" style="margin-top:16px">Karten mit Restguthaben</div>
      <input id="azFilter" placeholder="Nach Nummer oder Name filtern …" autocomplete="off" style="margin:6px 0 4px">
      <div class="verlauf" id="azListe"></div>
      <p class="muted">Ablauf: Karte scannen (oder Nummer tippen) → der Stand wird frisch abgeglichen → den großen Knopf antippen → den Betrag bar auszahlen. Ändert sich das Guthaben dazwischen, zeigt das Terminal den neuen Betrag und fragt noch einmal.</p>
    </div></div></section>
<section id="reiter-verwaltung" class="hide"><div id="verwaltungInhalt"></div></section>\n</main>`);
  } else {
    ersetze(/* nav */ '<button data-reiter="auf" aria-current="true">Aufbuchen</button>\n    <button data-reiter="ab">Abbuchen</button>\n    <button data-reiter="karten">Karten</button>',
      '<button data-reiter="ab" aria-current="true">Abbuchen</button>\n    <button data-reiter="tische">Tische</button>\n    <button data-reiter="meine">Abrechnung</button>');
    // Aufbuchen- und Karten-Bereiche gibt es hier nicht
    const a1 = h.indexOf('<!-- =========================== AUFBUCHEN');
    const a2 = h.indexOf('<!-- =========================== ABBUCHEN');
    h = h.slice(0, a1) + h.slice(a2);
    const k1 = h.indexOf('<!-- ============================ KARTEN');
    const k2 = h.indexOf('<section id="reiter-einstellungen"');
    h = h.slice(0, k1) + '<section id="reiter-meine" class="hide"><div class="karte"><div class="titel"><h2>Meine Abrechnung</h2></div><div class="inhalt" id="meineInhalt"></div></div></section>\n\n' + h.slice(k2);
    h = h.replace('id="reiter-ab" class="schirm breit phase-eingabe hide"', 'id="reiter-ab" class="schirm breit phase-eingabe"');
    // Einstellungen: Anlass und Neubeginn entfallen
    cutKarte('Anlass'); cutKarte('Sicherung und Neubeginn');
  }
  function cutKarte(titel) {
    const s = h.indexOf('<div class="karte"><div class="titel"><h2>' + titel + '</h2>');
    if (s < 0) throw new Error('Karte fehlt ' + titel);
    const e = h.indexOf('\n  <div class="karte"><div class="titel">', s + 10);
    const ende = e < 0 ? h.indexOf('</section>', s) : e;
    h = h.slice(0, s) + h.slice(ende);
  }

  // Einstellungen: Geräteeinstellungen reduzieren
  const rolle1 = h.indexOf('<div class="feldTitel" style="margin-top:14px">Wofür dieses Gerät da ist</div>');
  const rolle2 = h.indexOf('<div class="reihe" style="margin-top:14px">\n        <label class="feld" style="width:120px">');
  if (rolle1 < 0 || rolle2 < 0) throw new Error('Rollenblock nicht gefunden');
  h = h.slice(0, rolle1) + h.slice(rolle2);
  // "Weitere Einstellungen" einklappen: von Licht bis vor Trinkgeld
  if (modus === 'terminal') ersetze('<div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--linieFein)">\n        <div class="feldTitel">Betrieb auf Null setzen</div>',
    '<div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--linieFein)">\n        <div class="feldTitel">Abend abschließen</div>\n        <p class="muted" style="margin:0 0 10px">Die Abbuchungen des Abends werden archiviert, die Abrechnung beginnt neu. <b>Karten und Guthaben bleiben</b> (auch Minusstände), die Karten sind weiter gültig. Vorher kann die Abrechnung gedruckt oder per Mail gesendet werden.</p>\n        <button class="knopf" id="btnAbend">Abend abschließen</button>\n      </div>\n      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--linieFein)">\n        <div class="feldTitel">Neues Fest: Betrieb auf Null setzen</div>');
  ersetze('<div class="reihe" style="margin-top:14px">\n        <label class="feld grow"><span>Licht beim Scannen', '<details class="mehr"><summary>Weitere Geräteeinstellungen (Kamera, Licht, Ton, Vollbild)</summary>\n      <div class="reihe" style="margin-top:14px">\n        <label class="feld grow"><span>Kamera (zum Beispiel ein Handy als Webcam)</span><select id="kameraWahl"></select></label>\n      </div>\n      <div class="reihe umbruch" style="margin-top:8px"><button class="knopf" id="kameraSuchen" type="button">Kameras suchen</button></div>\n      <p class="muted" style="margin:6px 0 0" id="kameraInfo"></p>\n      <div class="reihe" style="margin-top:14px">\n        <label class="feld grow"><span>Licht beim Scannen');
  const t1 = h.indexOf('<div class="reihe" style="margin-top:14px">\n        <label class="feld grow"><span>Trinkgeld-Tasten nach dem Abbuchen');
  const t2 = h.indexOf('<div class="reihe" style="margin-top:14px">\n        <label class="feld grow"><span>Anschreiben: höchstens');
  const t3 = h.indexOf('<div class="reihe" style="margin-top:14px">\n        <label class="feld grow"><span>Trinkgeld-Tasten rechnen in');
  if (t1 < 0 || t2 < 0 || t3 < 0) throw new Error('Trinkgeldblock nicht gefunden');
  const neuTrink = '</details>\n      <div class="reihe" style="margin-top:14px">\n        <label class="feld grow"><span>Trinkgeld</span>\n          <div class="wahl" id="wahlTrinkModus"><button data-tm="aus">Aus</button><button data-tm="tasten">Tasten</button><button data-tm="beides">Tasten + Aufrunden</button></div></label>\n      </div>\n      ';
  h = h.slice(0, t1) + neuTrink + h.slice(t3); // Anschreiben-Zeile + Hinweis entfallen (jetzt unter Verwaltung → Erweitert)
  // Ablage: manuelle Bedienung in „Erweitert“
  ersetze('<div class="reihe" style="margin-top:10px">\n        <label class="feld grow"><span>Abgleich</span>', '<details class="mehr"><summary>Erweitert: von Hand abgleichen</summary>\n      <div class="reihe" style="margin-top:10px">\n        <label class="feld grow"><span>Abgleich</span>');
  ersetze('<button class="knopf" id="btnWolkePruefen">Verbindung prüfen</button>\n      </div>', '<button class="knopf" id="btnWolkePruefen">Verbindung prüfen</button>\n      </div></details>');
  if (modus === 'verkauf') {
    ersetze('</style>\n</head>', '.kopfZahl b,.kopfZahl .fassung{display:none}.kopfZahl>span:not(.syncChip){display:none}</style>\n</head>');
    // Name der Bedienung ist hier wichtig (steht in der Abrechnung); Karten-Dinge gibt es nicht
  }
  ersetze('Einrichtung steht oben in der Datei\n        <span class="mono">ablage.gs</span>.', 'Einrichtung: Datei <span class="mono">ablage.gs</span>.');

  // Verlauf einer Karte: Artikel unter der Abbuchung
  ersetze("'<span class=\"betrag\">'+(b.cent>0?\"+\":\"\")+euro(b.cent)+'</span>'+knopf+'</div>';", "'<span class=\"betrag\">'+(b.cent>0?\"+\":\"\")+euro(b.cent)+'</span>'+knopf+'</div>'+artikelZeile(b);");
  // Schicht einsetzen
  const standardPng = 'data:image/png;base64,' + readFileSync(wurzel + 'docs/kartenrueckseite/szenen/Rueckseite-Nur-Anleitung.png').toString('base64');
  const s = schicht.replace('"__MODUS__"', JSON.stringify(modus)).replace('"__RUECK_STANDARD__"', () => JSON.stringify(standardPng));
  ersetze('\nstart();\n\n</script>', '\n' + s + '\n\nstart();\nv2Start();\n\n</script>');
  return h;
}

for (const m of ['terminal', 'verkauf']) {
  writeFileSync(wurzel + 'guthabenkasse-' + m + '.html', bau(m));
  const mf = JSON.parse(lies('manifest.webmanifest'));
  mf.name = m === 'terminal' ? 'Guthabenkasse Terminal' : 'Guthabenkasse Verkauf';
  mf.short_name = m === 'terminal' ? 'GK Terminal' : 'GK Verkauf';
  mf.start_url = './guthabenkasse-' + m + '.html'; mf.id = './guthabenkasse-' + m + '.html';
  mf.icons = mf.icons.map(i => ({ ...i, src: m === 'verkauf' ? i.src.replace('icon-', 'icon-verkauf-') : i.src }));
  mf.description = m === 'terminal' ? 'Aufbuchen, Abbuchen, Karten und Verwaltung' : 'Nur Abbuchen und Abfragen';
  writeFileSync(wurzel + 'manifest-' + m + '.webmanifest', JSON.stringify(mf, null, 2) + '\n');
}
// Anzeigegerät für Gäste (eigenständige kleine Seite, nur Bestand)
{
  const a = kern.indexOf('<script>\n(function(y,g)'); const e = kern.indexOf('</script>', a);
  const jsqr = kern.slice(a + 9, e);
  writeFileSync(wurzel + 'guthabenkasse-anzeige.html', lies('quelle/anzeige.html').replace('/*JSQR*/', () => jsqr));
  const mf = JSON.parse(lies('manifest.webmanifest'));
  mf.name = 'Guthaben abfragen'; mf.short_name = 'Guthaben'; mf.start_url = './guthabenkasse-anzeige.html'; mf.id = './guthabenkasse-anzeige.html';
  mf.description = 'Anzeigegerät für Gäste: Karte vorhalten, Guthaben sehen'; mf.orientation = 'any';
  writeFileSync(wurzel + 'manifest-anzeige.webmanifest', JSON.stringify(mf, null, 2) + '\n');
}
// Bestellung (Orderman und Bestellanzeige): eigenständige Seite
{
  writeFileSync(wurzel + 'guthabenkasse-bestellung.html', lies('quelle/bestellung.html').replace('__VERSION__', VERSION));
  const mf = JSON.parse(lies('manifest.webmanifest'));
  mf.name = 'Guthabenkasse Bestellung'; mf.short_name = 'GK Bestellung'; mf.start_url = './guthabenkasse-bestellung.html'; mf.id = './guthabenkasse-bestellung.html';
  mf.description = 'Bestellungen aufnehmen und auf Theke oder Küche anzeigen'; mf.orientation = 'any';
  writeFileSync(wurzel + 'manifest-bestellung.webmanifest', JSON.stringify(mf, null, 2) + '\n');
}
const sw = `// Service Worker: hält die zwei Programme offline bereit. Seiten: erst Netz, sonst Zwischenspeicher.
const NAME = 'guthabenkasse-${VERSION}';
const DATEIEN = ['guthabenkasse-terminal.html','guthabenkasse-verkauf.html','guthabenkasse-anzeige.html','guthabenkasse-bestellung.html','manifest-bestellung.webmanifest','manifest-anzeige.webmanifest','manifest-terminal.webmanifest','manifest-verkauf.webmanifest','icon-192.png','icon-512.png','icon-verkauf-192.png','icon-verkauf-512.png','favicon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(DATEIEN).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // Ablage (Google) nie zwischenspeichern
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(NAME).then(c => c.put(e.request, k)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
`;
writeFileSync(wurzel + 'sw.js', sw);
console.log('gebaut', VERSION);
