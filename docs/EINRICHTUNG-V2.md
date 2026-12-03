# Guthabenkasse 2.0 – Terminal und Verkauf

Stand: Fassung 2.5.0. Steuerliche und rechtliche Fragen sind ausdrücklich nicht Gegenstand dieser Überarbeitung.

## Was neu ist

Aus der einen Datei sind zwei Programme geworden, die denselben Bestand nutzen:

| Programm | Datei | Wofür |
|---|---|---|
| **Terminal** | `guthabenkasse-terminal.html` | Aufbuchen, Abbuchen, Abfrage, Karten erstellen/drucken, Gästelisten, Stapel, Suche, Verlauf, Sperren/Ersetzen, Rücknahme/Korrektur, Geräteübersicht, Abschluss, Kassensturz, Sicherungen, erweiterte Einstellungen |
| **Verkauf** | `guthabenkasse-verkauf.html` | Nur Abbuchen und Abfragen, Schnellbeträge, Trinkgeld/Aufrunden (wählbar), eigene Buchungen, eigene Verkaufsabrechnung, Verbindungsanzeige |

Die Ablage (`ablage.gs`, Google Apps Script) ist jetzt der Wächter über das Guthaben: Sie nimmt jede Buchung an oder lehnt sie ab. Die Geräte zeigen „gebucht“ erst nach Bestätigung der Ablage – oder, wenn die Verbindung fehlt, ausdrücklich als **Offline-Buchung**.

| **Anzeige** | `guthabenkasse-anzeige.html` | Ein Gerät ohne Personal: Der Gast hält seine Karte vor die Kamera und sieht sein Guthaben (Deutsch, Türkisch, English). Zeigt nur den Bestand, bucht nichts, zählt nicht zu den drei Geräten. |

Weitere Dateien: `quelle/` (Kern + gemeinsame Schicht), `bauen/bauen.mjs` (erzeugt die beiden Programme), `sw.js` (Service Worker, hält beide Programme offline bereit), `manifest-terminal.webmanifest`, `manifest-verkauf.webmanifest`, Symbole (`icon-*.png` für das Terminal, `icon-verkauf-*.png` für Verkauf), `index.html` (Startseite mit zwei Links), `tests/`.

Neu bauen nach einer Änderung in `quelle/`: `node bauen/bauen.mjs`.

## Wo was liegt

* **Zentraler Bestand:** Datei `guthabenkasse-ablage.json` im Google Drive des Skript-Besitzers (wie bisher). Sicherungen daneben: `guthabenkasse-sicherung-…json`.
* **Auf jedem Gerät:** Browserspeicher (localStorage) **und** IndexedDB (zweite Kopie). Das Terminal behält den Speicherort der bisherigen Guthabenkasse (`guthabenkasse.v1`), das Verkaufsgerät hat einen eigenen.

## Einrichtung

### 1. Ablage (einmalig)
1. `ablage.gs` in ein neues Apps-Script-Projekt kopieren (Anleitung steht oben in der Datei).
2. Drei **verschiedene** Zugangswörter eintragen: `WORT_VERKAUF`, `WORT_KASSE`, `WORT_ADMIN`. Optional `BERICHT_AN` (Mail), `OFFLINE_LIMIT`.
3. Bereitstellen als Web-App (Ausführen als: ich; Zugriff: Jeder). Adresse (`…/exec`) merken.
4. **Wichtig bei Änderungen:** „Neue Version“ veröffentlichen, sonst läuft die alte weiter.

### 2. Terminal
1. `guthabenkasse-terminal.html` über die Internetadresse öffnen und „Zum Startbildschirm hinzufügen“.
2. Optionen → Ablage: Adresse und **Kassenwort** (`WORT_KASSE`) eintragen. Gerätezeichen (ein Buchstabe, z. B. `T`) und Name der Bedienung eintragen.
3. Verwaltung → Erweitert: Verwaltungs-PIN setzen (schützt am Gerät die Reiter Karten, Verwaltung, Optionen).

### 3. Verkaufsgerät
1. `guthabenkasse-verkauf.html` öffnen, installieren.
2. Optionen → Ablage: Adresse und **Verkaufswort** eintragen. Eigenes Gerätezeichen (z. B. `V`), Vorname der Bedienung.
3. Das Gerät lädt beim ersten Abgleich die Kartenliste. Ab dann: Betrag, scannen, fertig.

