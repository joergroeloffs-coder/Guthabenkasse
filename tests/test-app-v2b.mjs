import { start } from './pw2.mjs';
let ok = 0, bad = 0; const t = (n, c, extra = '') => { if (c) ok++; else { bad++; console.log('FAIL', n, extra); } };
const A = await start();
const T = await A.seite('terminal', 'T', 'ka', 'Anna');
const V = await A.seite('verkauf', 'V', 'vk', 'Ben');
const w = (p, ms) => p.waitForTimeout(ms);
const erg = p => p.evaluate(() => ['befund2', 'befund'].map(i => document.getElementById(i)).filter(Boolean).map(x => x.innerText).join('|'));
const holen = () => A.srv.post('ka', { aktion: 'holen' }).daten;
const saldo = nr => holen().buchungen.filter(b => b.karte === nr).reduce((s, b) => s + b.cent, 0);
const letzteBuchungLoeschen = p => p.evaluate(() => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; });

// Altkarte (ohne Prüfnummer): am Terminal aufbuchen, am Verkauf abbuchen
await T.evaluate(() => { $("aufBetrag").value = "20"; buche("auf", "GK-A0100"); }); await w(T, 1200);
t('Altkarte aufgebucht', saldo('A0100') === 2000);
await V.evaluate(() => syncJetzt(5000));
await V.evaluate(() => { $("abBetrag").value = "4"; buche("ab", "GK-A0100"); }); await w(V, 1200);
t('Altkarte abgebucht am Verkauf', saldo('A0100') === 1600 && (await erg(V)).includes('16,00'), await erg(V));

// Neue Karte, Terminal ohne Verbindung aufbuchen → später übertragen
await T.evaluate(() => kartenBlatt(['T0002'])); await w(T, 700);
const c2 = await T.evaluate(() => db.karten.T0002.code);
A.steuer.offline = true;
await T.evaluate(c => { $("aufBetrag").value = "10"; buche("auf", "GK-T0002-" + c); }, c2); await w(T, 14000);
t('Terminal offline: Aufbuchung vorgemerkt angezeigt', (await erg(T)).includes('10,00'), await erg(T));
t('Terminal offline: wartet', await T.evaluate(() => ausstehende().length) >= 1);
A.steuer.offline = false; await T.evaluate(() => syncJetzt(5000)); await w(T, 600);
t('Terminal: übertragen', saldo('T0002') === 1000 && await T.evaluate(() => ausstehende().length) === 0);

// Karte ersetzen (über die Terminal-Funktion), alte Karte danach gesperrt
await T.evaluate(() => { window.confirm = () => true; window.print = () => {}; kartenAktion('ersetzen', 'T0002'); }); await w(T, 2500);
const neu = Object.keys(holen().karten).filter(n => holen().karten[n].ersetztAlt === 'T0002')[0];
t('Ersatzkarte angelegt', !!neu, JSON.stringify(Object.keys(holen().karten)));
t('Guthaben übertragen', saldo('T0002') === 0 && saldo(neu) === 1000);
await V.evaluate(() => syncJetzt(5000));
await V.evaluate(([c]) => { $("abBetrag").value = "1"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche("ab", "GK-T0002-" + c); }, [c2]); await w(V, 1200);
t('Alte Karte am Verkauf gesperrt', (await erg(V)).includes('gesperrt'), await erg(V));
const cN = await T.evaluate(n => db.karten[n].code, neu);
await V.evaluate(([n, c]) => { $("abBetrag").value = "1"; buche("ab", "GK-" + n + "-" + c); }, [neu, cN]); await w(V, 1200);
t('Neue Karte funktioniert', saldo(neu) === 900);

// Anschreiben ist aus (Standard) – Verkauf kann nicht ins Minus
await V.evaluate(([n, c]) => { $("abBetrag").value = "50"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche("ab", "GK-" + n + "-" + c); }, [neu, cN]); await w(V, 1500);
t('Kein Minus', saldo(neu) === 900 && (await erg(V)).includes('Zu wenig'), await erg(V));
t('Anschreiben standardmäßig aus', await T.evaluate(() => deckelCent()) === 0);

// Beschädigter lokaler Speicher: Daten kommen aus IndexedDB zurück
const n0 = await V.evaluate(() => db.buchungen.length);
await V.evaluate(() => { localStorage.setItem(KEY, '{kaputt'); localStorage.removeItem(KEY + '.b'); });
await V.reload(); await w(V, 1500);
t('Beschädigte Daten: aus IndexedDB gerettet', await V.evaluate(() => db.buchungen.length) === n0, String(await V.evaluate(() => db.buchungen.length)));

