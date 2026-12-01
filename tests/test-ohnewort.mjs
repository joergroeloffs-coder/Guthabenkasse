// Geräte ohne Zugangswort (offene Rollen): Verkauf, Anzeige, Bestellung
import { start } from './pw2.mjs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
let ok = 0, bad = 0; const t = (n, c, extra = '') => { if (c) ok++; else { bad++; console.log('FAIL', n, extra); } };
const A = await start({ schnell: true, offen: ['verkauf', 'anzeige', 'order', 'kueche'] });
const T = await A.seite('terminal', 'T', 'ka', 'Anna'); const w = (p, ms) => p.waitForTimeout(ms);
await T.evaluate(() => kartenBlatt(['T0001'])); await w(T, 600); const code = await T.evaluate(() => db.karten['T0001'].code);
await T.evaluate(c => { $("aufBetrag").value = "20"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('auf', 'GK-T0001-' + c); }, code); await w(T, 1200);
// Verkaufsgerät: Adresse ohne Wort
const V = await A.seite('verkauf', 'V', 'vk', 'Ben'); await V.evaluate(() => { db.ablage.wort = ''; sichern(); });
t('Verkauf ist ohne Wort bereit', await V.evaluate(() => wolkeBereit() === true));
await V.evaluate(() => syncJetzt(5000)); await w(V, 500);
t('Verkauf gleicht ohne Wort ab (Karte da, Guthaben 20)', await V.evaluate(() => saldo('T0001') === 2000 && sync.online === true), await V.evaluate(() => JSON.stringify([saldo('T0001'), sync.online, sync.serverFehler, sync.fehler])));
await V.evaluate(c => { $("abBetrag").value = "4"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, code); await w(V, 1500);
t('Verkauf bucht ohne Wort', A.srv.post('ka', { aktion: 'holen' }).daten.buchungen.some(b => b.art === 'ab' && b.cent === -400));
// Anzeige und Bestellung über die Masken, ohne Wort
const ctxA = await A.browser.newContext({ viewport: { width: 800, height: 900 }, permissions: ['camera'] }); const AN = await ctxA.newPage();
await ctxA.route('https://script.google.com/macros/s/TEST/exec', route => { const q = JSON.parse(route.request().postData()); route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(A.srv.post(q.wort, q)) }); });
await AN.goto('file:///home/user/guthabenkasse/guthabenkasse-anzeige.html');
for (let i = 0; i < 5; i++) await AN.click('#titel');
await AN.fill('#eAdresse', 'https://script.google.com/macros/s/TEST/exec'); await AN.click('#einrichtForm button[type=submit]'); await w(AN, 900);
t('Anzeige richtet sich ohne Wort ein', !(await AN.evaluate(() => document.getElementById('einricht').classList.contains('zeigt'))), await AN.textContent('#einrichtMeldung'));
const code1 = code; await AN.evaluate(c => { letzter = { text: '', zeit: 0 }; abfragen('GK-T0001-' + c); }, code1); await w(AN, 4300);
t('Anzeige zeigt Guthaben ohne Wort', (await AN.textContent('#ergebnis')).includes('16,00'), await AN.textContent('#ergebnis'));
const B = await ctxA.newPage(); await B.goto('file:///home/user/guthabenkasse/guthabenkasse-bestellung.html');
for (let i = 0; i < 5; i++) await B.click('#titel');
await B.fill('#eAdresse', 'https://script.google.com/macros/s/TEST/exec'); await B.click('#einrichtForm button[type=submit]'); await w(B, 900);
t('Bestellung richtet sich ohne Wort ein (aufnehmen)', await B.evaluate(() => cfg.funktion === 'aufnehmen' && !document.getElementById('einricht').classList.contains('zeigt')), await B.textContent('#einrichtMeldung'));
// Anzeige-Gerät der Bestellung
const K = await ctxA.newPage(); await K.goto('file:///home/user/guthabenkasse/guthabenkasse-bestellung.html');
for (let i = 0; i < 5; i++) await K.click('#titel');
await K.fill('#eAdresse', 'https://script.google.com/macros/s/TEST/exec'); await K.check('input[value=anzeige]'); await K.click('#einrichtForm button[type=submit]'); await w(K, 900);
t('Bestellanzeige richtet sich ohne Wort ein', await K.evaluate(() => cfg.funktion === 'anzeige' && !document.getElementById('einricht').classList.contains('zeigt')), await K.textContent('#einrichtMeldung'));
// Geschlossene Ablage verlangt weiter ein Wort
const geschlossen = A.srv.post('', { aktion: 'bestand', rolle: 'anzeige', karte: 'GK-T0001-' + code }); t('Offene Ablage antwortet ohne Wort', geschlossen.ok);
console.log('Seitenfehler:', A.steuer.log.length ? A.steuer.log : 'keine'); console.log(ok + ' ok, ' + bad + ' Fehler'); await A.ende();
