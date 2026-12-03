// Baut die Anleitung (Heft, 8 Seiten) und die Kurzkarten (3 Seiten) als HTML und PDF.   Aufruf: node docs/handbuch/bauen.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { writeFileSync } from 'node:fs';
const HIER = new URL('./', import.meta.url).pathname;
const STIL = `@page{size:A4;margin:0}*{box-sizing:border-box}
body{margin:0;font-family:'Liberation Sans',Arial,sans-serif;color:#10251A;font-size:10pt;line-height:1.38}
.seite{width:210mm;height:297mm;padding:14mm 16mm;page-break-after:always;overflow:hidden;position:relative}
h1{font-family:Georgia,serif;font-size:22pt;margin:0 0 2mm}h1 small{display:block;font-size:10pt;font-family:'Liberation Sans',Arial,sans-serif;color:#57685C;font-weight:400;margin-top:1mm}
h2{font-size:12.5pt;margin:5mm 0 1.6mm;border-bottom:2px solid #1E5C3E;padding-bottom:.5mm}h2:first-of-type{margin-top:3mm}
p{margin:1mm 0}.schritt{display:flex;gap:3mm;margin:1.5mm 0}.nr{flex:0 0 6mm;height:6mm;border-radius:50%;background:#1E5C3E;color:#fff;font-weight:700;text-align:center;line-height:6mm;font-size:9pt}.schritt div{flex:1}
table{width:100%;border-collapse:collapse;margin-top:1.5mm;font-size:9.3pt}th{background:#F5EEDC;text-align:left;padding:1.5mm;border:1px solid #8a7a52}td{border:1px solid #8a7a52;padding:1.4mm;vertical-align:top}
.box{background:#F5EEDC;border-left:4mm solid #B08D3C;padding:2.3mm 4mm;margin:3mm 0;border-radius:2mm}.box.rot{border-color:#93382B;background:#F7E7E2}.box.gruen{border-color:#1E5C3E;background:#E7F0EA}.box p{margin:0}
.fuss{position:absolute;left:16mm;right:16mm;bottom:10mm;display:flex;justify-content:space-between;font-size:9pt;color:#57685C;border-top:1px solid #CDB77E;padding-top:2mm}
.zwei{display:flex;gap:7mm}.zwei>div{flex:1;min-width:0}.z td{height:9mm}
.status{display:flex;gap:2mm;margin:2mm 0;flex-wrap:wrap}.st{padding:1mm 3mm;border-radius:4mm;color:#fff;font-weight:700;font-size:9pt}`;
const nr = (n, t) => `<div class="schritt"><span class="nr">${n}</span><div>${t}</div></div>`;
const tab = (kopf, zeilen) => '<table><tr>' + kopf.map(k => `<th>${k}</th>`).join('') + '</tr>' + zeilen.map(z => '<tr>' + z.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</table>';
const fuss = (n, ges, text = 'Guthabenkasse · Anleitung') => `<div class="fuss"><span>${text}</span><span>Seite ${n} von ${ges}</span></div>`;
const N = 8;

const heft = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Guthabenkasse – Anleitung</title><style>${STIL}</style></head><body>

<section class="seite"><h1>Guthabenkasse – Anleitung<small>Für Feste mit Guthabenkarten: aufladen, bezahlen, bestellen, abrechnen. Diese Anleitung ersetzt alle früheren Blätter.</small></h1>
<h2>Was ist das?</h2>
<p>Gäste bekommen eine Karte mit QR-Code und einem Guthaben. An den Verkaufsgeräten wird abgebucht, der Rest wird am Ende ausgezahlt. Alles läuft über einen Laptop im eigenen WLAN (die „Ablage“). Es braucht kein Internet. Jedes Gerät hat <b>eine Aufgabe</b>, die man beim ersten Öffnen antippt.</p>
<h2>Die Aufgaben</h2>
${tab(['Aufgabe', 'Gerät', 'Was es tut', 'Wort'], [
 ['<b>Terminal</b>', '1 Laptop oder Tablet', 'Guthaben aufladen, Karten drucken, Auszahlung, Abrechnung, Einstellungen', '<b>Terminal-Wort</b>'],
 ['<b>Verkauf</b>', 'Handy je Bedienung', 'Abbuchen mit der Karte, Artikel antippen, eigene Buchungen zurücknehmen', 'keines'],
 ['<b>Bestellung aufnehmen</b>', 'Handy je Bedienung', 'Bestellungen am Tisch aufnehmen', 'keines'],
 ['<b>Bestellanzeige</b>', 'Tablet an Theke / Küche', 'Bestellungen sehen, abhaken', 'keines'],
 ['<b>Anzeige für Gäste</b>', 'Tablet am Eingang', 'Gast hält die Karte davor und sieht sein Guthaben', 'keines'],
 ['<b>Ablage</b>', 'Laptop mit Programm', 'Speichert den Bestand, verbindet alle Geräte', '–']])}
<h2>Zwei Wörter, mehr nicht</h2>
<p><b>Terminal-Wort:</b> öffnet das Terminal. <b>Administratorwort:</b> wird bei heiklen Dingen jedes Mal abgefragt (Abend abschließen, Neues Fest, Gerät entfernen, Sicherung einspielen). Alle anderen Geräte brauchen kein Wort. Geschützt sind sie durch das <b>WLAN-Passwort</b> des Routers: Wer dort nicht drin ist, kommt nicht an die Ablage.</p>
<div class="box"><p><b>Merke:</b> Das WLAN-Passwort nur an die Mitarbeitenden geben. Wer im WLAN ist, kann Karten abbuchen. Gäste bekommen das Passwort nicht.</p></div>
<h2>Wie die Menüs heißen</h2>
<p>Das Terminal hat die Reiter <b>Start, Aufbuchen, Abbuchen, Auszahlung, Karten, Verwaltung, Einstellungen</b>. Auf dem Handy heißt „Einstellungen“ kurz <b>Optionen</b>. Alles Technische (Geräteliste, Gerätezeichen, Ablage, Sicherungen) steckt in einem eingeklappten Bereich <b>„Technik“</b>. Normalerweise braucht ihr ihn nicht.</p>
<div class="box gruen"><p><b>Für Eilige:</b> Seite 2 einrichten, Seite 3 vorbereiten, Seite 4 und 5 am Fest, Seite 6 am Ende, Seite 7 bei Problemen.</p></div>
${fuss(1, N)}</section>

<section class="seite"><h1>1 · Einrichten<small>Einmal je Fest oder je Gerät. Etwa 20 Minuten.</small></h1>
<h2>A · Laptop und Router</h2>
${nr(1, 'Router einstecken (Netzteil oder Powerbank), 2 Minuten warten. Das WLAN bekommt ein eigenes Passwort.')}
${nr(2, 'Laptop ans Netz, mit dem Router verbinden (Kabel ist am sichersten), <b>Energiesparen und Ruhezustand ausschalten</b>.')}
${nr(3, '<b>Programm starten</b>: Windows <b>start.bat</b> doppelklicken, Mac/Linux <b>start.sh</b>. Das Fenster zeigt die Adressen und die zwei Wörter. <b>Fenster offen lassen.</b>')}
<div class="box"><p>Beim <b>ersten Start</b> erzeugt das Programm zwei Wörter. Sie stehen im Fenster und in der Datei <b>config.json</b>. Auf Seite 8 kannst du sie in ein Formular eintragen.</p></div>
<h2>B · Ein Gerät einrichten</h2>
${nr(1, 'Das Gerät mit dem WLAN verbinden. Im Browser die Adresse aus dem Programmfenster öffnen, <b>https://…:8443/</b>. Kommt eine Warnung zum Zertifikat: <b>Erweitert → Weiter</b> (iPhone: Details → Website besuchen). Das ist einmal nötig.')}
${nr(2, 'Auf der Startseite die <b>Aufgabe antippen</b>. Die Adresse der Ablage ist schon eingetragen.')}
${nr(3, 'Je nach Aufgabe noch eine Angabe, siehe Tabelle. Danach ist das Gerät bereit.')}
${tab(['Aufgabe', 'Das ist noch zu tun'], [
 ['<b>Terminal</b>', 'Einstellungen → Technik → Ablage: das <b>Terminal-Wort</b> eintragen. Unter Einstellungen den <b>Anlass</b> (Name, Verein) eintragen, er steht auf den Karten.'],
 ['<b>Verkauf</b>', 'Optionen: bei „Name der Bedienung“ den Vornamen eintragen. Er steht in der Abrechnung. Ein Wort ist nicht nötig.'],
 ['<b>Bestellung aufnehmen</b>', 'Den Titel <b>5-mal antippen</b>: Funktion „Bestellung aufnehmen“, Namen der Bedienung eintragen, speichern.'],
 ['<b>Bestellanzeige</b>', 'Den Titel 5-mal antippen: Funktion „Bestellungen anzeigen“, speichern.'],
 ['<b>Anzeige für Gäste</b>', 'Den Titel 5-mal antippen: Sprache und Kamera (hinten) wählen, einen Hinweis zur Rückgabe eintragen („Rückgabe an der Kasse“), speichern. Tablet fest aufstellen, Display nicht ausgehen lassen.']])}
<h2>C · Gerätezeichen und Kontrolle</h2>
<p>Jedes Gerät bekommt ein <b>Gerätezeichen</b> (ein Buchstabe). Das Terminal beginnt mit <b>T</b>, Verkaufsgeräte mit <b>V</b>. Ist ein Zeichen schon vergeben, wählt das neue Gerät <b>selbst das nächste freie</b>. Nichts einzutragen. Karten tragen das Zeichen des Terminals in ihrer Nummer (zum Beispiel T0042).</p>
<p><b>Kontrolle:</b> Am Terminal zeigt <i>Start</i> ganz unten „Weitere Geräte verbunden“. Jedes Gerät zeigt oben den Chip <b>„online“</b>. Steht dort „ohne Verbindung“, siehe Seite 7.</p>
${fuss(2, N)}</section>

<section class="seite"><h1>2 · Vor dem Fest<small>Am besten ein, zwei Tage vorher am Terminal.</small></h1>
<h2>A · Karten anlegen und drucken</h2>
${nr(1, '<i>Karten → Neue Karten drucken</i>. Entweder die <b>Anzahl</b> eintippen, oder <b>Namen</b> (eine Zeile je Gast) oder eine <b>Gästeliste</b> (Excel, ODS oder CSV) hineinziehen.')}
${nr(2, 'Die <b>Vorschau</b> zeigt, was angelegt wird. Erst nach Prüfen (Anzahl, Namen, Nummern) auf <b>anlegen und drucken</b>. Auf A4 passen 8 Karten (2 × 4).')}
${nr(3, '<b>Rückseite:</b> Blatt wenden und die Rückseite drucken (<i>Karten → Rückseite der Karten</i>, Standard ist die Anleitung für die Gäste). Mit einem Blatt Papier probieren.')}
${nr(4, 'Karten ausschneiden. <b>Eine Karte scannen</b> (am Verkaufsgerät oder an der Anzeige), bevor alle verteilt werden. Dazu 10 Karten Reserve drucken.')}
<p>Nachdrucken: <i>Karten → Bestehende Karten nochmal drucken</i>. Vorab laden (zum Beispiel bei Einladung durch den Gastgeber): <i>Karten → Karten vorab aufladen</i>.</p>
<h2>B · Artikel und Preise</h2>
<p>Am Terminal <i>Verwaltung → Artikel und Preise</i>. Eine Tabelle zum Ausfüllen, eine Zeile je Artikel: <b>Name</b>, <b>Preis</b> in Euro, <b>Gruppe</b> (Getränk oder Speise). Höchstens 30.</p>
<table><tr><th>Name</th><th>Preis €</th><th>Gruppe</th><th>Ergebnis</th></tr>
<tr><td>Bier 0,3 l</td><td>3,80</td><td>Getränk</td><td>Taste in Abbuchen und in der Bestellung unter Getränke</td></tr>
<tr><td>Schnitzel mit Pommes</td><td>14,50</td><td>Speise</td><td>Taste in der Bestellung unter Speisen</td></tr></table>
<p><b>+ Artikel</b> fügt eine Zeile hinzu, <b>✕</b> löscht sie, <b>↑ ↓</b> ändern die Reihenfolge. <b>Beispielliste einfügen</b> füllt eine fertige Liste (Bier, Wein, Cola, Bratwurst, Schnitzel …), die ihr ändert und kürzt. Wer lieber in Excel arbeitet: <b>Vorlage für Excel (CSV)</b> laden, ausfüllen, als CSV speichern und mit <b>Datei laden</b> einlesen. Zum Schluss <b>Speichern</b>. Nach dem nächsten Abgleich haben alle Geräte die Liste. Eine leere Liste bedeutet: Beträge werden von Hand eingetippt.</p>
<h2>C · Tische und Bereiche</h2>
<p>Am Terminal <i>Verwaltung → Tische und Bereiche</i>. Eine Zeile je Bereich: <b>Bereich</b> (zum Beispiel Saal) und die <b>Tische</b>, getrennt durch Komma. Eine Reihe schreibst du als <b>1-20</b>, mit Buchstaben <b>T1-T8</b>, auch Namen gehen (<i>Theke, Stammtisch</i>). <b>Beispiel einfügen</b> füllt eine fertige Liste, <b>Speichern</b> verteilt sie an alle Geräte. Die Bedienung wählt den Tisch damit per Tipp, und am Verkaufsgerät ist jeder Tisch einzeln aufrufbar.</p>
<h2>D · Alles prüfen</h2>
<table><tr><td>☐ Router und Laptop laufen, alle Geräte „online“</td><td>☐ Anlass eingetragen</td></tr>
<tr><td>☐ Karten gedruckt und gescannt</td><td>☐ Artikel und Preise gespeichert</td></tr>
<tr><td>☐ Anzeige am Eingang aufgebaut</td><td>☐ Notfallplan und Papierliste ausgedruckt</td></tr>
<tr><td>☐ Powerbanks, Kabel, Stifte</td><td>☐ Stick für die Sicherung am Ende</td></tr></table>
<div class="box gruen"><p><b>Probelauf:</b> Zwei Karten aufbuchen, mit dem Verkaufsgerät abbuchen, zurücknehmen, an der Anzeige ansehen, eine Bestellung aufnehmen und abhaken. Danach „Abend abschließen“ <b>nicht</b> ausführen. Zum Löschen der Testdaten <i>Einstellungen → Betrieb auf Null setzen</i>.</p></div>
${fuss(3, N)}</section>

<section class="seite"><h1>3 · Am Fest: Terminal<small>Der Laptop oder das Tablet an der Kasse.</small></h1>
<h2>Start (Übersicht)</h2>
<p>Der Reiter <b>Start</b> zeigt die Zahlen des Abends (geladen, verbraucht, ausgezahlt, Rest auf Karten), Knöpfe für die häufigsten Aufgaben und eine kurze Liste „Bereit?“. Offene Buchungen auf Geräten oder abgelehnte Buchungen stehen als Hinweis oben.</p>
<h2>Aufbuchen</h2>
${nr(1, 'Reiter <b>Aufbuchen</b>: Betrag eintippen (oder eine Schnelltaste: 5, 10, 20, 50 €).')}
${nr(2, 'Die Karte vor die Kamera halten, oder <b>Scannen</b> antippen. Das Ergebnis erscheint sofort mit dem neuen Guthaben.')}
<h2>Abbuchen</h2>
<p>Wie am Verkaufsgerät: Betrag oder Artikel antippen, Karte scannen. Trinkgeld und Aufrunden sind in den Einstellungen wählbar.</p>
<h2>Eine Karte öffnen</h2>
<p><i>Karten → Alle Karten → Karte antippen</i> zeigt Guthaben, Name und den Verlauf aller Buchungen mit Artikeln. Hier geht:</p>
${tab(['Aufgabe', 'Wie'], [
 ['Falsche Buchung', '<b>zurücknehmen</b> neben der Buchung. Jede Buchung, ohne Zeitlimit. Das Guthaben ist danach wieder da. Eine Rücknahme lässt sich nicht zurücknehmen.'],
 ['Karte verloren', '<b>Sperren</b>. Die Karte wird überall abgelehnt. Mit <b>Karte ersetzen</b> zieht das Guthaben auf eine neue Karte, die gedruckt wird.'],
 ['Karte gefunden', '<b>Karte einziehen (Fundkarte)</b>: Das Guthaben wird als Trinkgeld verbucht und auf alle verteilt, die an dem Abend gebucht haben. Die Karte bleibt gültig, steht aber auf 0. Vorher mit dem Gastgeber klären.'],
 ['Name ändern', 'Namensfeld in der Karte ändern. Der Name steht in Listen und Abrechnung.']])}
<h2>Auszahlung</h2>
<p>Reiter <b>Auszahlung</b>: Karte scannen, der Rest wird angezeigt, <b>Auszahlen</b> antippen und das Geld übergeben. Die Karte steht danach auf 0. Die Liste zeigt alle Karten mit Restguthaben. Mit „Abend abschließen“ (Seite 6) bleibt das Guthaben bestehen.</p>
${fuss(4, N)}</section>

<section class="seite"><h1>4 · Am Fest: Verkauf, Bestellung, Anzeige<small>Die Geräte der Bedienungen und der Gäste.</small></h1>
<h2>Verkauf (Handy der Bedienung)</h2>
${nr(1, 'Reiter <b>Abbuchen</b>. Entweder <b>Artikel antippen</b> (jedes Antippen zählt hoch, ↶ nimmt den letzten weg, „Leeren“ räumt alles) oder mit <b>123</b> den Betrag eintippen.')}
${nr(2, 'Die Karte scannen. Es erscheint, was abgebucht wurde, und was noch auf der Karte ist. Ein Ton und ein Signal bestätigen es.')}
${nr(3, '<b>Nur das Guthaben ansehen:</b> Karte scannen, ohne Betrag. Darunter lässt sich „Artikel dieser Karte“ aufklappen.')}
${nr(4, '<b>Falsch gebucht:</b> Reiter <b>Abrechnung</b>, bei der Buchung <b>zurücknehmen</b>. Das geht nur für die eigene letzte Buchung und innerhalb von <b>2 Minuten</b>. Danach nur am Terminal.')}
${nr(5, '<b>Ohne Verbindung</b> bucht das Gerät bis 20 € je Karte weiter („Offline gebucht“) und überträgt später von selbst. Bei „Unklar – nicht noch einmal buchen“ <b>nichts wiederholen</b>, das Terminal klärt es.')}
${nr(6, '<b>Tisch abrechnen:</b> Reiter <b>Tische</b>. Jeder Tisch ist eine Kachel (oben die Bereiche zum Filtern, grün = bereit zum Bezahlen). Kachel antippen: Oben steht groß die <b>Tischnummer</b>. Bezahlt werden kann nur, was <b>serviert</b> ist; alles andere ist grau. Je Posten mit <b>+ und −</b> einstellen, <b>wie viele</b> jetzt bezahlt werden: Bei drei Bier zahlt jeder Gast sein eigenes. Dann <b>Tisch …: Betrag mit Karte abbuchen</b>, die Karte scannen. Auf dem Abbuchen-Reiter steht oben die Tischnummer. Der Rest bleibt am Tisch offen. Ein Stück lässt sich nur einmal bezahlen, auch wenn zwei Geräte es versuchen.')}
<h2>Bestellung aufnehmen (Handy der Bedienung)</h2>
${nr(1, 'Reiter <b>Neu</b>: <b>Bereich</b> wählen (Saal, Terrasse …), dann den <b>Tisch antippen</b>. Ein roter Punkt am Tisch heißt: dort ist noch etwas offen. Für etwas anderes gibt es darunter ein freies Feld.')}
${nr(2, '<b>Getränke</b> oder <b>Speisen</b> wählen, Artikel antippen. <b>Wunsch</b> für Sonderwünsche, <b>+ Anderes</b> für etwas, das nicht auf der Liste steht (mit Name und <b>Preis</b>, damit der Tisch später abgerechnet werden kann).')}
${nr(3, '<b>Bestellung senden</b>. Ohne Verbindung wartet sie und geht später von selbst raus, nicht noch einmal bestellen.')}
${nr(4, 'Reiter <b>Bestellungen</b>: Stand je Gruppe (neu, in Arbeit, fertig). Ein Ton meldet „fertig“. Dann ausliefern und <b>Serviert ✔</b> antippen. Stornieren geht nur, solange die Küche nicht angefangen hat.')}
<h2>Bestellanzeige (Tablet an Theke und Küche)</h2>
<p>Filter oben: <b>Getränke</b> an der Theke, <b>Speisen</b> in der Küche, <b>Alle</b> für beides. Jeder Tisch ist eine Kachel mit Tischname und Wartezeit (grün, nach 5 Minuten gelb, nach 10 rot). Kommt am selben Tisch eine neue Bestellung dazu, steht sie <b>in derselben Kachel darunter</b>, durch einen Strich und eine eigene Überschrift („Bestellung #5“) getrennt. Je Gruppe: <b>Anfangen → Alles fertig → Abgeholt</b>. Zusätzlich hat <b>jeder Posten ein Kästchen</b>: antippen, wenn er fertig ist. Oben steht der Fortschritt („2 von 5“). Der erste Haken setzt die Gruppe auf „in Arbeit“, der letzte auf „fertig“. Mit ↶ einen Schritt zurück. Neue Bestellungen kommen mit Ton.</p>
<h2>Anzeige für Gäste</h2>
<p>Der Gast hält die Karte vor die Kamera. Eine kleine Animation läuft etwa 4 Sekunden, dann steht das Guthaben groß da. Sprache oben (DE, TR, EN). Die Karte ist nach 9 Sekunden wieder weg.</p>
${fuss(5, N)}</section>

<section class="seite"><h1>5 · Am Ende<small>Wenn die letzte Bestellung serviert ist.</small></h1>
<h2>A · Abrechnung</h2>
${nr(1, 'Alle Geräte verbinden und einen Moment warten, bis überall „online“ steht und keine Buchung offen ist.')}
${nr(2, '<i>Auszahlung</i>: Restbeträge der Gäste auszahlen (Seite 4).')}
${nr(3, '<i>Verwaltung → Abrechnung → Auswerten</i> zeigt Umsatz, Trinkgeld, aufgebucht, ausgezahlt, noch auf Karten, je Gerät und je Bediener, dazu <b>Verkauf nach Artikel</b>. Mit <b>Drucken</b> oder <b>Per Mail senden</b> weitergeben.')}
${nr(4, '<b>Zusammenfassung für den Gastgeber</b> druckt je Karte geladen, verbraucht, ausgezahlt, Rest, darüber die Summen und den Verbrauch nach Artikel. <b>als Tabelle (CSV)</b> speichert dieselben Zahlen für Excel.')}
<div class="box"><p>Es gilt immer: <b>Geladen = Verbraucht + Ausgezahlt + Eingezogen + Rest.</b> Stimmt das nicht, nach offenen Buchungen auf den Geräten suchen (Start zeigt sie an).</p></div>
<h2>B · Wie geht es weiter?</h2>
${tab(['Situation', 'Was tun'], [
 ['<b>Zweiter Abend mit denselben Karten</b>', '<i>Einstellungen → Abend abschließen</i>. Zur Bestätigung <b>ABEND ABSCHLIESSEN</b> eintippen, dann das <b>Administratorwort</b>. Die Abrechnung beginnt neu, <b>Karten und Guthaben bleiben</b> (auch Minusstände). Vorher lässt sich die Abrechnung drucken oder mailen. Bestellungen sind danach leer, die Artikel bleiben.'],
 ['<b>Alles vorbei</b>', '<i>Einstellungen → Betrieb auf Null setzen</i> (Administratorwort). Löscht Karten und Buchungen auf <b>allen Geräten</b>. Vorher legt die Ablage ein Archiv an. Optional beginnen die Kartennummern wieder bei 1.']])}
<h2>C · Sichern</h2>
${nr(1, 'Am Ende des Abends den Ordner <b>daten</b> auf dem Laptop auf einen <b>USB-Stick</b> kopieren (enthält den Bestand und die automatischen Sicherungen). Den Stick getrennt vom Laptop aufbewahren.')}
${nr(2, '<i>Verwaltung → Technik → Sicherungen</i> zeigt die Sicherungen der Ablage. Die Ablage legt alle 20 Minuten bei Änderungen eine an, die letzten zwölf bleiben.')}
<div class="box rot"><p><b>Nicht tun:</b> Das Programmfenster auf dem Laptop schließen, solange noch gebucht oder bestellt wird. Danach arbeiten die Geräte offline weiter, aber die Anzeige und die Bestellung stehen.</p></div>
${fuss(6, N)}</section>

<section class="seite"><h1>6 · Wenn etwas klemmt</h1>
${tab(['Du siehst', 'Das hilft'], [
 ['Gerät zeigt „ohne Verbindung“', 'Im richtigen WLAN? Läuft der Laptop und das Programmfenster? Adresse im Browser öffnen: kommt eine Infoseite, Seite im Gerät neu laden. Wenn nicht, Router und Laptop prüfen.'],
 ['Terminal: „Das Zugangswort stimmt nicht“', 'Terminal-Wort neu eintippen (Einstellungen → Technik → Ablage). Groß- und Kleinschreibung beachten. Das Wort steht im Programmfenster und in <b>config.json</b>.'],
 ['„Der Gerätebuchstabe … ist schon vergeben“', 'Meist löst das Gerät das selbst. Bleibt der Fehler: Einstellungen → Technik → Gerätezeichen anderen Buchstaben wählen, oder das alte Gerät am Terminal unter <i>Verwaltung → Technik → Gerät aus der Liste entfernen</i> löschen (Adminwort).'],
 ['Ein Handy ist kaputt', 'Ersatzgerät einrichten (Seite 2). Gebuchtes bleibt in der Ablage. Buchungen, die das alte Gerät nicht mehr übertragen konnte, stehen nur dort.'],
 ['Karte wird nicht gelesen', 'Licht an, Karte gerade halten, nicht knicken oder spiegeln. Die Nummer samt Prüfnummer (zum Beispiel T0042 und K7Q2) eintippen.'],
 ['Zertifikatswarnung kommt wieder', 'Nochmal <i>Erweitert → Weiter</i>. Ändert sich die Adresse des Laptops, die neue Adresse im Gerät öffnen.'],
 ['Kein Ton bei Bestellung oder Fertig', 'Glocke oben an? Lautstärke prüfen. Einmal auf die Seite tippen, der Browser schaltet den Ton erst nach einer Berührung frei.'],
 ['Buchungen fehlen oder sind doppelt', 'Nicht erneut buchen. Am Terminal die Karte öffnen und den Verlauf ansehen. <i>Verwaltung → Auswerten</i> zeigt Auffälligkeiten.'],
 ['Laptop abgestürzt', 'Programm neu starten. Die Daten sind im Ordner <b>daten</b>. Die Geräte verbinden sich selbst wieder. Wartende Bestellungen und Buchungen bleiben auf den Geräten.'],
 ['Laptop tot', 'Ordner <b>daten</b> und <b>config.json</b> auf einen anderen Rechner kopieren, das Programm starten, die neue Adresse in den Geräten öffnen. Oder: <i>Verwaltung → Technik → Sicherungen</i> einspielen (Adminwort).'],
 ['Gar nichts geht', 'Papierliste und Zettel benutzen, später nachbuchen (Notfallplan).']])}
<div class="box rot"><p><b>Wichtig:</b> Das Administratorwort nur selbst eintippen und niemandem verraten. Mit ihm lassen sich Geräte entfernen, Abende abschließen und alle Karten löschen.</p></div>
${fuss(7, N)}</section>

<section class="seite"><h1>7 · Betreuung<small>Für die Person, die das System aufbaut und pflegt.</small></h1>
<h2>Update einspielen (ohne Internet)</h2>
${nr(1, 'Das neue ZIP auf den Laptop bringen (USB-Stick).')}
${nr(2, 'Im Ordner der Ablage <b>ablage-server.mjs, ablage.gs</b> und den Ordner <b>app</b> ersetzen. <b>config.json</b> und den Ordner <b>daten</b> nicht anfassen.')}
${nr(3, 'Programm beenden (Strg+C) und neu starten. Auf den Geräten die Seite neu laden: Die Version steht oben im Terminal und Verkaufsgerät und unten links bei der Anzeige.')}
<p>Nicht mitten im Fest aktualisieren. Ablage und Apps immer zusammen ersetzen.</p>
<h2>Wörter und Rechte ändern (config.json)</h2>
<p>Die Datei <b>config.json</b> neben dem Programm lässt sich mit einem Texteditor öffnen. Nach dem Ändern das Programm neu starten und das Wort auf dem Terminal neu eintragen.</p>
${tab(['Eintrag', 'Bedeutung'], [
 ['<span style="font-family:monospace">wort_kasse</span>, <span style="font-family:monospace">wort_admin</span>', 'Terminal-Wort und Administratorwort. Beliebig änderbar.'],
 ['<span style="font-family:monospace">offene_rollen</span>', 'Aufgaben ohne Wort: verkauf, anzeige, order, kueche. Wird eine Aufgabe entfernt, braucht sie ein Wort (<span style="font-family:monospace">wort_verkauf</span> usw. eintragen). Dann beim Gerät das Wort eintragen.'],
 ['<span style="font-family:monospace">smtp</span>, <span style="font-family:monospace">bericht_an</span>', 'Mailserver und Empfänger für die Abrechnung per Mail. Ohne sie landet die Abrechnung im Ordner daten/abrechnungen.'],
 ['<span style="font-family:monospace">konstanten</span>', 'Feineinstellungen wie OFFLINE_LIMIT (Standard 2000 Cent) und MAX_GERAETE (Standard 6).']])}
<h2>Google statt Laptop</h2>
<p>Die Ablage kann auch in Google laufen (Adresse endet auf <b>/exec</b>). Dort braucht jede Aufgabe ein Wort, und Updates laufen über das Internet. Einrichtung und Veröffentlichung stehen in <i>docs/EINRICHTUNG-V2.md</i>.</p>
<h2>Zugangsdaten (ausfüllen, sicher aufbewahren)</h2>
<table class="z"><tr><th style="width:62mm">Was</th><th>Eintrag</th></tr>
<tr><td>Name des WLAN</td><td></td></tr><tr><td>WLAN-Passwort</td><td></td></tr><tr><td>Adresse der Ablage (https://…:8443/)</td><td></td></tr>
<tr><td>Terminal-Wort</td><td></td></tr><tr><td>Administratorwort</td><td></td></tr><tr><td>Ordner mit den Daten (Laptop)</td><td></td></tr><tr><td>Ansprechperson und Telefon</td><td></td></tr></table>
${fuss(8, N)}</section></body></html>`;

/* ---------------- Kurzkarten ---------------- */
const karte = (titel, unter, links, rechts, probleme, fusszeile) => `<section class="seite"><h1>${titel}<small>${unter}</small></h1>${links}${rechts || ''}<h2 style="margin-top:6mm">Wenn etwas klemmt</h2>${tab(['Du siehst', 'Das hilft'], probleme)}<div class="fuss"><span>Guthabenkasse · Kurzkarte</span><span>${fusszeile}</span></div></section>`;
const kurz = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Guthabenkasse – Kurzkarten</title><style>${STIL}body{font-size:10.6pt}</style></head><body>
${karte('Kurzkarte Verkauf', 'Abbuchen mit der Karte am Handy.',
`${nr(1, '<b>Abbuchen</b> (unterer Reiter). Entweder <b>Artikel antippen</b> (↶ nimmt den letzten weg, „Leeren“ räumt alles) oder mit <b>123</b> den Betrag eintippen.')}
${nr(2, 'Die <b>Karte vor die Kamera</b> halten (oder <b>Scannen</b>). Es erscheint, was abgebucht wurde, und was noch auf der Karte ist.')}
${nr(3, '<b>Nur ansehen:</b> Karte scannen, ohne Betrag. „Artikel dieser Karte“ lässt sich aufklappen.')}
${nr(4, '<b>Falsch gebucht?</b> Reiter <b>Abrechnung</b>, bei der Buchung <b>zurücknehmen</b>. Geht nur bei der eigenen letzten Buchung und nur <b>2 Minuten</b> lang. Danach zum Terminal.')}
${nr(5, '<b>Tisch abrechnen:</b> Reiter <b>Tische</b>, Kachel des Tisches antippen. Nur <b>servierte</b> Posten sind wählbar. Mit <b>+ und −</b> einstellen, wie viele Stück jetzt bezahlt werden (jeder Gast seine). <b>Abbuchen</b>, Karte scannen. Oben steht die Tischnummer.')}
${nr(6, '<b>Kein Netz?</b> Das Handy bucht bis 20 € je Karte weiter („Offline gebucht“). Bei „Unklar – nicht noch einmal buchen“ <b>nichts wiederholen</b>, zum Terminal gehen. Die Tische brauchen Netz.')}
<div class="box gruen"><p><b>Einrichten:</b> Adresse öffnen, <b>Verkauf</b> antippen, Optionen → Name der Bedienung. Ein Wort braucht es nicht.</p></div>`, '',
[['„Zu wenig Guthaben“', 'Dem Gast sagen, Terminal aufladen lassen. Nicht mit Aufrunden oder kleinerem Betrag überlisten.'], ['„Karte gesperrt“', 'Karte weglegen, Gast zum Terminal schicken.'], ['Karte wird nicht erkannt', 'Licht an, gerade halten. Nummer samt Prüfnummer eintippen.'], ['„ohne Verbindung“ oben rechts', 'WLAN prüfen. Weiter buchen (siehe 5). Die Buchungen gehen später von selbst raus.']], 'Seite 1 von 3')}
${karte('Kurzkarte Bestellung aufnehmen', 'Bestellungen am Tisch am Handy aufnehmen.',
`${nr(1, 'Reiter <b>Neu</b>: <b>Bereich</b> wählen, <b>Tisch antippen</b> (roter Punkt: dort ist noch etwas offen). Oder eine andere Bezeichnung eintippen.')}
${nr(2, '<b>Getränke</b> oder <b>Speisen</b> wählen, Artikel <b>antippen</b>. Jedes Antippen zählt eins hoch, mit − und + ändern.')}
${nr(3, '<b>Wunsch</b> neben dem Artikel für Sonderwünsche (ohne Zwiebeln). <b>+ Anderes</b> für etwas, das nicht auf der Liste steht (mit Preis). Der Hinweis unten gilt für die ganze Bestellung.')}
${nr(4, '<b>Bestellung senden</b>. „angekommen“ bestätigt es. Ohne Netz wartet sie und geht später von selbst raus. <b>Nicht nochmal bestellen.</b>')}
${nr(5, 'Reiter <b>Bestellungen</b>: Stand je Gruppe. Ein Ton meldet <b>fertig</b>. Dann abholen, ausliefern, <b>Serviert ✔</b> antippen.')}
${nr(6, '<b>Stornieren</b> geht nur, solange die Küche nicht angefangen hat. Danach in der Küche absagen.')}
<div class="status"><span class="st" style="background:#8a8f8b">neu</span><span class="st" style="background:#80621C">in Arbeit</span><span class="st" style="background:#1E5C3E">fertig</span><span class="st" style="background:#8a8f8b">serviert</span></div>
<div class="box gruen"><p><b>Einrichten:</b> Adresse öffnen, <b>Bestellung</b> antippen, Titel 5-mal antippen, „Bestellung aufnehmen“ wählen, Namen eintragen. Ein Wort braucht es nicht.</p></div>`, '',
[['„ohne Verbindung“', 'Bestellungen bleiben auf dem Handy und gehen bei „online“ raus. Das Gerät kann man ruhig neu laden.'], ['Artikel fehlen', 'Die Liste pflegt das Terminal (Verwaltung → Artikel und Preise), jede Zeile mit Gruppe.'], ['Kein Ton bei „fertig“', 'Einmal auf die Seite tippen, Glocke oben an, Lautstärke prüfen.'], ['Gar nichts geht', 'Bestellung auf Zettel schreiben und direkt zur Theke oder Küche bringen.']], 'Seite 2 von 3')}
${karte('Kurzkarte Theke und Küche', 'Bestellungen am Tablet abarbeiten.',
`${nr(1, 'Oben den Filter wählen: <b>Getränke</b> an der Theke, <b>Speisen</b> in der Küche, <b>Alle</b> für beides.')}
${nr(2, 'Jeder Tisch ist eine <b>Kachel</b>. Eine neue Bestellung kommt mit <b>Ton</b>, die Kachel blinkt. Kommt sie an einen Tisch mit offener Bestellung, steht sie <b>in derselben Kachel darunter</b>, durch eine eigene Überschrift getrennt.')}
${nr(3, 'Jeden Posten <b>antippen</b>, wenn er fertig ist (Kästchen mit Haken). Oben steht der Fortschritt, zum Beispiel „2 von 5“. Mit dem letzten Haken ist die Gruppe fertig, die Bedienung hört ein Signal. Alternativ <b>Anfangen</b> und <b>Alles fertig</b>.')}
${nr(4, '<b>Abgeholt</b>, wenn es weg ist. Das Ticket verschwindet, sobald alles im Filter abgeholt ist.')}
${nr(5, 'Falsch gedrückt? Mit <b>↶</b> geht es einen Schritt zurück.')}
${nr(6, 'Farbe oben am Ticket: <b style="color:#1E5C3E">grün</b> unter 5 Minuten, <b style="color:#B08D3C">gelb</b> bis 10, <b style="color:#93382B">rot</b> darüber. Fertige Tickets stehen gedämpft am Ende.')}
<div class="box gruen"><p><b>Einrichten:</b> Adresse öffnen, <b>Bestellung</b> antippen, Titel 5-mal antippen, „Bestellungen anzeigen“ wählen. Ein Wort braucht es nicht. Tablet fest aufstellen, Display nicht ausgehen lassen.</p></div>`, '',
[['Die Anzeige bleibt leer', '„online“ oben? Funktion „Bestellungen anzeigen“ gewählt (nicht „aufnehmen“)? Seite neu laden.'], ['Kein Ton', 'Einmal auf die Seite tippen, Glocke oben an, Lautstärke prüfen.'], ['Doppelte oder falsche Bestellung', 'Bei der Bedienung nachfragen, nicht abarbeiten. Absagen kann auch die Küche (Stornieren).'], ['Gar nichts geht', 'Bestellungen auf Zettel annehmen (Notfallplan).']], 'Seite 3 von 3')}
</body></html>`;

writeFileSync(HIER + 'Guthabenkasse-Anleitung.html', heft); writeFileSync(HIER + 'Guthabenkasse-Kurzkarten.html', kurz);
const b = await chromium.launch(); const p = await b.newPage();
for (const [n, erwartet] of [['Guthabenkasse-Anleitung', 8], ['Guthabenkasse-Kurzkarten', 3]]) {
  await p.goto('file://' + HIER + n + '.html');
  await p.pdf({ path: HIER + n + '.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
  const r = await p.evaluate(() => [...document.querySelectorAll('.seite')].map(s => s.scrollHeight > s.clientHeight + 1));
  console.log(n, r.length, 'Seiten, laufen über:', r.filter(Boolean).length ? r.map((x, i) => x ? i + 1 : '').filter(Boolean).join(',') : 'keine');
}
await b.close();