// Terminal: Gesamtauswertung mit Kassenbuch
await T.evaluate(() => { for (const [a, id, v] of [['anfang', 'kbAnfang', '100'], ['zaehlung', 'kbZaehl', '150']]) { document.getElementById(id) ; } });
for (const [art, c] of [['anfang', 10000], ['zaehlung', 15000]]) A.srv.post('ka', { aktion: 'kassenbuch', eintrag: { id: 'k' + art, art, cent: c } });
await T.evaluate(() => reiterZeigen('verwaltung')); await w(T, 200);
await T.evaluate(() => document.getElementById('vAuswerten').click()); await w(T, 1200);
const rep = await T.evaluate(() => verwaltungStand.bericht);
t('Bericht vorhanden', !!rep && rep.proGeraet.length >= 2);
t('Kassen-Soll = Anfang + Aufladungen', rep.kasse.soll === 10000 + rep.kasse.aufladungen, JSON.stringify(rep.kasse));
t('Verkauf sieht nur eigene Abrechnung', await (async () => { const r = A.srv.post('vk', { aktion: 'bericht', geraet: { id: 'V' } }); return r.ok && r.bericht === undefined && r.geraet === 'V'; })());
// Verkauf-Ansicht: keine Aufbuch-/Karten-Bereiche
t('Verkauf ohne Aufbuchen-Reiter', await V.evaluate(() => !document.getElementById('reiter-auf') && !document.getElementById('reiter-karten')));
// Direktes Aufbuchen an der Ablage mit Verkaufswort (Manipulation der App)
const manip = A.srv.post('vk', { aktion: 'sync', geraet: { id: 'V', schluessel: await V.evaluate(() => db.schluessel) }, cursor: 0, kv: 0, neu: [{ id: 'hack1', karte: 'A0100', cent: 99900, art: 'auf', zeit: Date.now(), geraet: 'V', n: 999, k: 'x' }] });
t('Manipulation: Aufbuchen mit Verkaufswort abgelehnt', manip.ergebnisse.hack1.st === 'abgelehnt' && saldo('A0100') === 1600);
// Langsame Ablage (Antwort nach 9 s, länger als die Wartezeit): die Buchung wird trotzdem sauber bestätigt
const nVor = holen().buchungen.length;
A.steuer.verzoegerung = 9000;
await V.evaluate(([n, c]) => { $("abBetrag").value = "0,50"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche("ab", "GK-" + n + "-" + c); }, [neu, cN]); await w(V, 22000);
A.steuer.verzoegerung = 0;
const e = await erg(V);
t('Langsame Ablage: genau eine Buchung', holen().buchungen.length === nVor + 1, String(holen().buchungen.length - nVor));
t('Langsame Ablage: kein "Unklar" am Ende', !e.includes('Unklar'), e);
t('Langsame Ablage: nichts bleibt offen', await V.evaluate(() => ausstehende().length) === 0);
// Gerät entfernen über die Oberfläche (Administrator-Wort) und Buchstabe wieder belegen
await T.evaluate(() => { window.confirm = () => true; window.prompt = () => 'ad'; reiterZeigen('verwaltung'); });
await T.evaluate(() => syncJetzt(5000)); await w(T, 400); await T.evaluate(() => zeichneVerwaltung());
t('Entfernen-Knopf in der Geräteliste', await T.evaluate(() => !!document.querySelector('[data-gentf="V"]')));
await T.evaluate(() => document.querySelector('[data-gentf="V"]').click()); await w(T, 1500);
t('Gerät V entfernt', !A.srv.post('ad', { aktion: 'geraete' }).geraete.some(g => g.id === 'V'));
// Neues Fest: Beschriftung der Karten (Anlass, Verein) ist danach leer – auf beiden Geräten
A.srv.post('ka', { aktion: 'karten', was: 'name', nr: 'A0100', name: 'Anna' });
await T.evaluate(() => { db.anlass = { name: 'Sommerfest', verein: 'Verein', zusatz: 'Zusatz', ts: Date.now() }; sichern(); });
await T.evaluate(() => { window.confirm = () => true; window.prompt = () => 'ad'; $("nummernNeu").checked = false; document.getElementById('kNamen').value = 'Alt Name'; betriebAufNull(); }); await w(T, 3000);
t('Neues Fest: Anlass am Terminal leer', await T.evaluate(() => !db.anlass.name && !db.anlass.verein && !db.anlass.zusatz));
t('Neues Fest: Namensfeld leer', await T.evaluate(() => document.getElementById('kNamen').value === ''));
t('Neues Fest: Ablage-Anlass leer', !holen().anlass.name);
await V.evaluate(() => { db.anlass = { name: 'Sommerfest', verein: 'Verein', zusatz: '', ts: 1 }; sichern(); syncJetzt(5000); }); await w(V, 2500);
t('Neues Fest: Verkaufsgerät übernimmt leere Beschriftung', await V.evaluate(() => !db.anlass.name && !db.anlass.verein && db.karten && Object.keys(db.karten).length === 0));
// Neues Gerät mit belegtem Buchstaben: Druck gesperrt, Neu-Laden holt den Stand
A.srv.post('ka', { aktion: 'karten', was: 'anlegen', karten: [{ nr: 'A0500', code: 'ABCD' }, { nr: 'A0501', code: 'EFGH' }] });
A.srv.post('ka', { aktion: 'sync', geraet: { id: 'T', schluessel: await T.evaluate(() => db.schluessel) }, cursor: 0, kv: 0, neu: [{ id: 'x500', karte: 'A0500', cent: 500, art: 'auf', zeit: Date.now(), geraet: 'T', n: 9000, k: 'k' }] });
const T3 = await A.seite('terminal', 'T', 'ka', 'Neu');   // gleicher Buchstabe, neuer Browser = fremder Schlüssel
await T3.evaluate(() => syncJetzt(5000)); await w(T3, 800);
await w(T3, 800);
t('Buchstabe belegt: das neue Gerät wählt selbst einen anderen', await T3.evaluate(() => db.geraet !== 'T' && /^[A-Z]$/.test(db.geraet)), await T3.evaluate(() => db.geraet));
t('Danach ohne Fehler abgeglichen', await T3.evaluate(() => !/Gerätebuchstabe/.test(statusText()) && sync.online === true));
// Hat das Gerät schon eigene Buchungen, bleibt der Fehler sichtbar (das Zeichen steckt in den Buchungen)
await T3.evaluate(() => { db.geraet = 'T'; db.buchungen.push({ id: 'lokalT1', karte: 'A0500', cent: -100, art: 'ab', zeit: Date.now(), geraet: 'T', n: 1, k: 'x' }); sichern(); });
await T3.evaluate(() => syncJetzt(5000)); await w(T3, 600);
t('Mit eigenen Buchungen: Fehler bleibt sichtbar', await T3.evaluate(() => /Gerätebuchstabe/.test(statusText())));
// Ohne Abgleich kein Kartendruck
A.steuer.offline = true; const T4 = await A.seite('terminal', 'U', 'ka', 'Neu4'); await T4.evaluate(() => { window.__m = []; melden = function (x) { window.__m.push(x); }; kartenDrucken(); });
t('Druck ohne Abgleich gesperrt', (await T4.evaluate(() => window.__m.join('|'))).includes('abgleichen')); A.steuer.offline = false;
await T3.evaluate(() => { db.geraet = 'Q'; sichern(); window.confirm = () => true; });
await T3.evaluate(() => { reiterZeigen('verwaltung'); }); await w(T3, 300);
await T3.evaluate(() => document.getElementById('vNeuLaden').click()); await w(T3, 2500);
t('Neu laden holt Karten', await T3.evaluate(() => Object.keys(db.karten).length) >= 2);
t('Neu laden: Guthaben sichtbar', await T3.evaluate(() => Object.keys(salden()).some(k => salden()[k] > 0)));
// Bestehende Karten nochmal drucken: gleiche Nummern, Namen und Prüfnummern; Altkarten bleiben Altkarten
await T.evaluate(() => { window.__d = []; window.drucken = function (h) { window.__d.push(h); }; });
await T.evaluate(() => { kartenBlatt(['T0201', 'T0202']); db.karten.T0201.name = 'Anna'; db.karten.T0202.status = 'gesperrt'; db.karten.A0900 = { nr: 'A0900', ts: 1 }; sichern(); });
const opsVor = await T.evaluate(() => db.ops.length), codeVor = await T.evaluate(() => db.karten.T0201.code);
await T.evaluate(() => { document.getElementById('bVon').value = ''; document.getElementById('bBis').value = ''; document.getElementById('bDruck').click(); });
const html = await T.evaluate(() => window.__d.join('')); 
t('Nochmal drucken: Karte T0201 dabei', html.includes('T0201'));
t('Nochmal drucken: gesperrte Karte nicht', !html.includes('T0202'));
t('Nochmal drucken: Altkarte ohne Prüfnummer bleibt ohne', await T.evaluate(() => !db.karten.A0900.code) && html.includes('A0900'));
t('Nochmal drucken: Prüfnummer unverändert, keine neuen Aufträge', await T.evaluate(() => db.karten.T0201.code) === codeVor && await T.evaluate(() => !db.ops.some(o => JSON.stringify(o).includes('A0900'))));
await T.evaluate(() => { window.__d = []; document.getElementById('bVon').value = 'T0201'; document.getElementById('bBis').value = 'T0201'; document.getElementById('bDruck').click(); });
t('Nochmal drucken: Bereich', (await T.evaluate(() => window.__d.join(''))).includes('T0201') && !(await T.evaluate(() => window.__d.join(''))).includes('A0900'));
console.log('Seitenfehler:', A.steuer.log.length ? A.steuer.log : 'keine'); console.log(ok + ' ok, ' + bad + ' Fehler'); await A.ende();