### 4. Zweites Verkaufsgerät
Wie 3, mit **anderem** Gerätezeichen (z. B. `W`). Insgesamt sind höchstens drei Geräte zugelassen (1 Terminal + 2 Verkauf). Ein viertes Gerät oder ein zweites mit demselben Buchstaben wird von der Ablage abgewiesen. Ein Gerät lässt sich unter Verwaltung → Erweitert (Administrator-Wort) aus der Liste entfernen.

## Karten und Guthaben der bisherigen Fassung
* Das Terminal liest den Bestand der bisherigen Guthabenkasse (0.12) am selben Browser sofort weiter: Karten, Namen, Buchungen, Prüfkette. Bestehende Buchungen werden beim ersten Abgleich der Ablage gemeldet (bereits bekannte erkennt sie an der Kennung und zählt sie nicht doppelt).
* Die vorhandene Ablagedatei wird beim ersten Zugriff von Version 2 automatisch übernommen (die Buchungen bekommen laufende Nummern der Ablage; nichts wird verändert).
* **Alte Karten** (`GK-A0007`) funktionieren weiter. **Neue Karten** tragen im QR-Code zusätzlich eine Prüfnummer (`GK-A0042-K7Q2`), die auf der Karte nicht ausgeschrieben steht. Das Verkaufsgerät bekommt die Prüfnummern von der Ablage nie zu sehen und kann deshalb nur gescannte Karten abbuchen, nicht erratene.
* Altgeräte mit Fassung 0.12 können weiter die alten Anweisungen (`holen`/`legen`) benutzen; empfohlen ist, alle Geräte umzustellen.

## Buchen
* **Schnellmodus:** Betrag eintippen, Karte scannen, Buchung läuft automatisch.
* **Sicherheitsmodus:** Karte scannen, Guthaben wird gezeigt, dann „Buchen“. Einstellung „Automatisch“: neue Bediener beginnen im Sicherheitsmodus und wechseln nach 10 Buchungen auf schnell.
* **Doppelbuchungsschutz:** Dieselbe Karte mit demselben Betrag innerhalb von 5 Sekunden wird nicht noch einmal gebucht; während einer laufenden Buchung sind weitere gesperrt.
* **Schneller Weg (Standard):** Das Ergebnis erscheint sofort; die Buchung ist auf dem Gerät gesichert und geht gleich danach an die Ablage. Lehnt die Ablage sie später ab (zum Beispiel Karte inzwischen gesperrt), erscheint eine Meldung, und die Buchung wird entfernt. Wer lieber erst die Bestätigung der Ablage sehen will, schaltet unter Verwaltung → Erweitert „Ergebnis erst zeigen, wenn die Ablage bestätigt hat“ ein (Verkaufsgerät: Einstellung am Terminal nicht verfügbar, dort gilt der schnelle Weg).
* **Ohne Verbindung (Offline-Strategie):** Das Verkaufsgerät darf je Karte bis zu einem Limit (Standard 20 €, einstellbar) offline abbuchen, sofern sein letzter Stand reicht. Begründung: Ein Fest ohne Netz soll weiterlaufen; das Risiko ist begrenzt. Die Ablage nimmt solche Buchungen später an; reicht das Guthaben dann nicht mehr (zwei Geräte), wird die Karte als **Überziehung** gekennzeichnet und im Abschluss rot ausgewiesen, nicht stillschweigend verworfen. Aufbuchen geht nur am Terminal.
* **Unklare Übertragung:** Bleibt die Antwort aus, fragt das Gerät mit derselben Buchungskennung noch einmal an (kein Risiko einer Doppelbuchung) und zeigt erst dann ein Ergebnis. Notfalls steht „Unklar – nicht noch einmal buchen“.

