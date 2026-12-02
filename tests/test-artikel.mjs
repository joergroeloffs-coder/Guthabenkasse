// Artikel-Tasten: Liste am Terminal pflegen, am Verkaufsgerät tippen, buchen, auswerten
import { start } from './pw2.mjs';
let ok = 0, bad = 0; const t = (n, c, extra = '') => { if (c) ok++; else { bad++; console.log('FAIL', n, extra); } };
const A = await start({ schnell: true }); const T = await A.seite('terminal', 'T', 'ka', 'Anna'); const V = await A.seite('verkauf', 'V', 'vk', 'Ben');
const w = (p, ms) => p.waitForTimeout(ms);
const holen = () => A.srv.post('ka', { aktion: 'holen' }).daten;
await T.evaluate(() => kartenBlatt(['T0001'])); await w(T, 600);
const code = await T.evaluate(() => db.karten['T0001'].code);
await T.evaluate(c => { $("aufBetrag").value = "50"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('auf', 'GK-T0001-' + c); }, code); await w(T, 1200);
await V.evaluate(() => syncJetzt(5000)); await w(V, 300);
t('Ohne Liste: keine Artikel-Tasten', await V.evaluate(() => { artikelZeichnen(); const p = document.getElementById('artikelPanel'); return !p || p.style.display === 'none'; }));
// Terminal: Liste pflegen
await T.evaluate(() => reiterZeigen('verwaltung')); await w(T, 300);
t('Terminal hat den Artikel-Editor mit einer leeren Beispielzeile', await T.evaluate(() => !!document.getElementById('artikelEditor') && document.querySelectorAll('#artikelEditor .artZeile').length === 1 && document.querySelector('#artikelEditor .aN').placeholder.includes('Bier')));
t('Verkauf hat ihn nicht', await V.evaluate(() => { reiterZeigen('meine'); return !document.getElementById('artikelEditor'); }));
// Beispielliste einfügen
await T.evaluate(() => { window.confirm = () => true; });
await T.click('#artikelBeispiel'); await w(T, 200);
t('Beispielliste füllt elf Zeilen', await T.evaluate(() => document.querySelectorAll('#artikelEditor .artZeile').length === 11 && document.querySelector('#artikelEditor .aN').value === 'Bier 0,3 l'));
t('Zähler und Hinweis', (await T.textContent('#artikelZahl')).includes('11 von 30') && (await T.textContent('#artikelMeldung')).includes('Beispiel'));
// Nur die gewünschten drei Zeilen behalten: Zeilen löschen, Preis ändern, Zeile ergänzen, verschieben
await T.evaluate(() => { artikelEntwurf = [{ n: 'Bier 0,3 l', p: '3,80', g: 'G' }, { n: 'Cola', p: '3', g: 'G' }, { n: 'Schnitzel', p: '14,50', g: 'S' }]; artikelEditorZeichnen(); });
await T.click('[data-aab="0"]'); await T.click('[data-aauf="2"]');
t('Zeilen lassen sich verschieben', await T.evaluate(() => artikelEntwurf.map(x => x.n).join() === 'Cola,Schnitzel,Bier 0,3 l' || artikelEntwurf.map(x => x.n).join() === 'Cola,Bier 0,3 l,Schnitzel'), await T.evaluate(() => artikelEntwurf.map(x => x.n).join()));
await T.evaluate(() => { artikelEntwurf = [{ n: 'Bier 0,3 l', p: '3,80', g: 'G' }, { n: 'Cola', p: '3', g: 'G' }, { n: 'Schnitzel', p: '14,50', g: 'S' }]; artikelEditorZeichnen(); });
await T.click('#artikelNeu'); await T.fill('#artikelEditor .artZeile:last-child .aN', 'Pommes'); await T.fill('#artikelEditor .artZeile:last-child .aP', 'abc'); await T.click('#artikelSpeichern');
t('Falscher Preis wird bei der Zeile erklärt', (await T.textContent('#artikelMeldung')).includes('Zeile 4') && (await T.textContent('#artikelMeldung')).includes('Pommes'), await T.textContent('#artikelMeldung'));
await T.fill('#artikelEditor .artZeile:last-child .aP', '4'); await T.selectOption('#artikelEditor .artZeile:last-child .aG', 'S');
t('Eingaben überstehen ein Neuzeichnen der Verwaltung', await T.evaluate(() => { zeichneVerwaltung(); return document.querySelectorAll('#artikelEditor .artZeile').length === 4 && document.querySelector('#artikelEditor .artZeile:last-child .aN').value === 'Pommes'; }));
await T.click('#artikelSpeichern'); await w(T, 800);
t('Speichern meldet Anzahl', (await T.textContent('#artikelMeldung')).includes('4 Artikel'), await T.textContent('#artikelMeldung'));
t('Ablage hat Preise und Gruppen', await T.evaluate(() => artikelListe().length === 4 && artikelListe()[3].g === 'S' && artikelListe()[3].p === 400 && artikelListe()[1].p === 300));
// Vorlage und Datei
const [dl] = await Promise.all([T.waitForEvent('download'), T.click('#artikelVorlage')]);
const vorlage = (await import('node:fs')).readFileSync(await dl.path(), 'utf8'); t('Vorlage (CSV) mit Beispielzeilen', vorlage.includes('Name;Preis;Gruppe') && vorlage.includes('Bier 0,3 l;3,80;Getränk'));
const csvPfad = '/tmp/artikel-test.csv'; (await import('node:fs')).writeFileSync(csvPfad, '\ufeffName;Preis;Gruppe\r\nKaffee;2,50;Getränk\r\nKuchen;3,50;Speise\r\n');
await T.setInputFiles('#artikelDatei', csvPfad); await w(T, 300);
t('Datei wird eingelesen (ohne Kopfzeile)', await T.evaluate(() => artikelEntwurf.length === 2 && artikelEntwurf[1].n === 'Kuchen' && artikelEntwurf[1].g === 'S' && artikelEntwurf[0].p === '2,50'), await T.evaluate(() => JSON.stringify(artikelEntwurf)));
await T.evaluate(() => { artikelEntwurf = [{ n: 'Bier 0,3 l', p: '3,80', g: 'G' }, { n: 'Cola', p: '3', g: 'G' }, { n: 'Schnitzel', p: '14,50', g: 'S' }]; artikelEditorZeichnen(); });
await T.click('#artikelSpeichern'); await w(T, 700);
// Verkauf bekommt die Liste
await V.evaluate(() => syncJetzt(5000)); await w(V, 400);
await V.evaluate(() => reiterZeigen('ab')); await w(V, 300);
t('Verkauf zeigt drei Tasten', await V.evaluate(() => document.querySelectorAll('#artikelPanel [data-art]').length === 3));
t('Ziffernblock ist zunächst verborgen', await V.evaluate(() => getComputedStyle(document.querySelector('#reiter-ab .tasten')).display === 'none'));
// Tippen
await V.click('[data-art="0"]'); await V.click('[data-art="0"]'); await V.click('[data-art="1"]');
t('Betrag = 2 × Bier + Cola = 10,60', await V.inputValue('#abBetrag') === '10,60', await V.inputValue('#abBetrag'));
t('Zähler an der Taste', await V.evaluate(() => document.querySelector('[data-art="0"] .zahl').textContent === '2'));
await V.click('[data-artzurueck]'); t('Zurück nimmt das Letzte weg (Cola)', await V.inputValue('#abBetrag') === '7,60');
await V.click('[data-art="1"]');
// Buchen
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, code); await w(V, 1500);
let b = holen().buchungen.filter(x => x.art === 'ab').slice(-1)[0];
t('Buchung mit Artikeln in der Ablage', b && b.cent === -1060 && b.pos && b.pos.length === 2 && b.pos[0].n === 'Bier 0,3 l' && b.pos[0].a === 2, JSON.stringify(b));
t('Warenkorb nach Buchung leer', await V.evaluate(() => wk.length === 0 && document.getElementById('abBetrag').value === ''));
// Von Hand geändert: keine Artikel
await V.evaluate(() => setPhase('ab', 'eingabe')); await w(V, 200);
await V.click('[data-art="2"]'); await V.click('[data-artziffern]');
t('Ziffernblock lässt sich einblenden', await V.evaluate(() => getComputedStyle(document.querySelector('#reiter-ab .tasten')).display !== 'none'));
await V.click('#reiter-ab [data-taste="zurueck"]'); await V.click('#reiter-ab [data-taste="zurueck"]'); await w(V, 100);
t('Eingriff von Hand leert den Warenkorb', await V.evaluate(() => wk.length === 0));
await V.evaluate(c => { $("abBetrag").value = "2"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, code); await w(V, 1500);
b = holen().buchungen.filter(x => x.art === 'ab').slice(-1)[0]; t('Betrag von Hand: Buchung ohne Artikel', b.cent === -200 && !b.pos, JSON.stringify(b));
// Leeren
await V.evaluate(() => setPhase('ab', 'eingabe')); await w(V, 200);
await V.click('[data-artziffern]'); await V.click('[data-art="2"]'); await V.click('#abNull'); await w(V, 100); t('Leeren räumt auch den Warenkorb', await V.evaluate(() => wk.length === 0));
// Auswertung
await T.evaluate(() => syncJetzt(5000)); await w(T, 300);
await T.evaluate(() => reiterZeigen('verwaltung')); await T.click('#vAuswerten'); await w(T, 1200);
const rb = await T.textContent('#vBericht'); t('Abrechnung zeigt Verkauf nach Artikel', rb.includes('Verkauf nach Artikel') && rb.includes('Bier 0,3 l') && rb.includes('7,60'), rb.slice(0, 400));
const gh = await T.evaluate(() => gastgeberHtml()); t('Gastgeber-Zusammenfassung zeigt Artikel', gh.includes('Verbrauch nach Artikel') && gh.includes('2 × Bier 0,3 l'));
// Artikel einer Karte sichtbar
await T.evaluate(() => syncJetzt(5000)); await w(T, 300);
const dh = await T.evaluate(() => detailHtml('T0001'));
t('Kartendetail: Artikel dieser Karte (ausklappbar)', dh.includes('Artikel dieser Karte') && dh.includes('<details') && dh.includes('2 × Bier 0,3 l'), dh.slice(0, 200));
t('Kartendetail: Artikel unter der Abbuchung im Verlauf', dh.includes('2× Bier 0,3 l, 1× Schnitzel') || dh.includes('2× Bier 0,3 l'));
await V.evaluate(() => syncJetzt(5000)); await V.evaluate(() => setPhase('ab', 'eingabe'));
await V.evaluate(c => { $("abBetrag").value = ""; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, code); await w(V, 600);
t('Guthaben-Anzeige am Verkaufsgerät: Artikel auswählbar', await V.evaluate(() => { const e = document.getElementById('kartenArtikel-ab'); return !!e && e.textContent.includes('Bier 0,3 l') && !!e.querySelector('summary'); }));
await V.evaluate(() => setPhase('ab', 'eingabe')); await V.click('[data-art="1"]');
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, code); await w(V, 1200);
t('Nach der nächsten Buchung ist das Feld weg', await V.evaluate(() => !document.getElementById('kartenArtikel-ab')));
// Offline: Liste bleibt, Artikel buchen
A.steuer.offline = true; await V.evaluate(() => { syncJetzt(1500); setPhase('ab', 'eingabe'); }); await w(V, 400);
await V.click('[data-art="1"]');
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, code); await w(V, 1500);
t('Offline gebucht mit Artikeln', await V.evaluate(() => db.buchungen.some(x => x.pos && x.pos[0].n === 'Cola' && x.off)));
A.steuer.offline = false; await V.evaluate(() => syncJetzt(5000)); await w(V, 500);
t('Nachträglich übertragen, Artikel erhalten', holen().buchungen.some(x => x.pos && x.pos[0].n === 'Cola'));
console.log('Seitenfehler:', A.steuer.log.length ? A.steuer.log : 'keine'); console.log(ok + ' ok, ' + bad + ' Fehler'); await A.ende();
