// Verkauf: Tische mit Plan, nach Menge in Teilen bezahlen, nur servierte Posten
import { start } from './pw2.mjs';
let ok = 0, bad = 0; const t = (n, c, extra = '') => { if (c) ok++; else { bad++; console.log('FAIL', n, extra); } };
const A = await start({ schnell: true }); const T = await A.seite('terminal', 'T', 'ka', 'Anna'); const V = await A.seite('verkauf', 'V', 'vk', 'Ben'); const V2 = await A.seite('verkauf', 'W', 'vk', 'Cem');
const w = (p, ms) => p.waitForTimeout(ms);
const holen = () => A.srv.post('ka', { aktion: 'holen' }).daten;
const bestellungen = () => A.srv.post('ka', { aktion: 'bestellung', was: 'liste', cursor: 0 }).bestellungen;
const bes = id => bestellungen().find(o => o.id === id);
A.srv.post('ka', { aktion: 'artikel', artikel: [{ n: 'Bier', p: 380, g: 'G' }, { n: 'Cola', p: 300, g: 'G' }, { n: 'Schnitzel', p: 1450, g: 'S' }] });
A.srv.post('ka', { aktion: 'tische', bereiche: [{ n: 'Saal', t: ['1', '2', '12'] }, { n: 'Terrasse', t: ['T1', 'T2'] }] });
await T.evaluate(() => kartenBlatt(['T0001', 'T0002', 'T0003'])); await w(T, 700);
const codes = await T.evaluate(() => ['T0001', 'T0002', 'T0003'].map(n => db.karten[n].code));
for (const [i, nr] of ['T0001', 'T0002', 'T0003'].entries()) await T.evaluate(([n, c]) => { $("aufBetrag").value = "50"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('auf', 'GK-' + n + '-' + c); }, [nr, codes[i]]);
await w(T, 1500);
const O = (id, tisch, pos) => A.srv.post('or', { aktion: 'bestellung', was: 'neu', id, tisch, wer: 'Anna', pos });
const S = (id, g) => A.srv.post('ku', { aktion: 'bestellung', was: 'status', id, gruppe: g, status: 'serviert' });
O('o-t12a', '12', [{ n: 'Bier', a: 3, g: 'G', p: 380 }, { n: 'Schnitzel', a: 1, g: 'S', p: 1450 }]);
O('o-t12b', '12', [{ n: 'Cola', a: 1, g: 'G', p: 300 }, { n: 'Kuchen', a: 1, g: 'S' }]);
O('o-bar1', 'Bar', [{ n: 'Cola', a: 2, g: 'G', p: 300 }]);
S('o-t12a', 'G');
await V.evaluate(() => syncJetzt(5000)); await w(V, 300);
await V.evaluate(() => reiterZeigen('tische')); await w(V, 1000);
const kachel = V.locator('.tTile');
t('Tische des Plans erscheinen als Kacheln (Saal 3, Terrasse 2, dazu „Bar“ ohne Plan)', await kachel.count() === 6, String(await kachel.count()));
t('Deutlicher Hinweis, dass Tische einzeln angetippt werden', (await V.textContent('#tischeInhalt')).includes('Einen Tisch antippen'));
t('Bereichsreiter Alle, Saal, Terrasse, Sonstige', await V.evaluate(() => [...document.querySelectorAll('.tChips button')].map(b => b.textContent).join() === 'Alle,Saal,Terrasse,Sonstige'));
const k12 = await V.locator('.tTile:has(b:text-is("12"))').textContent();
t('Tisch 12: 11,40 € bereit, 3 Stück noch nicht serviert', k12.includes('11,40') && k12.includes('3 noch nicht serviert'), k12);
t('Freier Tisch ist gedämpft beschriftet', (await V.locator('.tTile:has(b:text-is("1"))').textContent()).includes('frei'));
await V.click('[data-tbereich="Terrasse"]'); await w(V, 150);
t('Filter Terrasse zeigt nur ihre Tische', await V.locator('.tTile').count() === 2);
await V.click('[data-tbereich=""]'); await V.screenshot({ path: '/tmp/tische-liste.png' });
await V.click('.tTile:has(b:text-is("12"))'); await w(V, 300);
const d = await V.textContent('#tischeInhalt');
t('Detail zeigt die Tischnummer groß', d.includes('Tisch 12') && await V.evaluate(() => document.querySelector('.tKopf b').textContent === 'Tisch 12'));
t('Nicht servierte Posten sind gesperrt und erklärt', d.includes('noch nicht serviert, kann noch nicht bezahlt werden') && await V.locator('.tPos.nein').count() === 3, d.replace(/\s+/g, ' '));
t('Bier hat Plus und Minus, vorgewählt sind alle drei', await V.evaluate(() => { const r = document.querySelector('.tPos:not(.nein)'); return r.querySelector('.tStep b').textContent === '3'; }));
await V.screenshot({ path: '/tmp/tische-detail.png', fullPage: true });
// Erster Gast zahlt ein Bier
await V.click('[data-tminus]'); await V.click('[data-tminus]');
t('Stepper zählt (1) und Summe stimmt (3,80)', await V.evaluate(() => document.querySelector('.tStep b').textContent === '1') && (await V.textContent('#tischAbbuchen')).includes('3,80'), await V.textContent('#tischAbbuchen'));
t('Obergrenze: nicht mehr als offen', await V.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelector('[data-tplus]').click(); const n = document.querySelector('.tStep b').textContent; for (let i = 0; i < 5; i++) document.querySelector('[data-tminus]').click(); document.querySelector('[data-tplus]').click(); return n === '3'; }));
await V.click('#tischAbbuchen'); await w(V, 400);
t('Abbuchen-Reiter zeigt Tischnummer und Betrag', await V.evaluate(() => aktiverReiter === 'ab' && document.getElementById('abBetrag').value === '3,80' && document.getElementById('tischBanner').textContent.includes('Tisch 12') && document.getElementById('tischBanner').offsetParent !== null), await V.evaluate(() => document.getElementById('tischBanner').textContent));
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, codes[0]); await w(V, 1800);
let b = holen().buchungen.filter(x => x.art === 'ab').slice(-1)[0];
t('Buchung: ein Bier, Verweis mit Menge, Tisch gemerkt', b && b.cent === -380 && b.best.length === 1 && b.best[0].q === 1 && b.tisch === '12', JSON.stringify(b));
t('Ablage: ein Bier von drei bezahlt', bes('o-t12a').pos[0].bez === 1);
t('Banner nach der Buchung weg', await V.evaluate(() => document.getElementById('tischBanner').style.display === 'none'));
// Zweiter und dritter Gast: je ein Bier
await V.evaluate(() => { reiterZeigen('tische'); tische.zuruecksetzen = true; tische.offen = '12'; tischeLaden(); }); await w(V, 1000); await V.evaluate(() => zeichneTische(true));
t('Rest am Tisch: 2 Bier offen', (await V.textContent('.tPos:not(.nein)')).includes('2×') && (await V.textContent('.tPos:not(.nein)')).includes('1 schon bezahlt'), await V.textContent('.tPos:not(.nein)'));
await V.click('[data-tminus]'); await V.click('#tischAbbuchen'); await w(V, 300);
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0002-' + c); }, codes[1]); await w(V, 1800);
t('Zweiter Gast zahlt sein Bier', bes('o-t12a').pos[0].bez === 2 && holen().buchungen.some(x => x.karte === 'T0002' && x.cent === -380));
// Gleichzeitig auf einem zweiten Gerät: es versucht das letzte Bier und ein Posten, den schon jemand bezahlt hat
await V2.evaluate(() => syncJetzt(5000));
await V2.evaluate(c => { wk = [{ n: 'Bier', p: 380, a: 2 }]; wkBest = [{ o: 'o-t12a', i: 0, q: 2 }]; wkTisch = '12'; $("abBetrag").value = '7,60'; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0003-' + c); }, codes[2]); await w(V2, 2000);
t('Zweites Gerät: zu viel Menge wird abgelehnt, nichts abgebucht', !holen().buchungen.some(x => x.karte === 'T0003' && x.art === 'ab') && await V2.evaluate(() => db.abgelehnt.some(x => /bezahlt/.test(x.grund))), await V2.evaluate(() => JSON.stringify(db.abgelehnt)));
// Servieren macht Posten bezahlbar
S('o-t12a', 'S'); S('o-t12b', 'G'); S('o-t12b', 'S');
await V.evaluate(() => { reiterZeigen('tische'); tische.zuruecksetzen = true; tische.offen = '12'; tischeLaden(); }); await w(V, 1000); await V.evaluate(() => zeichneTische(true));
t('Nach dem Servieren sind alle Posten wählbar', await V.locator('.tPos.nein').count() === 0 && await V.locator('.tPos .tStep').count() === 4, String(await V.locator('.tPos .tStep').count()));
t('Fehlender Preis (Kuchen) wird verlangt', await V.evaluate(() => !!document.querySelector('[data-tpreis]') && document.getElementById('tischAbbuchen').disabled));
await V.fill('[data-tpreis]', '3,50'); await V.dispatchEvent('[data-tpreis]', 'change'); await w(V, 200);
// Nur Schnitzel und Kuchen (anderer Gast): Bier und Cola auf 0
await V.click('[data-tkeine]'); await V.locator('.tPos:has-text("Schnitzel") [data-tplus]').click(); await V.locator('.tPos:has-text("Kuchen") [data-tplus]').click();
await w(V, 200);
t('Auswahl nur Schnitzel und Kuchen: 18,00', (await V.textContent('#tischAbbuchen')).includes('18,00'), await V.textContent('#tischAbbuchen'));
await V.click('#tischAbbuchen'); await w(V, 300);
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0003-' + c); }, codes[2]); await w(V, 1800);
t('Schnitzel und Kuchen bezahlt, Bier (1) und Cola offen', bes('o-t12a').pos[1].bez === 1 && bes('o-t12b').pos[1].bez === 1 && !bes('o-t12b').pos[0].bez && bes('o-t12a').pos[0].bez === 2);
// Rücknahme gibt frei
const letzte = holen().buchungen.filter(x => x.art === 'ab' && x.karte === 'T0003').slice(-1)[0];
await V.evaluate(() => reiterZeigen('meine')); await w(V, 300);
t('„Meine Abrechnung“ nennt den Tisch', (await V.textContent('#meineInhalt')).includes('Tisch 12'));
await V.evaluate(id => { nehmeZurueck(id); }, letzte.id); await w(V, 1500);
t('Nach der Rücknahme sind Schnitzel und Kuchen wieder offen', !bes('o-t12a').pos[1].bez && !bes('o-t12b').pos[1].bez && bes('o-t12a').pos[0].bez === 2);
console.log('Seitenfehler:', A.steuer.log.length ? A.steuer.log : 'keine'); console.log(ok + ' ok, ' + bad + ' Fehler'); await A.ende();