## Rücknahme (Storno)
Die Historie wird nie verändert: Eine Rücknahme ist eine Gegenbuchung mit fester Kennung `st-<Buchung>`, sie wirkt höchstens einmal (auch bei Doppelklick oder zwei Geräten). Eine Rücknahme lässt sich nicht zurücknehmen. Gerät, Bediener und Zeit stehen dabei. Das Verkaufsgerät darf nur seine **eigene letzte** Abbuchung innerhalb von 2 Minuten zurücknehmen. (Die frühere Funktion `nehmeZurueck()` konnte dieselbe Buchung mehrfach zurücknehmen; das ist behoben.)

## Neue Karten: erst ansehen, dann anlegen
Terminal → Karten → Anzahl oder Namen/Gästeliste → **Vorschau der Karten**. Die Karten erscheinen so, wie sie gedruckt würden; **nichts ist angelegt**. Dann **Anlegen und drucken**, **Nur anlegen** (drucken später über „Bestehende Karten nochmal drucken“) oder **Zurück** (nichts geschieht, die Eingaben bleiben).

## Bestehende Karten nochmal drucken
Terminal → Karten → **Bestehende Karten nochmal drucken**: Von/Bis (leer = alle aktiven Karten), optional nur Karten mit Guthaben. Nummer, Name und Prüfnummer bleiben; gesperrte und gelöschte Karten werden ausgelassen. Einzelne Karten: Karte antippen → „Karte nochmal drucken“.

## Auszahlung am Ende des Festes
Terminal → Reiter **Auszahlung**: Karte scannen oder Nummer tippen → Stand wird frisch abgeglichen → großer Knopf „12,50 € auszahlen“ → Betrag bar übergeben. Ändert sich das Guthaben dazwischen, wird der neue Betrag gezeigt und noch einmal bestätigt. Oben: noch auszuzahlen / Karten mit Guthaben / schon ausgezahlt; darunter die Liste aller Karten mit Restguthaben (filterbar). Ohne Verbindung geht es auch (mit Hinweis auf den alten Stand). Die Auszahlung ist eine Buchung „ausgezahlt“ (Abrechnung: „Ausgezahlte Restbeträge“, ändert den Umsatz nicht), zurücknehmbar, nur mit dem Kassenwort möglich.

## Rückseite der Karten
Schablone und Anleitung: `docs/kartenrueckseite/`. Im Terminal unter Karten → **Rückseite der Karten**: **Standard ist die Rückseite mit der Gebrauchsanleitung** (Deutsch/Englisch, ohne Anlass – für jede Veranstaltung nutzbar). Eigenes Bild wählen (optional), Passprobe drucken, Versatz einstellen, achtmal auf A4 drucken (Wenden an der langen Kante). Das Raster ist identisch mit der Vorderseite.

## Karte ersetzen / sperren
Am Terminal: Karten → Karte antippen → „Karte ersetzen“ (neue Nummer + Prüfnummer, Guthaben wird übertragen, alte Karte gesperrt, neue wird gedruckt) oder „Sperren“. Gesperrte Karten lehnt die Ablage bei jedem Gerät ab. Das Ersetzen braucht Verbindung.

## Abrechnung
Bewusst einfach: **Terminal → Verwaltung → Auswerten** zeigt die aktuellen Zahlen aus der Ablage (Umsatz netto, Trinkgeld, noch auf Karten, aufgebucht, abgebucht, zurückgenommen, Auszahlungen, Korrekturen, je Gerät und je Bediener) und, falls Geräte noch Buchungen nicht übertragen haben, einen Hinweis. Dazu **Drucken** und **Per Mail senden**. Es gibt keinen Abschluss mit Freigabe, keinen Kassensturz und keine Quittierungen; was in der Kasse liegt, wird nicht gegengerechnet. (Die Ablage kann das technisch noch – Kassenbuch, Geräte-Meldungen, Prüfung –, die Oberfläche bietet es nicht mehr an.)
**Verkauf → Abrechnung:** Anzahl, Betrag, Rücknahmen, Trinkgeld des eigenen Geräts, Verbindungsstatus, drucken.

