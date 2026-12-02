// Terminal: Start-Übersicht, aufgeräumte Verwaltung und Optionen (Technik eingeklappt)
import { start } from './pw2.mjs';
let ok = 0, bad = 0; const t = (n, c, extra = '') => { if (c) ok++; else { bad++; console.log('FAIL', n, extra); } };
const A = await start({ schnell: true }); const T = await A.seite('terminal', 'T', 'ka', 'Anna'); const V = await A.seite('verkauf', 'V', 'vk', 'Ben'); const w = (p, ms) => p.waitForTimeout(ms);
await T.evaluate(() => { reiterZeigen('uebersicht'); }); await w(T, 300);
t('Start-Reiter ist der erste', await T.evaluate(() => document.querySelector('nav button').getAttribute('data-reiter') === 'uebersicht'));
t('Start zeigt Karten-Nullstand und offene Punkte', await T.evaluate(() => { const x = document.getElementById('uebersichtInhalt').textContent; return x.includes('geladen') && x.includes('Karten angelegt (0)') && x.includes('Anlass eingetragen'); }));
await T.evaluate(() => kartenBlatt(['T0001', 'T0002'])); await w(T, 700); const codes = await T.evaluate(() => ['T0001', 'T0002'].map(n => db.karten[n].code));
for (const [i, nr] of ['T0001', 'T0002'].entries()) await T.evaluate(([n, c, b]) => { $("aufBetrag").value = String(b); letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('auf', 'GK-' + n + '-' + c); }, [nr, codes[i], [20, 10][i]]);
await w(T, 1200); await V.evaluate(() => syncJetzt(5000)); await w(V, 300);
await V.evaluate(c => { $("abBetrag").value = "6"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, codes[0]); await w(V, 1500);
await T.evaluate(() => { syncJetzt(5000); }); await w(T, 600); await T.evaluate(() => { reiterZeigen('uebersicht'); }); await w(T, 300);
const x = await T.textContent('#uebersichtInhalt');
t('Start: geladen 30,00 · verbraucht 6,00 · Rest 24,00', /30,00/.test(x) && /6,00/.test(x) && /24,00/.test(x), x.replace(/\s+/g, ' ').slice(0, 300));
t('Start: Karten angelegt (2)', x.includes('Karten angelegt (2)'));
await T.click('[data-gehe="karten"]'); await w(T, 200); t('Knopf führt zum Reiter', await T.evaluate(() => aktiverReiter === 'karten'));
// Verwaltung
await T.evaluate(() => reiterZeigen('verwaltung')); await w(T, 300);
t('Verwaltung: Abrechnung und Artikel sichtbar, Technik eingeklappt', await T.evaluate(() => { const d = document.getElementById('technikVerw'); return !!d && !d.open && !!document.getElementById('vAuswerten').offsetParent && !!document.getElementById('artikelEditor').offsetParent && !document.getElementById('vJetzt').checkVisibility(); }));
await T.click('#technikVerw summary'); await w(T, 200);
t('Technik lässt sich öffnen und bleibt nach dem Neuzeichnen offen', await T.evaluate(() => { zeichneVerwaltung(); return document.getElementById('technikVerw').open && document.getElementById('vJetzt').checkVisibility(); }));
// Optionen
await T.evaluate(() => reiterZeigen('einstellungen')); await w(T, 300);
t('Optionen: Technik eingeklappt mit Gerätezeichen, Ablage und Fassung', await T.evaluate(() => { const d = document.getElementById('technikOpt'); return !!d && !d.open && d.contains(document.getElementById('geraet')) && d.contains(document.getElementById('wolkeAdresse')) && /Fassung/.test(d.textContent); }));
t('Optionen: Abend abschließen bleibt sichtbar', await T.evaluate(() => !!document.getElementById('btnAbend').offsetParent));
// Verkaufsgerät hat keinen Start-Reiter
t('Verkauf ohne Start-Reiter', await V.evaluate(() => !document.querySelector('nav button[data-reiter="uebersicht"]')));
console.log('Seitenfehler:', A.steuer.log.length ? A.steuer.log : 'keine'); console.log(ok + ' ok, ' + bad + ' Fehler'); await A.ende();
