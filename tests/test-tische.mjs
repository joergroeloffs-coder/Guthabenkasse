// Verkauf: offene Tische ansehen, ganz oder in Teilen mit der Karte abrechnen
import { start } from './pw2.mjs';
let ok = 0, bad = 0; const t = (n, c, extra = '') => { if (c) ok++; else { bad++; console.log('FAIL', n, extra); } };
const A = await start({ schnell: true }); const T = await A.seite('terminal', 'T', 'ka', 'Anna'); const V = await A.seite('verkauf', 'V', 'vk', 'Ben'); const V2 = await A.seite('verkauf', 'W', 'vk', 'Cem');
const w = (p, ms) => p.waitForTimeout(ms);
const holen = () => A.srv.post('ka', { aktion: 'holen' }).daten;
const bestellungen = () => A.srv.post('ka', { aktion: 'bestellung', was: 'liste', cursor: 0 }).bestellungen;
A.srv.post('ka', { aktion: 'artikel', artikel: [{ n: 'Bier', p: 380, g: 'G' }, { n: 'Cola', p: 300, g: 'G' }, { n: 'Schnitzel', p: 1450, g: 'S' }] });
await T.evaluate(() => kartenBlatt(['T0001', 'T0002'])); await w(T, 700);
const codes = await T.evaluate(() => ['T0001', 'T0002'].map(n => db.karten[n].code));
for (const [i, nr] of ['T0001', 'T0002'].entries()) await T.evaluate(([n, c]) => { $("aufBetrag").value = "50"; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('auf', 'GK-' + n + '-' + c); }, [nr, codes[i]]);
await w(T, 1300);
// Bestellungen: Tisch 12 mit Preisen, ein Posten ohne Preis; Tisch 5
A.srv.post('or', { aktion: 'bestellung', was: 'neu', id: 'o-t12a', tisch: 'Tisch 12', wer: 'Anna', pos: [{ n: 'Bier', a: 2, g: 'G', p: 380 }, { n: 'Schnitzel', a: 1, g: 'S', p: 1450 }] });
A.srv.post('or', { aktion: 'bestellung', was: 'neu', id: 'o-t12b', tisch: 'tisch 12', wer: 'Anna', pos: [{ n: 'Cola', a: 1, g: 'G', p: 300 }, { n: 'Kuchen', a: 1, g: 'S' }] });
A.srv.post('or', { aktion: 'bestellung', was: 'neu', id: 'o-t5', tisch: 'Tisch 5', wer: 'Cem', pos: [{ n: 'Bier', a: 1, g: 'G', p: 380 }] });
A.srv.post('ku', { aktion: 'bestellung', was: 'posten', id: 'o-t12a', gruppe: 'G', indices: [0], fertig: true });
await V.evaluate(() => syncJetzt(5000)); await w(V, 300);
t('Verkauf hat den Reiter Tische', await V.evaluate(() => !!document.querySelector('nav button[data-reiter="tische"]') && !!document.getElementById('reiter-tische')));
await V.evaluate(() => reiterZeigen('tische')); await w(V, 900);
const liste = await V.textContent('#tischeInhalt');
t('Offene Tische mit Summe: Tisch 12 (zwei Bestellungen zusammengefasst), Tisch 5', liste.includes('Tisch 12') && liste.includes('Tisch 5') && liste.includes('4 offene Posten') && liste.includes('25,10'), liste.replace(/\s+/g, ' '));
await V.screenshot({ path: '/tmp/tische-liste.png' });
await V.click('[data-tisch="tisch 12"]'); await w(V, 300);
const d = await V.textContent('#tischeInhalt');
t('Tisch zeigt Posten mit Status und Preis, fehlender Preis wird verlangt', d.includes('2× Bier') && d.includes('fertig') && d.includes('1× Schnitzel') && d.includes('Kuchen') && await V.evaluate(() => !!document.querySelector('[data-tpreis]')) && await V.evaluate(() => document.getElementById('tischAbbuchen').disabled), d.replace(/\s+/g, ' '));
await V.fill('[data-tpreis]', '3,50'); await V.dispatchEvent('[data-tpreis]', 'change'); await w(V, 300);
t('Nach Preiseingabe: Summe 7,60 + 14,50 + 3,00 + 3,50 = 28,60', (await V.textContent('#tischeInhalt')).includes('28,60') && await V.evaluate(() => !document.getElementById('tischAbbuchen').disabled), (await V.textContent('#tischeInhalt')).replace(/\s+/g, ' ').slice(-200));
// Teilzahlung: Schnitzel gehört einem anderen Gast, abwählen
await V.evaluate(() => { document.querySelectorAll('[data-tpos]').forEach(c => { if (/Schnitzel/.test(c.closest('.zeile').textContent)) c.click(); }); }); await w(V, 300);
t('Abgewählter Posten zählt nicht mit: 14,10', (await V.textContent('#tischeInhalt')).includes('14,10'), (await V.textContent('#tischeInhalt')).replace(/\s+/g, ' ').slice(-120));
await V.click('#tischAbbuchen'); await w(V, 400);
t('Abbuchen-Reiter ist mit dem Betrag gefüllt', await V.evaluate(() => aktiverReiter === 'ab' && document.getElementById('abBetrag').value === '14,10' && wk.length === 3 && wkBest.length === 3), await V.evaluate(() => document.getElementById('abBetrag').value + ' ' + aktiverReiter));
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0001-' + c); }, codes[0]); await w(V, 1800);
const b = holen().buchungen.filter(x => x.art === 'ab').slice(-1)[0];
t('Buchung mit Artikeln und Postenverweisen', b && b.cent === -1410 && b.best && b.best.length === 3 && b.pos.length === 3, JSON.stringify(b));
const o = bestellungen(); const a12 = o.find(x => x.id === 'o-t12a'), b12 = o.find(x => x.id === 'o-t12b');
t('Bezahlte Posten markiert, Schnitzel bleibt offen', a12.pos[0].b === b.id && !a12.pos[1].b && b12.pos[0].b === b.id && b12.pos[1].b === b.id);
t('Warenkorb nach der Buchung leer', await V.evaluate(() => wk.length === 0 && wkBest.length === 0));
await V.evaluate(() => { reiterZeigen('tische'); tische.zuruecksetzen = true; tische.offen = null; tischeLaden(); }); await w(V, 900);
t('Tisch 12 zeigt nur noch das Schnitzel offen', (await V.textContent('#tischeInhalt')).includes('1 offene') && (await V.textContent('#tischeInhalt')).includes('3 bezahlt'), (await V.textContent('#tischeInhalt')).replace(/\s+/g, ' ').slice(0, 300));
// Zweites Gerät hat noch die alte Ansicht und versucht dieselben Posten zu bezahlen
await V2.evaluate(() => syncJetzt(5000));
await V2.evaluate(c => { wk = [{ n: 'Bier', p: 380, a: 2 }]; wkBest = [{ o: 'o-t12a', i: 0 }]; $("abBetrag").value = '7,60'; letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0002-' + c); }, codes[1]); await w(V2, 2000);
t('Zweites Gerät: bereits bezahlte Posten werden abgelehnt', !holen().buchungen.some(x => x.karte === 'T0002' && x.art === 'ab') && await V2.evaluate(() => db.abgelehnt.some(x => /bezahlt/.test(x.grund))), await V2.evaluate(() => JSON.stringify(db.abgelehnt)));
// Rücknahme gibt die Posten frei
const letzte = holen().buchungen.filter(x => x.art === 'ab' && x.karte === 'T0001').slice(-1)[0];
await V.evaluate(() => reiterZeigen('meine')); await V.evaluate(id => { nehmeZurueck(id); }, letzte.id); await w(V, 1500);
t('Nach der Rücknahme sind die Posten wieder offen', !bestellungen().find(x => x.id === 'o-t12a').pos[0].b, JSON.stringify(bestellungen().find(x => x.id === 'o-t12a').pos));
// Ganzen Tisch 5 bezahlen
await V.evaluate(() => { reiterZeigen('tische'); tische.zuruecksetzen = true; tische.offen = null; tischeLaden(); }); await w(V, 900);
await V.click('[data-tisch="tisch 5"]'); await w(V, 300); await V.click('#tischAbbuchen'); await w(V, 300);
await V.evaluate(c => { letzteBuchung = { roh: '', zeit: 0, cent: 0, tab: '' }; buche('ab', 'GK-T0002-' + c); }, codes[1]); await w(V, 1800);
t('Ganzer Tisch 5 bezahlt', bestellungen().find(x => x.id === 'o-t5').pos[0].b && holen().buchungen.some(x => x.karte === 'T0002' && x.cent === -380));
console.log('Seitenfehler:', A.steuer.log.length ? A.steuer.log : 'keine'); console.log(ok + ' ok, ' + bad + ' Fehler'); await A.ende();