## Abend abschließen (Karten und Guthaben bleiben)
**Terminal → Optionen → Abend abschließen.** Für Feste über mehrere Abende. Die Ablage archiviert die Buchungen des Abends (Archiv `…-abend.json`) und beginnt eine neue Abrechnung. Karten (Nummern, Prüfnummern, Sperren, Namen), Anlass und Geräte bleiben; jedes **Guthaben bleibt** als *Übertrag vom Vorabend* auf der Karte. Ein Übertrag zählt weder als Aufbuchung noch als Umsatz.
- **Minusstände** (nur auf Karten mit Namen möglich) bleiben auf der Karte, der Kunde schuldet sie weiter. Die Abrechnung zeigt sie als *Offene Posten*; sie werden als negativer Übertrag mitgenommen.
- **Ablauf:** Vorprüfung (Restguthaben, Minusstände, Geräte mit offenen Buchungen), Bestätigung, dann **ABEND ABSCHLIESSEN** eintippen, Administrator-Wort, danach auf Wunsch die Abrechnung drucken und/oder per Mail senden. Der Abschluss geht auch, wenn Geräte nicht alles übertragen haben: spät eintreffende Buchungen werden auf die Karten angewendet und in der neuen Abrechnung als *nachgereicht vom Vorabend* ausgewiesen.
- **Neues Fest (Betrieb auf Null)** löscht weiterhin alles einschließlich der Karten.
- Eine zeitliche Gültigkeit der Karten gibt es noch nicht (unbefristet).

## Karte einziehen (Fundkarte)
**Karten → Karte antippen → Karte einziehen (Fundkarte)**, nur mit Verbindung. Das Guthaben der Karte wird als Trinkgeld verbucht (Karte danach 0, bleibt gültig, doppeltes Antippen bucht nur einmal). Der Betrag wird **zu gleichen Teilen auf alle Vornamen verteilt, die in diesem Abend gebucht haben**; Cent-Reste bekommen die Namen der Reihe nach alphabetisch je einen Cent. Die Abrechnung zeigt Summe, Anteil und die Liste je Name. Fundkarten sind kein Umsatz.

## Startseite und Anzeige (2.7.0)
Die Startseite (`index.html`) bietet **Terminal, Verkauf und Anzeige** zur Auswahl; ein Gerät öffnet die Adresse einmal, wählt seine Aufgabe und bekommt dort wie bisher seine eigene App (die zuletzt gewählte Aufgabe ist hervorgehoben). Die Anzeige zeigt das Ergebnis jetzt groß über die ganze Fläche (das Kamerafenster bleibt unverändert). Nach dem Scannen läuft 3,6 Sekunden lang eine kleine Suchanimation (Männchen am Aktenschrank, „Ich suche Ihr Guthaben …“ in Deutsch, Türkisch, Englisch); erst danach erscheint der Betrag. Das überbrückt die Antwortzeit der Ablage.

## Zusammenfassung für den Gastgeber (2.9.0)
**Terminal → Verwaltung → Abrechnung → „Zusammenfassung für den Gastgeber“** druckt eine Übersicht (mehrere Seiten bei vielen Karten): oben Geladen, Verbraucht (davon Trinkgeld), Ausgezahlt (dazu eingezogen), Rest auf Karten, darunter je Karte Geladen, Verbraucht, Ausgezahlt und Rest. „Geladen“ enthält Übertrag, Korrekturen und umgebuchte Beträge, zurückgenommene Buchungen sind abgezogen, und es gilt Geladen = Verbraucht + Ausgezahlt + Eingezogen + Rest. **„als Tabelle (CSV)“** speichert dieselben Zahlen für Excel. Vorher gleicht das Terminal mit der Ablage ab; sind noch Buchungen offen, steht ein Hinweis auf dem Blatt.

## Artikel-Tasten (2.10.0, Skriptfassung 2.2; Anzeige je Karte 2.11.0)
**Terminal → Verwaltung → „Artikel und Preise“:** eine Tabelle zum Ausfüllen (Name, Preis €, Gruppe Getränk oder Speise), höchstens 30 Zeilen. **+ Artikel**, ✕ und ↑ ↓ ändern die Zeilen; **Beispielliste einfügen** füllt eine fertige Liste; **Vorlage für Excel (CSV)** lädt eine Vorlage herunter, die mit **Datei laden** (Spalten `Name;Preis;Gruppe`) wieder eingelesen wird. „Speichern“ braucht die Verbindung zur Ablage, das Kassenwort genügt. Danach erscheinen auf **allen Geräten im Reiter Abbuchen** Tasten mit Name und Preis, nach dem nächsten Abgleich.
- Antippen zählt hoch (Zahl an der Taste), der Betrag steht oben, **↶** nimmt den letzten Artikel weg, **Leeren** räumt alles. **123** blendet den Ziffernblock ein.
- Dann die Karte scannen wie gewohnt. Die Buchung merkt sich die Artikel; die Abrechnung zeigt **Verkauf nach Artikel** (Anzahl und Summe, Rücknahmen abgezogen), ebenso die Zusammenfassung für den Gastgeber und die Abrechnungsmail.
- Ändert jemand den Betrag danach von Hand, gilt der Warenkorb nicht mehr; die Buchung läuft dann ohne Artikel. Das Eintippen von Beträgen funktioniert weiter wie bisher. Offline gebuchte Artikel werden später mit übertragen.
- **Artikel einer Karte (2.11.0):** Im Terminal steht im Kartendetail (Karten → Alle Karten → Karte antippen) ein ausklappbarer Block „Artikel dieser Karte“ mit den Summen je Artikel und jeder Abbuchung mit ihren Artikeln; im Verlauf steht die Artikelzeile unter jeder Abbuchung. Auch wenn am Terminal oder Verkaufsgerät nur das Guthaben abgefragt wird (Karte scannen, kein Betrag), erscheint unter dem Bestand der ausklappbare Block „Artikel dieser Karte“. Zurückgenommene Abbuchungen sind durchgestrichen.
- Die Liste bleibt bei „Abend abschließen“ und „Neues Fest“ erhalten. Preise ändern sich nur für künftige Buchungen; alte behalten ihren Preis.
- **Wichtig:** Dafür braucht die Ablage die neue Fassung (Google: `ablage.gs` einfügen, Wörter neu eintragen, „Neue Version“ veröffentlichen; die Infoseite zeigt dann „Skriptfassung 2.2“; lokal: neues Paket).

## App „Bestellung“ (3.0.0, Skriptfassung 2.3)
Die vierte App `guthabenkasse-bestellung.html` (auf der Startseite „Bestellung“) nimmt Getränke- und Speisebestellungen am Handy auf und zeigt sie auf einem anderen Gerät (Theke/Küche). Sie hat mit den Guthabenkarten nichts zu tun, bezahlt wird wie bisher.
- **Zwei neue Zugangswörter** in der Ablage: `WORT_ORDER` (Bestellung aufnehmen) und `WORT_KUECHE` (Bestellanzeige: sehen und abhaken). Bei der lokalen Ablage entstehen sie in `config.json` von selbst (`wort_order`, `wort_kueche`). Bei Google in `ablage.gs` eintragen und „Neue Version“ veröffentlichen.
- **Einrichten:** Seite öffnen, fünfmal auf den Titel tippen. Funktion wählen (**Bestellung aufnehmen** oder **Bestellungen anzeigen**), Adresse (bei der lokalen Ablage vorbelegt), das passende Wort, bei der Bedienung den Namen. Das Wort entscheidet die Rechte: Mit dem Bestellwort kann man nicht abhaken, mit dem Anzeigewort nicht bestellen.
- **Artikel** kommen aus der Liste „Artikel und Preise“ am Terminal. Jede Zeile bekommt eine **Gruppe**: `Bier 0,3 l; 3,80; Getränk` oder `Schnitzel; 14,50; Speise` (ohne Angabe: Getränk). Die Gruppen sind die Reiter Getränke und Speisen.
- **Bedienung:** Tisch oder andere Bezeichnung eintragen (die letzten Tische stehen als Knöpfe bereit), Artikel antippen, bei Bedarf **Wunsch** (zum Beispiel „ohne Zwiebeln“), „+ Anderes“ für etwas, das nicht auf der Liste steht, optionaler Hinweis, **Bestellung senden**. Ohne Verbindung wird die Bestellung gemerkt und später gesendet. Im Reiter **Bestellungen** sieht man den Stand je Gruppe (neu, in Arbeit, fertig); bei „fertig“ erscheint **Serviert ✔**. Ein Ton meldet, wenn etwas fertig ist. Unberührte Bestellungen lassen sich stornieren.
- **Anzeige (Theke/Küche):** Tickets mit Tisch, laufender Nummer, Uhrzeit, Wartezeit (grün, gelb nach 5, rot nach 10 Minuten), Wünschen und Hinweis. Oben der Filter **Alle / Getränke / Speisen**. Je Gruppe ein großer Knopf: **Anfangen → Fertig → Abgeholt**, mit ↶ geht es einen Schritt zurück. Neue Bestellungen kommen mit Ton. Fertige Tickets stehen gedämpft am Ende.
- Die Geräte fragen die Ablage alle 3 Sekunden. Bei „Abend abschließen“ und „Neues Fest“ beginnt die Nummerierung neu; die alten Bestellungen sind im Archiv der Ablage.

## Vereinfachung (3.1.0, Skriptfassung 2.4)
- **Zwei Wörter statt sechs (lokale Ablage):** Nur das **Terminal-Wort** und das **Administratorwort** sind nötig. Verkauf, Anzeige, Bestellung aufnehmen und Bestellanzeige laufen ohne Wort; das Gerät nennt bei jeder Anfrage nur seine Aufgabe (`rolle`). Gesteuert wird das in `config.json` mit `offene_rollen` (Standard alle vier). Wer für eine Aufgabe doch ein Wort will, nimmt sie aus der Liste und trägt `wort_verkauf`, `wort_anzeige`, `wort_order` oder `wort_kueche` ein. Das Terminal (Kasse) und der Administrator sind nie offen. In `ablage.gs` (Google) entspricht dem die Zeile `var OFFENE_ROLLEN = [];`; sie bleibt dort leer, weil die Adresse im Internet steht.
- **Gerätezeichen automatisch:** Ein frisches Terminal beginnt mit `T`, ein frisches Verkaufsgerät mit `V`. Ist das Zeichen schon vergeben und hat das Gerät noch nichts gebucht und keine Karten gedruckt, wählt es selbst das nächste freie (`MAX_GERAETE` jetzt 6). Das Feld steht unter **Einstellungen → Technik**.
- **Technik eingeklappt:** Im Terminal steckt in **Verwaltung** (Geräteliste, Abgleich, Sicherungen, Erweitert) und in **Einstellungen** (Gerätezeichen, Ablage, Fassung) alles Technische in einem Bereich „Technik“. Sichtbar bleiben Abrechnung, Artikel und Preise, Anlass, Abend abschließen und Neues Fest.
- **Start-Reiter im Terminal:** Zahlen des Abends, Knöpfe für die häufigsten Aufgaben, Hinweis auf offene oder abgelehnte Buchungen und eine Liste „Bereit?“ (verbunden, Anlass, Karten, Artikel, weitere Geräte). Ein frisches Terminal ohne Karten und Buchungen öffnet mit diesem Reiter.
- **Startseite:** vier Aufgaben mit Erklärung, die zuletzt gewählte hervorgehoben.
- **Anleitung:** Heft und Kurzkarten in `docs/handbuch/` ersetzen die früheren Einzelblätter.

## Tische abrechnen und Posten abhaken (3.2.0, Skriptfassung 2.5)
- **Preise in der Bestellung:** Jede Position einer Bestellung trägt ihren Preis (aus der Artikelliste; bei „+ Anderes“ wird der Preis abgefragt).
- **Verkaufsgerät, Reiter „Tische“:** Zeigt alle Tische mit offenen Posten und der Summe (Bestellungen desselben Tisches sind zusammengefasst; die Groß- und Kleinschreibung zählt nicht). Tisch antippen, die zu zahlenden Posten ankreuzen (alle sind vorgewählt, für getrennte Rechnungen Häkchen wegnehmen; ein fehlender Preis lässt sich eintragen), **Mit Karte abbuchen** füllt den Reiter Abbuchen (Artikel und Betrag), dann die Karte scannen. Das Verkaufsgerät darf Bestellungen nur lesen.
- **Doppelt bezahlen ausgeschlossen:** Die Abbuchung nennt die bezahlten Posten (`best`). Die Ablage prüft, dass sie noch unbezahlt sind und die Summe stimmt, markiert sie als bezahlt und lehnt sonst ab („Ein Posten ist schon bezahlt“). Eine **Rücknahme** der Abbuchung gibt die Posten wieder frei. Bezahlt werden dürfen alle offenen Posten, auch solche, die die Küche noch nicht fertig hat.
- **Küche:** Jeder Posten hat ein Kästchen; der Fortschritt steht je Gruppe („2 von 5“). Der erste Haken setzt die Gruppe auf „in Arbeit“, der letzte auf „fertig“. Die Gruppenknöpfe **Anfangen, Alles fertig, Abgeholt** bleiben. Die Bedienung sieht die Haken in ihrer Liste, „bezahlt“ steht am Posten.
- Das Terminal hat den Reiter Tische nicht; es kann Abbuchungen wie bisher von Hand und mit Artikeln.

## Tischplan, Teilzahlung nach Menge, nur servierte Posten (3.3.0, Skriptfassung 2.6)
- **Tische und Bereiche** (Terminal → Verwaltung): Bereiche mit ihren Tischen (`1-20`, `T1-T8`, `Theke, Stammtisch`; höchstens 20 Bereiche und 300 Tische). Die Bestell-App zeigt sie als Bereichsreiter mit Tischknöpfen (roter Punkt = offen), die Tische am Verkaufsgerät als Kacheln mit Bereichsfilter. Tische ohne Plan, an denen bestellt wird, erscheinen unter „Sonstige“.
- **Bezahlen nach Menge:** Je Posten stellen `+` und `−` ein, wie viele Stück jetzt bezahlt werden. Bei 3 Bier zahlt jeder Gast sein eigenes. Die Ablage führt je Posten die bezahlte Menge; eine Rücknahme gibt nur die Menge dieser Buchung frei.
- **Nur Servierte:** Bezahlt werden darf nur ein Posten, dessen Gruppe auf „serviert“ steht (Bedienung: Serviert ✔, Küche: Abgeholt). Nicht servierte Posten sind grau und gesperrt; auch die Ablage lehnt sie ab („Ein Posten ist noch nicht serviert“).
- **Tischnummer immer sichtbar:** Beim Abrechnen steht sie groß im Tisch und oben auf dem Abbuchen-Reiter; sie wird an der Abbuchung gespeichert und steht in „Meine Abrechnung“.
- **Küche:** Eine Kachel je Tisch; weitere Bestellungen am selben Tisch stehen darin untereinander, mit eigener Überschrift.
- Frühere Fassung 3.2.0 erlaubte das Bezahlen auch nicht servierter Posten; das ist entfallen.

## Rollen
Die Rolle ergibt sich aus dem Zugangswort und wird **in der Ablage** geprüft, nicht nur in den Menüs: Verkauf darf abbuchen/abfragen/eigene letzte Buchung zurücknehmen; Kasse zusätzlich aufbuchen, Karten verwalten, Kassenbuch, Abschluss, Sicherung; Administrator zusätzlich Geräte, Einstellungen (Anschreiben, Offline-Limit), Wiederherstellen, neues Fest.

## Sicherungen
Die Ablage sichert sich automatisch (höchstens alle 20 Minuten bei Änderungen, die letzten 12 bleiben) und auf Knopfdruck. Wiederherstellen (Administrator): zuerst wird der jetzige Stand gesichert; ist die Ablage neuer als die Sicherung, fragt das Terminal ausdrücklich nach. Auf den Geräten: zwei Speicher + eine rotierende Kopie; beschädigte Daten werden erkannt und aus der Kopie geladen. Die bisherige Sicherungsdatei („Datei auf dieses Gerät speichern“) bleibt.

## Aufgeräumt
* Trinkgeld-Tasten und Aufrunden: eine Einstellung („Aus / Tasten / Tasten + Aufrunden“).
* Rolle „Nur Aufbuchen/Nur Abbuchen“ entfällt (jedes Programm hat seine Rolle).
* Licht/Ton/Vollbild unter „Weitere Geräteeinstellungen“ eingeklappt; manuelles Abgleichen unter „Erweitert“; der Abgleich läuft automatisch (alle 15 s, nach jeder Buchung, bei „wieder online“).
* Anschreiben (Minus) ist **standardmäßig aus**; Einschalten nur mit Administrator-Wort (Verwaltung → Erweitert).
* Tabellenimport: .xls, .xml (Excel 2003) und .html werden nicht mehr gelesen; .xlsx, .ods, .csv und Einfügen aus Excel bleiben.
* Das Verkaufsprogramm blendet Karten-, Druck- und Verwaltungsbereiche aus.

## Bekannte Einschränkungen
Siehe `docs/TESTBERICHT-V2.md` (ehrlich getrennt: tatsächlich getestet / nur theoretisch geprüft).
* Neue Bedienelemente sind nur auf Deutsch (Türkisch/Englisch kennen sie noch nicht; die bisherigen Texte bleiben übersetzt). Die Bedienungsanleitung (Stand 0.11) ist nicht auf 2.0 aktualisiert.
* Der Programmcode des Verkaufsgeräts enthält noch den gesamten Kern; gesperrt sind die Bedienelemente und – maßgeblich – die Rechte in der Ablage.
* Die PIN schützt nur die Oberfläche eines Geräts. Das Wort steht im Gerät gespeichert.
* Gerätekennung: Die Ablage bindet einen Buchstaben beim ersten Kontakt an einen Schlüssel; wer den Gerätespeicher löscht, braucht den Eintrag in der Geräteliste „entfernen“.

## Anzeigegerät für Gäste
1. Im Skript `WORT_ANZEIGE` eintragen (ein viertes, eigenes Wort), neue Version veröffentlichen.
2. Ein Tablet oder Handy am Tresen aufstellen (Kamera zum Gast), `guthabenkasse-anzeige.html` über https öffnen und installieren, Kamera erlauben.
3. **Fünf schnelle Tipps auf die Überschrift** öffnen die Einrichtung: Adresse der Ablage, Anzeige-Wort, Standardsprache, Kamera (vorn/hinten), Hinweis zur Rückgabe.
4. Der Gast hält die Karte vor, sieht das Guthaben 9 Sekunden lang und kann die Sprache wechseln (springt nach 45 Sekunden zurück).
Die Ablage erlaubt diesem Wort nur die Abfrage `bestand`: Nichts wird geschrieben, nichts anderes erlaubt, höchstens 30 Abfragen je Minute. Karten mit Prüfnummer lassen sich nur mit vollständigem QR-Inhalt abfragen. **Grenze:** Alte Karten ohne Prüfnummer fragt die Ablage allein über die Nummer ab; jemand, der das Anzeigegerät aufbricht und das Wort ausliest, könnte so (langsam) Nummern durchprobieren.

## Kamera wählen (Handy als Webcam am Rechner)
Terminal und Verkauf: Optionen → Weitere Geräteeinstellungen → **Kamera** (Liste der angeschlossenen Kameras, „Kameras suchen“ gibt die Kamera kurz frei, damit die Namen erscheinen). Neben jeder Kamera-Taste gibt es **⟲ Kamera**: wählt die nächste Kamera der Reihe. Die Wahl wird je Gerät gemerkt; ist die Kamera nicht mehr da, nimmt der Browser seine Standardkamera. Anzeige: **⟲ Kamera** unten rechts wechselt durch alle Kameras (bei nur einer: vorn/hinten); der Name steht neben der Versionsnummer.
Ein Handy wird am Rechner zur Kamera über den Webcam-Modus von Android 14 (USB-Einstellungen → Webcam) oder Apps wie DroidCam/Iriun/Camo (USB-Verbindung). Der Blitz des Handys ist darüber nicht nutzbar.

## Reiter Karten: Aufklappmenüs
Jede Überschrift im Reiter Karten (Übersicht, Neue Karten drucken, Karten vorab aufladen, Karten löschen, Rückseite der Karten, Bestehende Karten nochmal drucken, Alle Karten) ist ein Aufklappmenü: antippen öffnet den Bereich, nochmal antippen schließt ihn (Pfeil rechts). Zu Beginn ist alles zu; welche Bereiche offen sind, merkt sich das Gerät. Eine Datei auf „Neue Karten drucken“ ziehen oder eine Gästeliste laden öffnet diesen Bereich von selbst. Der Knopf „Abschluss drucken“ in der Übersicht-Zeile bleibt eigenständig.
