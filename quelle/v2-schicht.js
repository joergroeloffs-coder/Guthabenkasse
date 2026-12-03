/* ======================================================================
   Schicht Version 2: Terminal und Verkauf

   Diese Schicht steht hinter dem Kern der Guthabenkasse (0.12) und ersetzt
   oder umhüllt einzelne Funktionen. Der Kern bleibt wie er war: dieselben
   Buchungen, dieselbe Prüfkette, dieselben Karten. Neu ist, wer entscheidet:
   die Ablage (ablage.gs, Version 2) nimmt jede Buchung an oder lehnt sie ab,
   und ein Gerät zeigt „gebucht“ erst, wenn die Ablage es bestätigt hat oder
   die Buchung ausdrücklich als Offline-Buchung gekennzeichnet ist.

   MODUS ist "terminal" oder "verkauf" und wird beim Bauen eingesetzt.
   ====================================================================== */
var MODUS = "__MODUS__";
var OFFLINE_STANDARD = 2000;

/* Übersetzung der neuen Texte (Türkisch bitte gegenlesen) */
(function(){
  var W={"tr": {"S": {"Verwaltung": "Yönetim", "Abrechnung": "Hesap", "Buchen": "Onayla", "Abbrechen": "İptal", "Meine Abrechnung": "Hesabım"}, "J": {"Online": "Çevrimiçi", "Offline": "Çevrimdışı", "Keine Ablage": "Depo yok", "Gleicht ab …": "Eşitleniyor …", "offen": "açık", "Bucht …": "Kaydediliyor …", "Nicht gebucht": "Kaydedilmedi", "Karte gesperrt": "Kart engellendi", "Gerade erst gebucht": "Az önce işlendi", "Dieselbe Karte, derselbe Betrag – nicht noch einmal gebucht.": "Aynı kart, aynı tutar – tekrar işlenmedi.", "Guthaben ": "Bakiye ", " abbuchen?": " harcansın mı?", "Offline gebucht – wird übertragen, sobald Verbindung da ist": "Çevrimdışı işlendi – bağlantı gelince aktarılacak", "Unklar – nicht noch einmal buchen": "Belirsiz – tekrar işlem yapmayın", "Einen Moment, die letzte Buchung läuft noch.": "Bir saniye, son işlem sürüyor.", "Zurückgenommen": "Geri alındı", "Diese Buchung ist schon zurückgenommen": "Bu işlem zaten geri alındı", "Eine Rücknahme lässt sich nicht zurücknehmen": "Geri alma geri alınamaz"}}, "en": {"S": {"Verwaltung": "Admin", "Abrechnung": "Report", "Buchen": "Book", "Abbrechen": "Cancel", "Meine Abrechnung": "My report"}, "J": {"Online": "Online", "Offline": "Offline", "Keine Ablage": "No storage", "Gleicht ab …": "Syncing …", "offen": "pending", "Bucht …": "Booking …", "Nicht gebucht": "Not booked", "Karte gesperrt": "Card blocked", "Gerade erst gebucht": "Just booked", "Dieselbe Karte, derselbe Betrag – nicht noch einmal gebucht.": "Same card, same amount – not booked again.", "Guthaben ": "Balance ", " abbuchen?": " charge?", "Offline gebucht – wird übertragen, sobald Verbindung da ist": "Booked offline – will be sent when connected", "Unklar – nicht noch einmal buchen": "Unclear – do not book again", "Einen Moment, die letzte Buchung läuft noch.": "One moment, the last booking is still running.", "Zurückgenommen": "Reversed", "Diese Buchung ist schon zurückgenommen": "Already reversed", "Eine Rücknahme lässt sich nicht zurücknehmen": "A reversal cannot be reversed"}}};
  ["tr","en"].forEach(function(l){ for(var k in W[l]) for(var de in W[l][k]) if(SPRACHEN[l][k]) SPRACHEN[l][k][de]=W[l][k][de]; });
})();

/* ---- Fehlende Elemente (in der Verkaufs-App fehlen ganze Bereiche) ---- */
var _stumm = {};
$ = function (id) {
  var e = document.getElementById(id);
  if (e) return e;
  return _stumm[id] || (_stumm[id] = document.createElement("input"));
};

/* ---- Kartenform: GK-A0042 oder GK-A0042-K7Q2 (mit Prüfnummer) ---- */
KARTENFORM = /^(?:GK-?)?([A-Z])(\d{4,6})(?:-([A-Z0-9]{4}))?$/;
function kartenPruef(roh) {
  var m = KARTENFORM.exec(String(roh || "").trim().toUpperCase().replace(/\s+/g, ""));
  return m && m[3] ? m[3] : "";
}
function qrText(nr) {
  var k = db.karten[nr];
  return "GK-" + nr + (k && k.code ? "-" + k.code : "");
}
function zufallsText(n, alphabet) {
  var s = "", a = new Uint32Array(n);
  (window.crypto || window.msCrypto).getRandomValues(a);
  for (var i = 0; i < n; i++) s += alphabet.charAt(a[i] % alphabet.length);
  return s;
}
function pruefCodeNeu() { return zufallsText(4, "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"); }
neueId = function () {
  return Date.now().toString(36) + (db.geraet || "?") + zufallsText(6, "0123456789abcdefghijklmnopqrstuvwxyz");
};

/* ======================= Speichern: Browser + IndexedDB =======================
   Zwei Orte, damit ein Fehler an einem nicht alles kostet. Eine Buchung gilt
   als gespeichert, wenn mindestens einer bestätigt hat. */
var idbRef = null, idbEinmal = 0;
var speicherZustand = { ls: true, idb: null };
var KEY_ALT = "guthabenkasse.v1";
/* Das Terminal behält den Speicherort der bisherigen Guthabenkasse: Karten und Guthaben sind sofort da. */
KEY = MODUS === "terminal" ? "guthabenkasse.v1" : "guthabenkasse.verkauf.v2";

function idbOeffnen(fertig) {
  try {
    if (!window.indexedDB) { fertig(); return; }
    var r = indexedDB.open("guthabenkasse-" + MODUS, 1);
    r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
    r.onsuccess = function () { idbRef = r.result; fertig(); };
    r.onerror = r.onblocked = function () { fertig(); };
  } catch (e) { fertig(); }
}
function idbSchreiben(json, fertig) {
  if (!idbRef) { fertig(false); return; }
  try {
    var t = idbRef.transaction("kv", "readwrite");
    t.objectStore("kv").put(json, "db");
    t.oncomplete = function () { fertig(true); };
    t.onerror = t.onabort = function () { fertig(false); };
  } catch (e) { fertig(false); }
}
function idbLesen(fertig) {
  if (!idbRef) { fertig(null); return; }
  try {
    var q = idbRef.transaction("kv", "readonly").objectStore("kv").get("db");
    q.onsuccess = function () { fertig(q.result || null); };
    q.onerror = function () { fertig(null); };
  } catch (e) { fertig(null); }
}

var sichernZaehler = 0;
sichern = function () {
  standZaehler++; db.rev = (db.rev || 0) + 1;
  var json = JSON.stringify(db), ok = true;
  try { localStorage.setItem(KEY, json); } catch (e) { ok = false; nurImSpeicher = true; }
  speicherZustand.ls = ok;
  if (ok && (++sichernZaehler % 25) === 0) { try { localStorage.setItem(KEY + ".b", json); } catch (e) {} }
  var warte = { ls: ok, idb: null, fertig: [] };
  idbSchreiben(json, function (g) {
    speicherZustand.idb = g; warte.idb = g;
    if (!ok && !g) speicherWarnung();
    warte.fertig.forEach(function (f) { f(); });
  });
  sichern.letzter = warte;
  return ok;
};
/* Antwort erst, wenn gespeichert ist (oder klar ist, dass es nicht geht). */
function sichernBestaetigt() {
  var ok = sichern(), w = sichern.letzter;
  return new Promise(function (resolve) {
    if (ok || !idbRef) { resolve(ok); return; }   /* der Browserspeicher hat bestätigt: gespeichert */
    if (w.idb !== null) { resolve(ok || w.idb); return; }
    var fertig = false, t = setTimeout(function () { if (!fertig) { fertig = true; resolve(ok); } }, 2000);
    w.fertig.push(function () { if (fertig) return; fertig = true; clearTimeout(t); resolve(ok || w.idb); });
  });
}

function v2Felder(d) {
  if (!d.schluessel) d.schluessel = zufallsText(20, "abcdefghijklmnopqrstuvwxyz0123456789");
  if (typeof d.cursor !== "number") d.cursor = 0;
  if (typeof d.kv !== "number") d.kv = 0;
  if (!d.einst) d.einst = { offlineLimit: OFFLINE_STANDARD, anschreiben: false, anschreibenGrenze: 5000 };
  if (!Array.isArray(d.abgelehnt)) d.abgelehnt = [];
  if (!Array.isArray(d.ops)) d.ops = [];
  if (!d.modus) d.modus = "auto";
  if (d.bestaetigen === undefined) d.bestaetigen = false;
  if (!d.erfahren) d.erfahren = {};
  if (!d.geraeteListe) d.geraeteListe = [];
  if (d.v2Start === undefined) {
    d.v2Start = Date.now();
    /* Bestehende Buchungen ohne Nummer der Ablage gelten als übernommen: sie dürfen nicht an
       der Guthabenprüfung scheitern (frühere Fassungen kannten das Anschreiben). */
    d.buchungen.forEach(function (b) { if (!b.s) b.mig = 1; });
    if (!d.migriert) d.deckel = d.deckel > 0 && d.buchungen.length ? d.deckel : 0;
  }
  if (MODUS === "verkauf") d.rolle = "ab";
  else d.rolle = "beide";
  return d;
}

laden = function () {
  var roh = null;
  try { roh = localStorage.getItem(KEY); } catch (e) { nurImSpeicher = true; }
  var von = "";
  var d = null;
  if (roh) {
    try { d = JSON.parse(roh); } catch (e) { d = null; }
    if (!d) {
      try { var b = localStorage.getItem(KEY + ".b"); if (b) { d = JSON.parse(b); v2Meldung = "Beschädigte Daten: die letzte Sicherungskopie im Gerät wurde geladen."; } } catch (e) {}
    }
  }
  db = d ? migriere(d) : leereDaten();
  if (d && d.v2Start === undefined && d.buchungen && d.buchungen.length) { db.migriert = true; v2Meldung = "Bestand aus der bisherigen Guthabenkasse übernommen: " + d.buchungen.length + " Buchungen, " + Object.keys(d.karten || {}).length + " Karten."; }
  v2Felder(db);
};
var v2Meldung = "";

/* ======================= Rechte dieses Geräts ======================= */
function darfAufbuchen() { return MODUS === "terminal"; }

/* Anschreiben ist standardmäßig aus; die Ablage schaltet es für alle ein. */
deckelCent = function () {
  if (MODUS === "verkauf") return 0;
  if (wolkeBereit()) return db.einst && db.einst.anschreiben ? Math.max(0, Number(db.einst.anschreibenGrenze) || 0) : 0;
  return Math.max(0, Number(db.deckel) || 0);
};

/* ======================= Kamera wählen (zum Beispiel ein Handy als Webcam am Rechner) =======================
   Die Wahl wird gemerkt (db.kameraId). Ohne Wahl nimmt der Browser die hintere Kamera bzw. seine Standardkamera. */
(function () {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  var roh = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = function (c) {
    if (c && c.video && typeof db !== "undefined" && db.kameraId) {
      var v = typeof c.video === "object" ? Object.assign({}, c.video) : {};
      delete v.facingMode; v.deviceId = { ideal: db.kameraId };
      var neu = Object.assign({}, c, { video: v });
      return roh(neu).catch(function () { return roh(c); });      /* Kamera nicht mehr da: wie ohne Wahl */
    }
    return roh(c);
  };
})();
function kameraGeraete(freigeben) {
  var md = navigator.mediaDevices;
  if (!md || !md.enumerateDevices) return Promise.resolve([]);
  function lesen() { return md.enumerateDevices().then(function (l) { return l.filter(function (d) { return d.kind === "videoinput"; }); }); }
  return lesen().then(function (l) {
    if (l.length && l.every(function (d) { return !d.label; }) && freigeben) {
      /* ohne Freigabe nennt der Browser keine Namen: einmal kurz öffnen */
      return md.getUserMedia({ video: true }).then(function (st) { st.getTracks().forEach(function (t) { t.stop(); }); return lesen(); }, function () { return l; });
    }
    return l;
  });
}
function kameraWahlZeichnen(freigeben) {
  var sel = document.getElementById("kameraWahl"); if (!sel) return Promise.resolve();
  return kameraGeraete(freigeben).then(function (l) {
    var h = '<option value="">Automatisch (hintere bzw. Standardkamera)</option>';
    l.forEach(function (d, i) { h += '<option value="' + esc(d.deviceId) + '">' + esc(d.label || ("Kamera " + (i + 1))) + '</option>'; });
    sel.innerHTML = h; sel.value = db.kameraId || "";
    if (db.kameraId && sel.value !== db.kameraId) { sel.value = ""; }
    var i = document.getElementById("kameraInfo");
    if (i) i.textContent = l.length ? (l.length + (l.length === 1 ? " Kamera gefunden." : " Kameras gefunden.") + (l.every(function (d) { return !d.label; }) ? " Namen erscheinen nach „Kameras suchen“ (die Kamera wird dafür kurz freigegeben)." : "")) : "Keine Kamera gefunden.";
  });
}
function kameraNeuStarten() {
  var lief = liest, tab = kameraTab;
  if (liest) kameraAus();
  if (lief) setTimeout(function () { kameraUmschalten(tab); }, 250);
}
function kameraSetzen(id) { db.kameraId = id || ""; sichern(); kameraNeuStarten(); }
/* Die nächste Kamera der Reihe (Knopf ⟲ neben „Kamera“) */
function kameraWechseln() {
  kameraGeraete(true).then(function (l) {
    if (l.length < 2) { melden(l.length ? "Es ist nur eine Kamera angeschlossen." : "Keine Kamera gefunden."); return; }
    var i = -1; l.forEach(function (d, k) { if (d.deviceId === db.kameraId) i = k; });
    var n = l[(i + 1) % l.length];
    db.kameraId = n.deviceId; sichern(); kameraWahlZeichnen(false);
    melden("Kamera: " + (n.label || ("Nr. " + ((i + 1) % l.length + 1))));
    var lief = liest, tab = kameraTab;
    if (liest) kameraAus();
    setTimeout(function () { kameraUmschalten(lief ? tab : (document.getElementById("reiter-ab") && !document.getElementById("reiter-ab").classList.contains("hide") ? "ab" : "auf")); }, 250);
  });
}
function kameraKnoepfe() {
  ["btnKamera", "btnKamera2", "btnKamera3"].forEach(function (id) {
    var k = document.getElementById(id); if (!k || document.getElementById(id + "W")) return;
    var w = document.createElement("button"); w.type = "button"; w.id = id + "W"; w.className = "knopf"; w.title = "Andere Kamera wählen"; w.textContent = "⟲ Kamera";
    k.parentNode.insertBefore(w, k.nextSibling);
    w.addEventListener("click", function () { kameraWechseln(); });
  });
}

/* ======================= Reiter Karten: jede Überschrift ist ein Aufklappmenü =======================
   Alles ist zu Beginn zugeklappt; geöffnete Bereiche werden gemerkt. */
var AKK_KEY = "guthabenkasse.karten.offen";
var akkOffen = {};
try { akkOffen = JSON.parse(localStorage.getItem(AKK_KEY) || "{}") || {}; } catch (e) { akkOffen = {}; }
function akkName(k) { var h = k.querySelector(":scope > .titel h2"); return h ? h.textContent.trim() : ""; }
function akkSetzen(k, offen, merken) {
  k.classList.toggle("zu", !offen);
  var t = k.querySelector(":scope > .titel"); if (t) t.setAttribute("aria-expanded", offen ? "true" : "false");
  if (merken !== false) { akkOffen[akkName(k)] = !!offen; try { localStorage.setItem(AKK_KEY, JSON.stringify(akkOffen)); } catch (e) {} }
}
function akkOeffnen(name) {
  var sec = document.getElementById("reiter-karten"); if (!sec) return;
  Array.prototype.forEach.call(sec.querySelectorAll(":scope > .karte"), function (k) { if (akkName(k) === name || k.id === name) akkSetzen(k, true, false); });
}
function kartenAkkordeon() {
  var sec = document.getElementById("reiter-karten"); if (!sec) return;
  Array.prototype.forEach.call(sec.querySelectorAll(":scope > .karte"), function (k) {
    var t = k.querySelector(":scope > .titel"), inh = k.querySelector(":scope > .inhalt"); if (!t || !inh || t.getAttribute("data-akk")) return;
    t.setAttribute("data-akk", "1"); t.setAttribute("role", "button"); t.setAttribute("tabindex", "0");
    var pfeil = document.createElement("span"); pfeil.className = "akkPfeil"; pfeil.setAttribute("aria-hidden", "true"); pfeil.textContent = "▾"; t.appendChild(pfeil);
    akkSetzen(k, !!akkOffen[akkName(k)], false);
    var umschalten = function () { akkSetzen(k, k.classList.contains("zu")); };
    t.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("button, a, input, select, label") && !e.target.closest(".akkPfeil")) return; umschalten(); });
    t.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target === t) { e.preventDefault(); umschalten(); } });
  });
  /* eine Datei auf „Neue Karten“ ziehen: dann ist der Bereich gleich offen */
  var neu = document.getElementById("kartenDrucken");
  if (neu && !neu.getAttribute("data-akk-ziehen")) { neu.setAttribute("data-akk-ziehen", "1"); neu.addEventListener("dragenter", function () { akkSetzen(neu, true, false); }); }
}
var _gaesteSetzen = gaesteSetzen;
gaesteSetzen = function (name, blaetter) { _gaesteSetzen(name, blaetter); akkOeffnen("Neue Karten drucken"); };

/* ======================= Verbindung und Abgleich ======================= */
var sync = { kette: Promise.resolve(), laeuft: false, letzter: 0, fehler: "", online: null, serverFehler: "" };

function ausstehende() { return db.buchungen.filter(function (b) { return !b.s; }); }
function geraetInfo() {
  return { id: db.geraet, schluessel: db.schluessel, name: db.geraetName || ("Gerät " + db.geraet), bediener: db.bediener || "",
           ausstehend: ausstehende().length, version: VERSION, fehler: (sync.fehler || sync.serverFehler || "").slice(0, 100), offline: sync.online === false };
}
function nachZeit(ms) {
  return new Promise(function (_, nein) { setTimeout(function () { nein(new Error("Zeitüberschreitung")); }, ms); });
}
/* Das Verkaufsgerät kommt bei einer Ablage mit offenen Rollen ohne Zugangswort aus: es nennt nur seine Aufgabe */
wolkeBereit = function () { return !!(db.ablage && db.ablage.adresse && (db.ablage.wort || MODUS === "verkauf")); };
var _wolkeRufen = wolkeRufen;
wolkeRufen = function (q) { if (MODUS === "verkauf" && q && !q.rolle) q.rolle = "verkauf"; return _wolkeRufen(q); };

function syncJetzt(ms) {
  sync.kette = sync.kette.then(function () { return syncSchleife(ms); }, function () { return syncSchleife(ms); });
  return sync.kette;
}
function syncSchleife(ms) {
  var runde = 0, letzte = null;
  function nochmal() {
    return syncEinmal(ms).then(function (a) {
      letzte = a; runde++;
      if (a && a.ok && runde < 10 && ausstehende().length && a.angenommen > 0) return nochmal();
      return letzte;
    });
  }
  return nochmal();
}
function syncEinmal(ms) {
  if (!wolkeBereit()) return Promise.resolve({ keine: true, ergebnisse: {} });
  var neu = ausstehende().slice(0, 150).map(function (b) { var c = {}; for (var k in b) c[k] = b[k]; return c; });
  var kz = (db.kette && db.kette[db.geraet]) || { n: 0, k: "" };
  var req = { aktion: "sync", wort: db.ablage.wort, geraet: geraetInfo(), neu: neu, cursor: db.cursor || 0, kv: db.kv || 0, epoche: db.epoche || 0, meldung: { n: kz.n, k: kz.k } };
  sync.laeuft = true; zeichneStatus();
  /* Die Verarbeitung hängt an der Anfrage selbst, nicht am Warten: kommt die Antwort nach der
     Wartezeit doch noch, wird sie trotzdem verbucht (die Kennungen machen das gefahrlos). */
  var arbeit = wolkeRufen(req).then(function (a) {
    sync.laeuft = false; sync.online = true;
    if (a.fehler && a.geraetKonflikt && gerateZeichenWechseln()) {
      sync.serverFehler = ""; setTimeout(function () { syncJetzt(10000); }, 300);
      return { fehler: "Gerätezeichen gewechselt", ergebnisse: {} };
    }
    if (a.fehler) {
      sync.serverFehler = a.fehler; zeichneStatus();
      return { fehler: a.fehler, server: true, ergebnisse: {} };
    }
    sync.serverFehler = ""; sync.fehler = "";
    sync.letzter = Date.now(); db.letzterAbgleich = sync.letzter;
    var n = verarbeiteSync(a, neu);
    a.angenommen = n; a.ok = true;
    return sichernBestaetigt().then(function () {
      zeichneAlles(); zeichneStatus(); opsSenden();
      /* Waren Buchungen dabei und ist nun nichts mehr offen, die Ablage das gleich wissen lassen */
      if (neu.length && !ausstehende().length) setTimeout(function () { syncJetzt(10000); }, 400);
      return a;
    });
  }).catch(function (f) {
    sync.laeuft = false; sync.online = false; sync.fehler = String(f && f.message || f);
    zeichneStatus();
    return { netz: true, fehler: sync.fehler, ergebnisse: {} };
  });
  var frist = new Promise(function (resolve) {
    setTimeout(function () {
      if (!sync.laeuft) return;
      sync.online = false; sync.fehler = "Zeitüberschreitung"; zeichneStatus();
      resolve({ netz: true, fehler: "Zeitüberschreitung", ergebnisse: {} });
    }, ms || 15000);
  });
  return Promise.race([arbeit, frist]);
}

/* Das Gerätezeichen ist schon an ein anderes Gerät vergeben: solange dieses Gerät noch nichts gebucht und keine Karten gedruckt hat, wählt es selbst das nächste freie */
function gerateZeichenWechseln() {
  var z = db.geraet || "A";
  if (db.buchungen.some(function (b) { return b.geraet === z; }) || Object.keys(db.karten || {}).some(function (nr) { return nr.charAt(0) === z; })) return false;
  var folge = "VWXYZUSRPNMLKJHGFEDCBA", i = folge.indexOf(z), neu = folge.charAt((i + 1) % folge.length);
  if (i < 0) neu = "V";
  db.geraet = neu; db.kette = db.kette || {}; sichern(); melden("Gerätezeichen automatisch auf " + neu + " gestellt");
  var f = document.getElementById("geraet"); if (f) f.value = neu;
  return true;
}

/* Nach einem neuen Fest: nichts Altes auf Karten und Formularen */
function beschriftungLeeren() {
  db.anlass = { name: "", verein: "", zusatz: "", ts: Date.now() };
  try { $("kNamen").value = ""; $("kAnzahl").value = ""; $("gaesteDatei").value = ""; } catch (e) {}
  gaeste = null; try { zeichneGaeste(); } catch (e) {}
  try { $("kVorschau").textContent = ""; } catch (e) {}
}

function verarbeiteSync(a, gesendet) {
  var angenommen = 0, idx = {};
  /* neues Fest von einem anderen Gerät */
  if ((a.epoche || 0) > (db.epoche || 0) && a.epocheArt === "abend") {
    /* Abend abgeschlossen: Karten bleiben, Guthaben kommt als Übertrag; noch nicht übertragene Buchungen werden nachgereicht */
    db.buchungen = db.buchungen.filter(function (b) { return !b.s; });
    db.buchungen.forEach(function (b) { b.nach = 1; });
    db.cursor = 0; db.epoche = a.epoche;
    melden("Der Abend wurde abgeschlossen – neue Abrechnung");
  } else if ((a.epoche || 0) > (db.epoche || 0)) {
    var verloren = db.buchungen.filter(function (b) { return !b.s; });
    verloren.forEach(function (b) { db.abgelehnt.push({ id: b.id, karte: b.karte, cent: b.cent, art: b.art, zeit: b.zeit, grund: "aus einem früheren Fest", gesehen: false }); });
    db.buchungen = []; db.cursor = 0; db.kv = 0; db.epoche = a.epoche; db.karten = {}; db.geloescht = {};
    beschriftungLeeren(); db.anlass = a.anlass && (a.anlass.name || a.anlass.verein || a.anlass.zusatz) ? a.anlass : db.anlass;
    if (a.cursor && a.buchungen && a.buchungen.length === 0) db.cursor = 0;
    melden("Neues Fest übernommen");
  }
  db.buchungen.forEach(function (b) { idx[b.id] = b; });
  var res = a.ergebnisse || {}, abgelehntVorher = db.abgelehnt.length;
  Object.keys(res).forEach(function (id) {
    var r = res[id], b = idx[id]; if (!b) return;
    if (r.st === "ok" || r.st === "doppelt") {
      b.s = r.s; if (r.ueber) b.ueber = true; delete b.kc; if (r.st === "ok") angenommen++;
    } else if (r.st === "abgelehnt") {
      db.abgelehnt.push({ id: b.id, karte: b.karte, cent: b.cent, art: b.art, zeit: b.zeit, grund: r.grund || "abgelehnt", code: r.code || "", gesehen: false });
      db.buchungen = db.buchungen.filter(function (x) { return x.id !== id && !(x.zu === id && !x.s); });
      delete idx[id];
    }
  });
  if (db.abgelehnt.length > abgelehntVorher) {
    var z = db.abgelehnt[db.abgelehnt.length - 1];
    melden("Buchung von der Ablage abgelehnt: " + euro(Math.abs(z.cent)) + " · " + z.karte + " · " + z.grund); klingen("nein");
  }
  (a.buchungen || []).forEach(function (sb) {
    var l = idx[sb.id];
    if (l) { l.s = sb.s; if (sb.ueber) l.ueber = true; delete l.kc; }
    else if (!db.abgelehnt.some(function (x) { return x.id === sb.id; })) { db.buchungen.push(sb); idx[sb.id] = sb; }
  });
  if (a.zurueckgesetzt) {
    db.buchungen = db.buchungen.filter(function (b) { return !b.s || (a.buchungen || []).some(function (x) { return x.id === b.id; }); });
  }
  db.buchungen.sort(function (x, y) { return x.zeit - y.zeit; });
  db.cursor = a.cursor || db.cursor;
  if (a.karten) {
    var wartend = {};
    db.ops.forEach(function (o) { if (o.nr) wartend[o.nr] = 1; if (o.neu) wartend[o.neu] = 1; (o.karten || []).forEach(function (k) { wartend[k.nr] = 1; }); });
    Object.keys(a.karten).forEach(function (nr) { if (!wartend[nr]) db.karten[nr] = a.karten[nr]; else { var l = db.karten[nr] || {}; var s = a.karten[nr]; for (var f in s) if (f !== "name" && f !== "zusatz" && f !== "nts") l[f] = s[f]; db.karten[nr] = l; } });
    if (a.geloescht) Object.keys(a.geloescht).forEach(function (nr) { if (Math.abs(a.geloescht[nr]) > Math.abs(db.geloescht[nr] || 0)) db.geloescht[nr] = a.geloescht[nr]; });
    if (a.anlass && (a.anlass.ts || 0) >= ((db.anlass && db.anlass.ts) || 0) && (a.anlass.name || a.anlass.verein)) db.anlass = a.anlass;
  }
  db.kv = typeof a.kv === "number" ? a.kv : db.kv;
  if (a.einst) db.einst = a.einst;
  if (a.geraete) db.geraeteListe = a.geraete;
  if (a.nummernNeu !== undefined) db.nummernNeu = a.nummernNeu;
  try { artikelZeichnen(); } catch (e) {}
  return angenommen;
}

/* Hintergrund-Abgleich: nach Buchungen, alle 15 s, bei „wieder online“ */
wolkeAbgleichen = function () { return syncJetzt(15000); };
wolkeVormerken = function () {
  if (!wolkeBereit()) return;
  clearTimeout(wolkeMerker);
  wolkeMerker = setTimeout(function () { syncJetzt(15000); }, 800);
};
wolkeUhrStellen = function () {
  clearInterval(wolkeUhr); wolkeUhr = null;
  if (!wolkeBereit()) return;
  wolkeUhr = setInterval(function () { if (!document.hidden) syncJetzt(15000); }, 15000);
};
zeichneWolke = function () {
  var an = wolkeBereit();
  $("wolkeStand").textContent = an ? statusText() : "Keine Ablage eingetragen.";
  $("btnWolkeJetzt").disabled = !an || sync.laeuft;
};
wolkeSagen = function () { zeichneWolke(); };

function statusText() {
  var n = ausstehende().length;
  if (!wolkeBereit()) return "Keine Ablage eingetragen.";
  if (sync.serverFehler) return "Die Ablage lehnt ab: " + sync.serverFehler + (/Gerätebuchstabe/.test(sync.serverFehler) ? " – Lösung: unter Einstellungen → Technik → Gerätezeichen einen anderen Buchstaben wählen, oder das alte Gerät im Terminal unter Verwaltung → Technik entfernen." : "");
  var z = db.letzterAbgleich ? "Letzter Abgleich " + uhrzeit(db.letzterAbgleich) + " Uhr" : "Noch nicht abgeglichen";
  if (sync.online === false) return "Keine Verbindung · " + z + (n ? " · " + n + " Buchung(en) warten" : "");
  return z + (n ? " · " + n + " noch nicht übertragen" : " · alles übertragen");
}
function statusKlasse() {
  if (!wolkeBereit()) return "s-aus";
  if (sync.serverFehler) return "s-fehler";
  if (sync.online === false) return "s-offline";
  if (ausstehende().length || sync.laeuft) return "s-warte";
  if (db.abgelehnt.some(function (x) { return !x.gesehen; })) return "s-fehler";
  return "s-ok";
}
function zeichneStatus() {
  var n = ausstehende().length, k = statusKlasse(), t;
  if (k === "s-aus") t = _t("Keine Ablage");
  else if (k === "s-fehler") t = sync.serverFehler ? "!" : "! " + db.abgelehnt.filter(function (x) { return !x.gesehen; }).length;
  else if (k === "s-offline") t = _t("Offline") + (n ? " · " + n + " " + _t("offen") : "");
  else if (k === "s-warte") t = sync.laeuft ? _t("Gleicht ab …") : n + " " + _t("offen");
  else t = _t("Online");
  ["syncChip", "syncChip2"].forEach(function (id) {
    var e = document.getElementById(id); if (!e) return;
    e.className = "syncChip " + k; e.textContent = "● " + t; e.title = statusText();
  });
  var s = document.getElementById("statusZeile"); if (s) s.textContent = statusText();
}

/* ======================= Offene Aufträge (Karten anlegen, sperren, ersetzen) ======================= */
var opsLaeuft = false;
function opsSenden() {
  if (opsLaeuft || !wolkeBereit() || !db.ops.length) return Promise.resolve();
  opsLaeuft = true;
  function eins() {
    var o = db.ops[0];
    if (!o) { opsLaeuft = false; return Promise.resolve(); }
    var q = {}; for (var k in o) q[k] = o[k];
    q.aktion = "karten"; q.wort = (o.admin ? o.admin : db.ablage.wort); delete q.admin;
    q.geraet = { id: db.geraet };
    return Promise.race([wolkeRufen(q), nachZeit(12000)]).then(function (a) {
      if (a && (a.ok || a.schon)) { db.ops.shift(); sichern(); return eins(); }
      db.opsFehler = (a && a.fehler) || "abgelehnt";
      if (a && a.konflikte) db.opsFehler += " (" + a.konflikte.map(function (c) { return c.nr + ": " + c.grund; }).join(", ") + ")";
      if (a && a.verweigert) { opsLaeuft = false; return; }
      db.ops.shift(); sichern(); return eins();
    }).catch(function () { opsLaeuft = false; });
  }
  return eins().then(function () { opsLaeuft = false; zeichneAlles(); });
}
function opAnlegen(op) { db.ops.push(op); sichern(); return opsSenden(); }

var nurWiederdruck = false;
function codeSichern(nr) {
  var k = db.karten[nr] || (db.karten[nr] = { nr: nr, ts: Date.now() });
  /* Beim nochmaligen Drucken bleibt jede Karte, wie sie ist: auch eine Altkarte ohne Prüfnummer. */
  if (!k.code && MODUS === "terminal" && !nurWiederdruck) {
    k.code = pruefCodeNeu(); k.status = "aktiv";
    var e = { nr: nr, code: k.code };
    if (k.name) { e.name = k.name; e.zusatz = k.zusatz || ""; }
    db.ops.push({ was: "anlegen", karten: [e] });
  }
}
var _kartenBlatt = kartenBlatt;
kartenBlatt = function (nrs) {
  nrs.forEach(codeSichern);
  sichern(); opsSenden();
  return _kartenBlatt(nrs);
};
/* Neue Karten: erst ansehen, dann anlegen und/oder drucken. Vorher wird nichts angelegt. */
var kartenPlanMerker = null;
function kartenPlan() {
  var eintraege = kartenEintraege();
  if (gaeste && !eintraege.length) { melden(_t("Nichts angekreuzt oder die Liste ist leer")); return null; }
  var n = eintraege ? eintraege.length : parseInt($("kAnzahl").value, 10);
  if (!(n > 0 && n <= 1000)) { melden(_t("Anzahl zwischen 1 und 1000")); return null; }
  if (!/^[A-Z]$/.test(db.geraet || "")) { melden(_t("Erst ein Gerätezeichen eintragen")); return null; }
  var start = naechsteKartenNummer(), nrs = [], codes = {};
  for (var i = 0; i < n; i++) { var nr = nummerSchreiben(start + i); nrs.push(nr); codes[nr] = pruefCodeNeu(); }
  return { n: n, eintraege: eintraege, nrs: nrs, codes: codes };
}
/* Die Karten so zeichnen, wie sie gedruckt würden – ohne etwas zu speichern */
function kartenVorschauHtml(plan, anzahl) {
  var zeigen = plan.nrs.slice(0, anzahl), gesichert = {}, jetzt = Date.now();
  zeigen.forEach(function (nr, i) {
    gesichert[nr] = db.karten[nr];
    var e = plan.eintraege && plan.eintraege[i], k = { nr: nr, ts: jetzt, code: plan.codes[nr] };
    if (e && e.name) k.name = e.name; if (e && e.zusatz) k.zusatz = e.zusatz;
    db.karten[nr] = k;
  });
  try { return _kartenBlatt(zeigen); }
  finally { zeigen.forEach(function (nr) { if (gesichert[nr]) db.karten[nr] = gesichert[nr]; else delete db.karten[nr]; }); }
}
function kartenModalZu() { var m = document.getElementById("kartenModal"); if (m) m.remove(); kartenPlanMerker = null; }
function kartenModalZeigen(plan) {
  kartenModalZu(); kartenPlanMerker = plan;
  var m = document.createElement("div"); m.id = "kartenModal";
  m.style.cssText = "position:fixed;inset:0;z-index:50;background:rgba(10,20,14,.82);display:flex;align-items:center;justify-content:center;padding:10px";
  var von = plan.nrs[0], bis = plan.nrs[plan.nrs.length - 1];
  var namen = plan.eintraege ? plan.eintraege.length + " mit Namen" : "ohne Namen";
  m.innerHTML = '<div style="background:#FAF8F1;color:#10251A;border-radius:12px;max-width:760px;width:100%;max-height:96vh;display:flex;flex-direction:column;overflow:hidden">' +
    '<div style="padding:14px 16px 6px"><b style="font-size:18px">Vorschau: ' + plan.n + (plan.n === 1 ? ' neue Karte' : ' neue Karten') + '</b>' +
    '<div class="muted" style="font-size:13px;margin-top:2px">' + esc(kartenCode(von)) + (plan.n > 1 ? ' bis ' + esc(kartenCode(bis)) : '') + ' · ' + namen + (plan.n > 8 ? ' · gezeigt sind die ersten 8' : '') + '</div></div>' +
    '<div id="kartenModalBlatt" style="overflow:auto;padding:8px 10px;background:#E9EDE7;flex:1 1 auto"><div style="transform-origin:top left;width:178mm" id="kartenModalInnen">' + kartenVorschauHtml(plan, 8).replace(/break-after:page;page-break-after:always;?/g, '') + '</div></div>' +
    '<div style="padding:10px 14px;display:flex;gap:8px;flex-wrap:wrap;background:#FAF8F1">' +
    '<button class="knopf voll" id="kmAnlegenDrucken">Anlegen und drucken</button><button class="knopf" id="kmAnlegen">Nur anlegen</button><button class="knopf" id="kmZu">Zurück</button></div>' +
    '<div class="muted" style="font-size:12px;padding:0 14px 12px">„Anlegen“ trägt die Karten in die Kartenliste und die Ablage ein. Gedruckt werden kann auch später über „Bestehende Karten nochmal drucken“. Wer „Zurück“ wählt, hat nichts angelegt.</div></div>';
  document.body.appendChild(m);
  /* an die Bildschirmbreite anpassen */
  var innen = document.getElementById("kartenModalInnen"), breit = document.getElementById("kartenModalBlatt").clientWidth - 20;
  var natuerlich = innen.getBoundingClientRect().width;
  if (natuerlich > breit && breit > 0) { var f = breit / natuerlich; innen.style.transform = "scale(" + f + ")"; innen.style.marginBottom = (-(innen.getBoundingClientRect().height * (1 - f))) + "px"; }
}
function kartenAnlegen(plan, mitDruck) {
  var jetzt = Date.now(), ein = [];
  plan.nrs.forEach(function (nr, i) {
    var e = plan.eintraege && plan.eintraege[i];
    var k = db.karten[nr] = { nr: nr, ts: jetzt, code: plan.codes[nr], status: "aktiv" };
    if (e) { if (e.name) k.name = e.name; if (e.zusatz) k.zusatz = e.zusatz; k.nts = jetzt; }
    var op = { nr: nr, code: k.code }; if (k.name) { op.name = k.name; op.zusatz = k.zusatz || ""; } ein.push(op);
  });
  db.ops.push({ was: "anlegen", karten: ein });
  $("kNamen").value = ""; gaeste = null; $("gaesteDatei").value = ""; zeichneGaeste();
  sichern(); zeichneAlles(); opsSenden(); wolkeVormerken();
  kartenModalZu();
  if (mitDruck) { nurWiederdruck = true; try { drucken(_kartenBlatt(plan.nrs)); } finally { nurWiederdruck = false; } }
  else melden(plan.n + (plan.n === 1 ? " Karte angelegt" : " Karten angelegt") + " – drucken über „Bestehende Karten nochmal drucken“");
}
kartenDrucken = function () {
  /* Ein Gerät, das noch nie mit der Ablage gesprochen hat, kennt die vergebenen Nummern nicht und
     würde sie noch einmal vergeben. */
  if (wolkeBereit() && (sync.serverFehler || !db.letzterAbgleich)) {
    melden("Erst muss das Gerät sich mit der Ablage abgleichen" + (sync.serverFehler ? " (" + sync.serverFehler + ")" : "") + " – sonst werden Kartennummern doppelt vergeben.");
    return;
  }
  var plan = kartenPlan(); if (!plan) return;
  kartenModalZeigen(plan);
};
var _namen = nameSetzen;
nameSetzen = function (nr, text) {
  _namen(nr, text);
  if (wolkeBereit()) opAnlegen({ was: "name", nr: nr, name: kartenName(nr), zusatz: kartenZusatz(nr) });
};
var _zusatz = zusatzSetzen;
zusatzSetzen = function (nr, text) {
  _zusatz(nr, text);
  if (wolkeBereit()) opAnlegen({ was: "name", nr: nr, name: kartenName(nr), zusatz: kartenZusatz(nr) });
};

/* ======================= Buchen ======================= */
var kcMerker = {};
buchen = function (nr, cent, art, ref, stapel, spaeter, festeId) {
  if (MODUS === "verkauf" && (art === "auf" || art === "auszahlung" || art === "korrektur"))
    throw new Error("Dieses Gerät darf nicht aufbuchen.");
  if (!db.karten[nr]) db.karten[nr] = { nr: nr, ts: Date.now() };
  var b = { id: festeId || neueId(), karte: nr, cent: cent, art: art, zeit: Date.now(), geraet: db.geraet || "?" };
  if (db.bediener) b.wer = db.bediener;
  if (ref) b.ref = ref;
  if (stapel) b.stapel = stapel;
  if (kcMerker[nr]) b.kc = kcMerker[nr];
  if (!db.kette) db.kette = {};
  var kz = db.kette[b.geraet] || (db.kette[b.geraet] = { n: 0, k: "" });
  kz.n++; b.n = kz.n; b.k = kettenHash(kettenText(b, kz.k)); kz.k = b.k;
  db.buchungen.push(b);
  if (!spaeter) sichern();
  return b;
};

function offlineSumme(nr) {
  var s = 0;
  db.buchungen.forEach(function (b) { if (!b.s && b.karte === nr && b.cent < 0 && b.off) s += -b.cent; });
  return s;
}
function offlineErlaubt(nr, cent) {
  var grenze = db.einst && typeof db.einst.offlineLimit === "number" ? db.einst.offlineLimit : OFFLINE_STANDARD;
  var schon = offlineSumme(nr);
  return cent + schon <= grenze && saldo(nr) >= cent;
}

var buchtGerade = false, letzteBuchung = { roh: "", zeit: 0, cent: 0, tab: "" }, wartendeBestaetigung = null;

function aktuellerModus() {
  if (db.modus === "schnell" || db.modus === "sicher") return db.modus;
  if (ohneAblage()) return "schnell";
  var n = db.erfahren[db.bediener || "-"] || 0;
  return n >= 10 ? "schnell" : "sicher";
}
function erfahrungZaehlen() { var w = db.bediener || "-"; db.erfahren[w] = (db.erfahren[w] || 0) + 1; }

function bestaetigReihe() {
  var r = document.getElementById("bestaetigReihe");
  if (r) return r;
  r = document.createElement("div"); r.id = "bestaetigReihe"; r.className = "trinkReihe hide";
  var ref = document.getElementById("trinkReihe"); ref.parentNode.insertBefore(r, ref);
  return r;
}
function bestaetigAus() { var r = bestaetigReihe(); r.classList.add("hide"); r.innerHTML = ""; wartendeBestaetigung = null; }

buche = function (tab, roh) {
  var nr = kartenNummer(roh);
  if (MODUS === "verkauf" && tab === "auf") return;
  if (!nr) {
    urteil(tab, "b-nein", _t("Keine Guthabenkarte"), _t("Gelesen: ") + String(roh || "").slice(0, 40) + (String(roh || "").length > 40 ? " …" : ""));
    klingen("nein"); return;
  }
  if (istGeloescht(nr)) {
    urteil(tab, "b-nein", _t("Karte gelöscht"), kartenCode(nr) + _t(" gilt nicht mehr. Eine neue Karte nehmen."));
    klingen("nein"); return;
  }
  var kartenInfo = db.karten[nr];
  if (kartenInfo && kartenInfo.status === "gesperrt") {
    urteil(tab, "b-nein", _t("Karte gesperrt"), kartenCode(nr) + (kartenInfo.ersetztDurch ? " · ersetzt durch " + kartenInfo.ersetztDurch : "") + " – bitte am Terminal klären.");
    klingen("nein"); return;
  }
  if (MODUS === "verkauf" && !wolkeBereit()) {
    urteil(tab, "b-nein", "Keine Ablage", "Dieses Gerät braucht die Verbindung zur Ablage. Einstellungen → Technik → Ablage.");
    klingen("nein"); return;
  }
  var feldId = tab === "ab" ? "abBetrag" : "aufBetrag";
  if (tab === "ab") trinkVerbergen(); else $("begleichReihe").classList.add("hide");
  bestaetigAus();
  var cent = centAus($(feldId).value);
  if (isNaN(cent) && String($(feldId).value || "").trim() === "") cent = 0;
  if (cent === 0) { bestandZeigen(tab, nr); return; }
  if (!(cent > 0)) {
    urteil(tab, "b-nein", _t("Erst den Betrag"), _t("Mit dem Ziffernblock eintippen, dann scannen."));
    klingen("nein"); return;
  }
  if (cent > 50000 && !confirm(euro(cent) + " " + (tab === "ab" ? _t("abbuchen") : _t("aufbuchen")) + _t(" — stimmt das?"))) {
    urteil(tab, "b-nein", _t("Nicht gebucht"), _t("Betrag nicht bestätigt.")); klingen("nein"); return;
  }
  if (buchtGerade) { melden(_t("Einen Moment, die letzte Buchung läuft noch.")); return; }
  /* Doppelbuchungsschutz: dieselbe Karte, derselbe Betrag, wenige Sekunden später */
  var norm = String(roh || "").trim().toUpperCase();
  if (letzteBuchung.roh === norm && letzteBuchung.tab === tab && letzteBuchung.cent === cent && Date.now() - letzteBuchung.zeit < 5000) {
    urteil(tab, "b-offen", _t("Gerade erst gebucht"), _t("Dieselbe Karte, derselbe Betrag – nicht noch einmal gebucht."));
    klingen("nein"); if (istHandy()) { setPhase(tab, "ergebnis"); kameraAus(); } return;
  }
  kcMerker[nr] = kartenPruef(roh) || (MODUS === "terminal" ? "" : "");
  if (!kcMerker[nr]) delete kcMerker[nr];

  /* Sicherheitsmodus: erst Guthaben zeigen, dann bestätigen */
  if (tab === "ab" && aktuellerModus() === "sicher") {
    wartendeBestaetigung = { tab: tab, nr: nr, cent: cent, roh: norm, kc: kcMerker[nr] || "" };
    urteil(tab, "b-bestand", _t("Guthaben ") + euro(saldo(nr)), _t("Karte ") + kartenLabel(nr) + " · " + euro(cent) + _t(" abbuchen?"));
    var r = bestaetigReihe();
    r.innerHTML = '<span class="trinkTitel">Abbuchen ' + esc(euro(cent)) + '?</span>' +
      '<button data-bestaetigen="1"><b>' + _t("Buchen") + '</b></button><button data-bestaetigen="0"><b>' + _t("Abbrechen") + '</b></button>';
    r.classList.remove("hide");
    if (istHandy()) { setPhase("ab", "ergebnis"); kameraAus(); }
    return;
  }
  ausfuehren(tab, nr, cent, norm, kcMerker[nr] || "");
};

function ausfuehren(tab, nr, cent, norm, kc) {
  buchtGerade = true;
  if (kc) kcMerker[nr] = kc; else delete kcMerker[nr];
  var fertig = function () { buchtGerade = false; };
  var weiter = tab === "ab" ? abbuchenAusfuehren : aufbuchenAusfuehren;
  weiter(nr, cent).then(function (ok) {
    if (ok) letzteBuchung = { roh: norm, zeit: Date.now(), cent: cent, tab: tab };
    fertig();
  }, function (f) {
    fertig(); console.error(f);
    urteil(tab, "b-nein", _t("Nicht gebucht"), "Fehler: " + (f && f.message || f)); klingen("nein");
  });
}

/* Läuft die Ablage nicht: Terminal arbeitet wie in 0.12 rein lokal. */
function ohneAblage() { return !wolkeBereit() && MODUS === "terminal"; }

function ergebnisAbschluss(tab) {
  if (istHandy()) kameraAus();
  zeichneAlles();
  if (navigator.vibrate) navigator.vibrate(60);
}

function abbuchenAusfuehren(nr, cent) {
  /* Ist das Guthaben hier zu knapp, zuerst nachsehen, ob die Ablage mehr weiß (z. B. gerade aufgebucht). */
  var vorbereitung = Promise.resolve();
  if (saldo(nr) < cent && wolkeBereit()) {
    urteil("ab", "b-offen", "Prüft …", "Aktueller Stand wird geholt");
    vorbereitung = syncJetzt(5000);
  }
  return vorbereitung.then(function () {
    var vorher = saldo(nr);
    var erlaubt = vorher < cent ? minusErlaubt(nr, vorher - cent) : { ok: true };
    if (vorher < cent && !erlaubt.ok && erlaubt.titel) { urteil("ab", "b-nein", erlaubt.titel, erlaubt.text); klingen("nein"); return false; }
    if (vorher < cent && !erlaubt.ok) {
      var offlineHinweis = sync.online === false ? " · Stand von " + (db.letzterAbgleich ? uhrzeit(db.letzterAbgleich) : "?") + " (offline)" : "";
      urteil("ab", "b-nein", _t("Zu wenig Guthaben"), _t("Es fehlen ") + euro(cent - vorher) + _t(" · Guthaben ") + euro(vorher) + _t(" · Karte ") + kartenLabel(nr) + offlineHinweis);
      klingen("nein"); return false;
    }
    var tip = aufrundenTrinkgeld(cent), nichtGereicht = false;
    if (tip > 0 && vorher < cent + tip && !minusErlaubt(nr, vorher - cent - tip).ok) { tip = 0; nichtGereicht = true; }
    /* Ohne Verbindung nur bis zum Offline-Limit je Karte */
    if (wolkeBereit() && sync.online === false && !offlineErlaubt(nr, cent + tip)) {
      urteil("ab", "b-nein", "Ohne Verbindung nicht möglich", "Offline sind je Karte höchstens " + euro((db.einst && db.einst.offlineLimit) || OFFLINE_STANDARD) + " erlaubt · Karte " + kartenLabel(nr));
      klingen("nein"); return false;
    }
    var verkauf = buchen(nr, -cent, "ab", null, null, true), tb = null;
    if (wk.length && wkSumme() === cent) { verkauf.pos = wk.map(function (x) { return { n: x.n, p: x.p, a: x.a }; }); if (wkBest.length) verkauf.best = wkBest.map(function (r) { var c = { o: r.o, i: r.i, q: r.q }; if (r.p !== undefined) c.p = r.p; return c; }); if (wkTisch) verkauf.tisch = wkTisch; }
    if (anschreibenAn && vorher - cent < 0) verkauf.an = 1;
    if (tip > 0) { tb = buchen(nr, -tip, "trinkgeld", null, null, true); tb.zu = verkauf.id; if (verkauf.an) tb.an = 1; }
    return sichernBestaetigt().then(function (gespeichert) {
      if (!gespeichert) {
        db.buchungen = db.buchungen.filter(function (b) { return b !== verkauf && b !== tb; });
        urteil("ab", "b-nein", _t("Nicht gebucht"), "Das Gerät kann gerade nicht speichern."); klingen("nein"); return false;
      }
      var zeigen = function (notiz) {
        if (istHandy()) setPhase("ab", "ergebnis");
        trinkAnbieten(nr, verkauf.id, tip > 0, cent);
        if (saldo(nr) < 0) begleichAnbieten("ab", nr);
        ergebnisAb(nr, cent, tip, notiz || (nichtGereicht ? _t("zum Aufrunden reichte das Guthaben nicht") : ""));
        klingen("ab"); erfahrungZaehlen();
        if (wkTisch) melden(tischTitel(wkTisch) + " abgerechnet: " + euro(cent)); $("abBetrag").value = ""; wkLeeren(); if (MODUS === "verkauf") setTimeout(tischeLaden, 1500); anschreibenAn = false; schreibHinweisZeigen(); rundeHinweisZeigen();
        ergebnisAbschluss("ab");
      };
      if (ohneAblage()) { zeigen(""); return true; }
      if (!db.bestaetigen) {
        /* Schneller Weg: sofort zeigen, die Ablage erfährt es gleich danach. Dass der Gast schon bedient
           ist, zählt mehr als eine späte Ablehnung; ein Überziehen wird nur vermerkt. */
        verkauf.off = 1; if (tb) tb.off = 1; sichern(); zeigen(""); wolkeVormerken(); return true;
      }
      urteil("ab", "b-offen", _t("Bucht …"), euro(cent) + " · Karte " + kartenLabel(nr));
      if (istHandy()) setPhase("ab", "ergebnis");
      return bestaetigen(verkauf.id, 12000).then(function (st) {
        if (st.st === "ok" || st.st === "doppelt") { zeigen(st.ueber ? "Offline-Buchung überzieht die Karte" : ""); return true; }
        if (st.st === "abgelehnt") {
          var gr = st.code === "guthaben" ? "Zu wenig Guthaben" : st.grund;
          urteil("ab", "b-nein", st.code === "guthaben" ? _t("Zu wenig Guthaben") : "Nicht gebucht",
            (st.code === "guthaben" ? "Guthaben " + euro(st.saldo || 0) + " · " : "") + st.grund + " · Karte " + kartenLabel(nr));
          klingen("nein"); ergebnisAbschluss("ab");
          var a = db.abgelehnt[db.abgelehnt.length - 1]; if (a && a.id === verkauf.id) a.gesehen = true;
          zeichneStatus(); return false;
        }
        /* Ablage nicht erreichbar oder Antwort unklar */
        var summe = cent + tip;
        if (offlineErlaubt(nr, summe)) {
          verkauf.off = 1; if (tb) tb.off = 1; sichern();
          zeigen(_t("Offline gebucht – wird übertragen, sobald Verbindung da ist"));
          return true;
        }
        urteil("ab", "b-offen", _t("Unklar – nicht noch einmal buchen"),
          euro(cent) + " ist vorgemerkt, die Ablage antwortet nicht. Das Ergebnis wird geklärt, sobald die Verbindung wieder da ist. Karte " + kartenLabel(nr));
        klingen("nein"); ergebnisAbschluss("ab"); return false;
      });
    });
  });
}

/* Ergebnis genau dieser Buchung: erst abgleichen, bei Schweigen noch einmal (dieselbe ID, deshalb ungefährlich). */
function bestaetigen(id, ms) {
  function pruefe(a) {
    var r = a && a.ergebnisse && a.ergebnisse[id];
    if (r) return r;
    var b = db.buchungen.filter(function (x) { return x.id === id; })[0];
    if (b && b.s) return { st: "ok", s: b.s };
    var ab = db.abgelehnt.filter(function (x) { return x.id === id; })[0];
    if (ab) return { st: "abgelehnt", grund: ab.grund, code: ab.code, saldo: saldo(ab.karte) };
    return null;
  }
  return syncJetzt(ms).then(function (a) {
    var r = pruefe(a); if (r) return r;
    if (a && a.server) return { st: "unklar", grund: a.fehler };
    return syncJetzt(8000).then(function (a2) { return pruefe(a2) || { st: "unklar" }; });
  });
}

function aufbuchenAusfuehren(nr, cent) {
  var neu = !db.karten[nr];
  var b = buchen(nr, cent, "auf", null, null, true);
  return sichernBestaetigt().then(function (gespeichert) {
    if (!gespeichert) {
      db.buchungen = db.buchungen.filter(function (x) { return x !== b; });
      urteil("auf", "b-nein", "Nicht gebucht", "Das Gerät kann gerade nicht speichern."); klingen("nein"); return false;
    }
    var zeigen = function (notiz) {
      if (istHandy()) setPhase("auf", "ergebnis");
      urteil("auf", notiz ? "b-offen" : "b-auf", _t("Guthaben ") + euro(saldo(nr)),
        _t("Aufgebucht ") + euro(cent) + _t(" · Karte ") + kartenLabel(nr) + (neu ? _t(" · neu angelegt") : "") + (notiz ? " · " + notiz : ""));
      klingen("auf"); $("aufBetrag").value = ""; db.aufBetrag = ""; sichern(); ergebnisAbschluss("auf");
    };
    if (ohneAblage()) { zeigen(""); return true; }
    if (!db.bestaetigen) { zeigen(""); wolkeVormerken(); return true; }
    urteil("auf", "b-offen", _t("Bucht …"), euro(cent) + " · Karte " + kartenLabel(nr));
    if (istHandy()) setPhase("auf", "ergebnis");
    return bestaetigen(b.id, 12000).then(function (st) {
      if (st.st === "ok" || st.st === "doppelt") { zeigen(""); return true; }
      if (st.st === "abgelehnt") {
        urteil("auf", "b-nein", "Nicht gebucht", st.grund + " · Karte " + kartenLabel(nr)); klingen("nein");
        var a = db.abgelehnt[db.abgelehnt.length - 1]; if (a && a.id === b.id) a.gesehen = true;
        ergebnisAbschluss("auf"); return false;
      }
      zeigen("noch nicht in der Ablage – wird übertragen");
      return true;
    });
  });
}

/* Trinkgeld und Begleichen: lokal sofort gesichert, der Abgleich folgt */
var _trinkgeldBuchen = trinkgeldBuchen;
trinkgeldBuchen = function (cent) {
  var v = letzterVerkauf; if (!v || !(cent > 0)) return;
  if (saldo(v.nr) < cent) { melden(_t("Dafür reicht das Guthaben nicht")); return; }
  var t = buchen(v.nr, -cent, "trinkgeld", null, null, true); t.zu = v.id;
  sichernBestaetigt().then(function (ok) {
    if (!ok) { db.buchungen = db.buchungen.filter(function (x) { return x !== t; }); melden("Nicht gespeichert"); return; }
    trinkVerbergen(); ergebnisAb(v.nr, v.cent, cent, ""); klingen("ab"); zeichneAlles(); wolkeVormerken();
    if (navigator.vibrate) navigator.vibrate(40);
  });
};

/* Bestätigungsknöpfe des Sicherheitsmodus */
function v2Klick(e) {
  var t = e.target.closest ? e.target.closest("[data-bestaetigen]") : null;
  if (!t) return;
  var w = wartendeBestaetigung; if (!w) return;
  if (t.getAttribute("data-bestaetigen") === "1") {
    bestaetigAus(); klangWecken();
    ausfuehren(w.tab, w.nr, w.cent, w.roh, w.kc);
  } else {
    bestaetigAus(); urteilBereit(w.tab, "Abgebrochen – nichts gebucht."); setPhase(w.tab, "eingabe");
  }
}

/* ======================= Rücknahme (Storno) ======================= */
var stornoLaeuft = {};
nehmeZurueck = function (id) {
  var b = db.buchungen.filter(function (x) { return x.id === id; })[0];
  if (!b) return;
  if (b.art === "storno") { melden(_t("Eine Rücknahme lässt sich nicht zurücknehmen")); return; }
  if (db.buchungen.some(function (x) { return x.art === "storno" && x.ref === id; })) { melden(_t("Diese Buchung ist schon zurückgenommen")); return; }
  if (stornoLaeuft[id]) return;
  var wirkung = saldo(b.karte) - b.cent, erzwingen = false;
  if (wirkung < 0) {
    if (MODUS === "verkauf" || !confirm(_t("Das lässt die Karte mit ") + eur(wirkung) + _t(" € im Minus zurück. Trotzdem?"))) { melden("Das Guthaben reicht für die Rücknahme nicht"); return; }
    erzwingen = true;
  }
  stornoLaeuft[id] = 1;
  var s = buchen(b.karte, -b.cent, "storno", b.id, null, true, "st-" + b.id);
  if (erzwingen) s.erzwingen = true;
  sichernBestaetigt().then(function (ok) {
    if (!ok) { db.buchungen = db.buchungen.filter(function (x) { return x !== s; }); delete stornoLaeuft[id]; melden("Nicht gespeichert"); return; }
    zeichneAlles();
    if (ohneAblage()) { delete stornoLaeuft[id]; melden(_t("Zurückgenommen")); return; }
    bestaetigen(s.id, 12000).then(function (st) {
      delete stornoLaeuft[id];
      if (st.st === "ok" || st.st === "doppelt") melden(_t("Zurückgenommen"));
      else if (st.st === "abgelehnt") melden("Nicht zurückgenommen: " + st.grund);
      else melden("Rücknahme vorgemerkt – wird übertragen");
      zeichneAlles();
    });
  });
};

/* ======================= Rollen, Reiter, Sprache der Oberfläche ======================= */
var pinFrei = false;
function pinPruefen() {
  if (MODUS !== "terminal" || !db.pin || pinFrei) return true;
  var e = prompt("Verwaltung – PIN eingeben:");
  if (e === null) return false;
  if (kettenHash("pin|" + e) === db.pin) { pinFrei = true; setTimeout(function () { pinFrei = false; }, 600000); return true; }
  melden("PIN stimmt nicht"); return false;
}
var _reiterZeigen = reiterZeigen;
reiterZeigen = function (name) {
  if (MODUS === "terminal" && (name === "karten" || name === "verwaltung" || name === "einstellungen") && !pinPruefen()) return;
  _reiterZeigen(name);
  ["verwaltung", "meine", "auszahlung", "uebersicht", "tische"].forEach(function (r) {
    var e = document.getElementById("reiter-" + r); if (e) e.classList.toggle("hide", r !== name);
  });
  if (name === "verwaltung") zeichneVerwaltung();
  if (name === "uebersicht") zeichneUebersicht();
  if (name === "tische") { zeichneTische(); tischeLaden(); }
  if (name === "meine") zeichneMeine();
  if (name === "auszahlung") zeichneAuszahlung();
};
rolleAnwenden = function () {
  var zeigen = MODUS === "verkauf" ? { ab: true, tische: true, meine: true, einstellungen: true }
                                   : { uebersicht: true, auf: true, ab: true, auszahlung: true, karten: true, verwaltung: true, einstellungen: true };
  document.querySelectorAll("nav button").forEach(function (b) { b.classList.toggle("hide", !zeigen[b.getAttribute("data-reiter")]); });
  var jetzt = document.querySelector('nav button[aria-current="true"]');
  var name = jetzt && jetzt.getAttribute("data-reiter");
  if (!name || !zeigen[name]) reiterZeigen(MODUS === "verkauf" ? "ab" : "auf");
};
var _kompakt = kompaktAnwenden;
kompaktAnwenden = function () {
  var an = db.kompakt !== false && istHandy() && (aktiverReiter === "auf" || aktiverReiter === "ab");
  _kompakt();
  zeichneStatus();
};

/* Trinkgeld und Aufrunden in einer Einstellung */
function trinkModus() { return db.trink === false ? "aus" : (db.aufrunden ? "beides" : "tasten"); }
function trinkModusSetzen(m) {
  db.trink = m !== "aus"; db.aufrunden = m === "beides"; sichern(); zeichneEinstellungen(); rundeHinweisZeigen();
}
var _zeichneEinst = zeichneEinstellungen;
zeichneEinstellungen = function () {
  _zeichneEinst();
  document.querySelectorAll("#wahlTrinkModus button").forEach(function (b) {
    b.setAttribute("aria-pressed", b.getAttribute("data-tm") === trinkModus() ? "true" : "false");
  });
  document.querySelectorAll("#wahlModus button").forEach(function (b) {
    b.setAttribute("aria-pressed", b.getAttribute("data-modus") === (db.modus || "auto") ? "true" : "false");
  });
  var kw = document.getElementById("kameraWahl"); if (kw && !kw.options.length) kameraWahlZeichnen(false);
  var gn = document.getElementById("geraetName"); if (gn && document.activeElement !== gn) gn.value = db.geraetName || "";
  var mi = document.getElementById("modusInfo");
  if (mi) mi.textContent = "Jetzt gilt: " + (aktuellerModus() === "schnell" ? "Schnellmodus" : "Sicherheitsmodus") +
    ((db.modus || "auto") === "auto" ? " (Automatik: neue Bediener beginnen im Sicherheitsmodus, nach 10 Buchungen schnell)" : "");
};

/* ======================= Verkauf: eigene Abrechnung ======================= */
function eigeneZahlen() {
  var idx = {}, z = { anzahl: 0, abgebucht: 0, zurueck: 0, trinkgeld: 0, stornos: 0 };
  db.buchungen.forEach(function (b) { idx[b.id] = b; });
  db.buchungen.forEach(function (b) {
    if (b.geraet !== db.geraet) return;
    if (b.art === "ab") { z.anzahl++; z.abgebucht += -b.cent; }
    else if (b.art === "trinkgeld") z.trinkgeld += -b.cent;
    else if (b.art === "storno") { z.stornos++; var o = idx[b.ref]; if (o && o.art === "ab") z.zurueck += b.cent; else if (o && o.art === "trinkgeld") z.trinkgeld -= b.cent; }
  });
  z.netto = z.abgebucht - z.zurueck;
  return z;
}
function zeichneMeine() {
  var e = document.getElementById("meineInhalt"); if (!e) return;
  var z = eigeneZahlen(), zurueck = {};
  db.buchungen.forEach(function (b) { if (b.art === "storno") zurueck[b.ref] = true; });
  var eigene = db.buchungen.filter(function (b) { return b.geraet === db.geraet && b.art !== "storno"; }).sort(function (a, b) { return b.zeit - a.zeit; });
  var letzte = eigene[0];
  var zeilen = eigene.slice(0, 12).map(function (b) {
    var kann = letzte && b.id === letzte.id && !zurueck[b.id] && (b.art === "ab" || b.art === "trinkgeld") && Date.now() - b.zeit < 110000;
    return '<div class="zeile"><span class="zeit">' + uhrzeit(b.zeit) + '</span><span>' + esc(namenText(b.art)) + (zurueck[b.id] ? ' <span class="muted">(zurückgenommen)</span>' : '') +
      ' <span class="muted">· ' + esc(b.karte) + (b.tisch ? ' · ' + esc(tischTitel(b.tisch)) : '') + (b.s ? '' : ' · wartet') + '</span></span><span class="betrag">' + euro(b.cent) + '</span>' +
      (kann ? '<button class="knopf klein" data-zurueck="' + esc(b.id) + '">zurücknehmen</button>' : '') + '</div>';
  }).join("");
  var abgel = db.abgelehnt.filter(function (x) { return !x.gesehen; });
  e.innerHTML =
    '<div class="zahlen"><div><b>' + eur(z.netto) + '</b><span>abgebucht (netto)</span></div><div><b>' + z.anzahl + '</b><span>Buchungen</span></div><div><b>' + eur(z.trinkgeld) + '</b><span>Trinkgeld</span></div></div>' +
    '<p class="muted" style="margin:8px 0">' + esc(db.bediener ? db.bediener + " · " : "") + 'Gerät ' + esc(db.geraet) + ' · ' + z.stornos + ' zurückgenommen (' + eur(z.zurueck) + ' €) · ' + esc(statusText()) + '</p>' +
    (abgel.length ? '<div class="hinweis">' + abgel.length + ' Buchung(en) wurden von der Ablage abgelehnt:<br>' + abgel.map(function (x) { return esc(uhrzeit(x.zeit) + " " + x.karte + " " + euro(x.cent) + " – " + x.grund); }).join("<br>") + '<br><button class="knopf klein" data-gesehen="1">Gelesen</button></div>' : '') +
    '<div class="verlauf">' + (zeilen || '<p class="muted">Noch keine Buchungen.</p>') + '</div>' +
    '<div class="reihe umbruch" style="margin-top:12px"><button class="knopf" id="btnMeineDrucken">Abrechnung drucken</button><button class="knopf" id="btnMeineHolen">Von der Ablage prüfen</button></div>' +
    '<p class="muted" id="meineServer"></p>';
}
function meineDrucken() {
  var z = eigeneZahlen();
  $("bogen").className = "";
  $("bogen").innerHTML = '<div style="font-family:Georgia,serif;padding:20mm"><h1>Verkaufsabrechnung</h1><p>' + esc((db.anlass && db.anlass.name) || "") +
    '<br>Gerät ' + esc(db.geraet) + (db.bediener ? ' · ' + esc(db.bediener) : '') + '<br>' + esc(zeitpunkt(Date.now())) + '</p>' +
    '<table style="font-size:16px"><tr><td>Abbuchungen</td><td align=right>' + z.anzahl + '</td></tr><tr><td>Betrag</td><td align=right>' + euro(z.abgebucht) + '</td></tr>' +
    '<tr><td>zurückgenommen</td><td align=right>' + euro(z.zurueck) + '</td></tr><tr><td><b>Netto</b></td><td align=right><b>' + euro(z.netto) + '</b></td></tr>' +
    '<tr><td>Trinkgeld</td><td align=right>' + euro(z.trinkgeld) + '</td></tr></table><p>' + esc(statusText()) + '</p></div>';
  setTimeout(function () { window.print(); }, 80);
}
function meineHolen() {
  if (!wolkeBereit()) return;
  wolkeRufen({ aktion: "bericht", wort: db.ablage.wort, geraet: { id: db.geraet } }).then(function (a) {
    var e = document.getElementById("meineServer");
    if (!e) return;
    if (a.ok) e.textContent = "Ablage: " + a.anzahl + " Buchungen, netto " + euro(a.netto) + ", Trinkgeld " + euro(a.trinkgeld) + (a.ausstehend ? " · " + a.ausstehend + " warten noch" : "");
    else e.textContent = a.fehler || "keine Antwort";
  }).catch(function (f) { var e = document.getElementById("meineServer"); if (e) e.textContent = "Keine Verbindung"; });
}

/* Verbindung prüfen: eine kleine Anfrage an die Ablage, mit Rolle und Folgenummer */
wolkePruefen = function () {
  var k = $("wolkeProbe");
  k.className = "hinweis"; k.classList.remove("hide"); k.textContent = "Frage die Ablage …";
  if (!wolkeBereit()) { k.textContent = "Erst Adresse und Zugangswort eintragen."; return; }
  var t0 = Date.now();
  Promise.race([wolkeRufen({ aktion: "pruefen", wort: db.ablage.wort, geraet: geraetInfo(), ids: [] }), nachZeit(15000)]).then(function (a) {
    if (a.ok) k.innerHTML = "<b>Die Ablage antwortet richtig.</b> Rolle: " + esc(a.rolle || "?") + " · Folgenummer " + a.seq + " · " + (Date.now() - t0) + " ms";
    else k.innerHTML = "<b>Die Ablage lehnt ab:</b> " + esc(a.fehler || "?");
  }).catch(function (f) { k.innerHTML = "<b>Keine Antwort:</b> " + esc(f.message) + "<div style=\"margin-top:8px\">Kein Netz, falsche Adresse oder der Browser lässt den Aufruf nicht zu.</div>"; });
};

/* ======================= Terminal: Verwaltung ======================= */
var verwaltungStand = { bericht: null, sicherungen: null, meldung: "" };
function adminWort(grund) {
  var w = prompt(grund + "\nAdministrator-Zugangswort:");
  return w || null;
}
function rufeAblage(q, wort) {
  q.wort = wort || db.ablage.wort; q.geraet = { id: db.geraet, schluessel: db.schluessel, name: db.geraetName || ("Gerät " + db.geraet), bediener: db.bediener || "" };
  return Promise.race([wolkeRufen(q), nachZeit(20000)]);
}
function vMeld(t) { verwaltungStand.meldung = t; var e = document.getElementById("vMeldung"); if (e) e.textContent = t; melden(t); }

function geraeteTabelle() {
  var liste = (db.geraeteListe || []).slice();
  var mich = liste.filter(function (g) { return g.id === db.geraet; })[0];
  if (!mich) liste.push({ id: db.geraet, name: db.geraetName || ("Gerät " + db.geraet), bediener: db.bediener, aufgabe: "Terminal", zuletzt: null, online: sync.online === true, ausstehend: ausstehende().length, fehler: "" });
  return '<div class="rolle"><table class="tab"><tr><th>Gerät</th><th>Bediener</th><th>Aufgabe</th><th>Zuletzt verbunden</th><th>Offen</th><th>Fehler</th><th></th></tr>' +
    liste.map(function (g) {
      var mir = g.id === db.geraet;
      var on = mir ? sync.online === true : g.online;
      return '<tr><td><b>' + esc(g.id) + '</b> ' + esc(g.name || "") + (mir ? ' (dieses)' : '') + '</td><td>' + esc(g.bediener || "–") + '</td><td>' + esc(g.aufgabe || "") + '</td><td>' +
        (g.zuletzt ? esc(zeitpunkt(Date.parse(g.zuletzt))) : "–") + ' <span class="' + (on ? "s-ok" : "s-offline") + '">' + (on ? "● online" : "○ zuletzt") + '</span></td><td>' + (mir ? ausstehende().length : g.ausstehend) +
        '</td><td>' + esc(mir ? (sync.fehler || sync.serverFehler || "") : g.fehler || "") + '</td><td><button class="knopf klein" data-gentf="' + esc(g.id) + '">entfernen</button></td></tr>';
    }).join("") + '</table></div>';
}

function zeichneVerwaltung() {
  var e = document.getElementById("verwaltungInhalt"); if (!e) return;
  if (document.activeElement && e.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.closest("#artikelEditor, #tischeEditor")) return;   /* nicht mitten im Tippen neu zeichnen */
  var b = verwaltungStand.bericht;
  var geh = b ? berichtHtmlV2(b) : '<p class="muted">„Auswerten“ holt die aktuellen Zahlen aus der Ablage.</p>';
  var abg = db.abgelehnt.filter(function (x) { return !x.gesehen; });
  e.innerHTML =     '<div class="karte"><div class="titel"><h2>Abrechnung</h2></div><div class="inhalt">' +
      '<div class="reihe umbruch"><button class="knopf voll" id="vAuswerten">Auswerten</button><button class="knopf" id="vAbschlussDruck">Drucken</button><button class="knopf" id="vAbschlussMail">Per Mail senden</button></div>' +
      '<div class="reihe umbruch" style="margin-top:8px"><button class="knopf" id="vGastgeber">Zusammenfassung für den Gastgeber</button><button class="knopf" id="vGastgeberCsv">als Tabelle (CSV)</button></div>' +
      '<div id="vBericht" style="margin-top:12px">' + geh + '</div></div></div>' +

    (MODUS === "terminal" ? tischeBearbeitenHtml() + artikelBearbeitenHtml() : '') +
    '<details class="mehr" id="technikVerw"' + (verwaltungStand.technikOffen ? ' open' : '') + ' style="margin:14px 0"><summary>Technik: Geräte, Abgleich, Sicherungen, Erweitert</summary>' +
    '<div class="karte"><div class="titel"><h2>Abgleich und Geräte</h2></div><div class="inhalt">' +
      '<p id="statusZeile" class="muted" style="margin-top:0">' + esc(statusText()) + '</p>' + geraeteTabelle() +
      (abg.length ? '<div class="hinweis" style="margin-top:10px">Von der Ablage abgelehnt:<br>' + abg.map(function (x) { return esc(zeitpunkt(x.zeit) + " · " + x.karte + " · " + euro(x.cent) + " · " + x.grund); }).join("<br>") + '<br><button class="knopf klein" data-gesehen="1">Gelesen</button></div>' : '') +
      (db.ops.length ? '<p class="hinweis">' + db.ops.length + ' Kartenänderung(en) warten auf die Ablage' + (db.opsFehler ? ': ' + esc(db.opsFehler) : '') + '</p>' : '') +
      '<div class="reihe umbruch" style="margin-top:10px"><button class="knopf voll" id="vJetzt">Jetzt abgleichen</button><button class="knopf" id="vPruefen">Verbindung prüfen</button></div>' +
      '<div id="vMeldung" class="muted" style="margin-top:8px">' + esc(verwaltungStand.meldung) + '</div></div></div>' +

    '<div class="karte"><div class="titel"><h2>Sicherungen</h2></div><div class="inhalt">' +
      '<div class="reihe umbruch"><button class="knopf voll" id="sNeu">Sicherung der Ablage jetzt</button><button class="knopf" id="sListe">Liste laden</button><button class="knopf" id="sLokal">Datei auf dieses Gerät speichern</button></div>' +
      '<div id="sListeKasten" style="margin-top:10px">' + sicherungsListeHtml() + '</div>' +
      '<p class="muted">Die Ablage sichert sich selbst, alle 20 Minuten bei Änderungen (die letzten zwölf bleiben). Wiederherstellen braucht das Administrator-Wort; vorher wird der jetzige Stand gesichert.</p></div></div>' +

    '<div class="karte"><div class="titel"><h2>Erweitert</h2></div><div class="inhalt">' +
      '<label style="display:flex;gap:8px;align-items:center;margin:0 0 12px;font-size:14px"><input type="checkbox" id="eBestaetigen" style="width:auto;height:auto"' + (db.bestaetigen ? ' checked' : '') + '> Ergebnis erst zeigen, wenn die Ablage bestätigt hat (langsamer, sicherer)</label>' +
      '<div class="feldTitel">Buchungsablauf</div>' +
      '<div class="wahl" id="wahlModus"><button data-modus="auto">Automatisch</button><button data-modus="schnell">Schnell</button><button data-modus="sicher">Sicher</button></div>' +
      '<p class="muted" id="modusInfo" style="margin:6px 0 0"></p>' +
      '<p class="muted" style="margin:6px 0 12px">Schnell: Betrag, scannen, gebucht. Sicher: scannen, Guthaben ansehen, dann bestätigen.</p>' +
      '<div class="reihe umbruch" style="align-items:flex-end"><label class="feld" style="width:160px"><span>Gerätename</span><input id="geraetName" maxlength="20" placeholder="zum Beispiel Theke"></label>' +
        '<label class="feld" style="width:160px"><span>Verwaltungs-PIN</span><input id="pinNeu" inputmode="numeric" maxlength="8" placeholder="leer = keine"></label><button class="knopf" id="pinBtn">PIN setzen</button></div>' +
      '<div class="feldTitel" style="margin-top:14px">Für alle Geräte (Administrator-Wort)</div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:6px 0;font-size:14px"><input type="checkbox" id="eAnschreiben" style="width:auto;height:auto"' + (db.einst && db.einst.anschreiben ? ' checked' : '') + '> Anschreiben (negatives Guthaben) erlauben, bis ' + eur((db.einst && db.einst.anschreibenGrenze) || 5000) + ' €</label>' +
      '<div class="reihe umbruch" style="align-items:flex-end"><label class="feld" style="width:180px"><span>Offline-Limit je Karte und Gerät €</span><input id="eOffline" class="mono" inputmode="decimal" value="' + eur((db.einst && db.einst.offlineLimit) || 2000).replace(/\.(?=\d{3})/g, "") + '"></label><button class="knopf" id="eSpeichern">Speichern</button></div>' +
      '<div class="reihe umbruch" style="margin-top:10px"><button class="knopf" id="gEntfernen">Gerät aus der Liste entfernen</button><button class="knopf" id="vNeuLaden">Karten und Stand neu von der Ablage laden</button></div>' +
      '<p class="muted">„Neu laden“ verwirft wartende Kartenänderungen dieses Geräts und holt Karten und Buchungen frisch aus der Ablage. Noch nicht übertragene Buchungen bleiben erhalten.</p>' +
    '</div></div></details>';
  zeichneEinstellungen(); artikelTextFuellen(); tischeEditorZeichnen();
}

document.addEventListener("toggle", function (e) { if (e.target && e.target.id === "technikVerw") verwaltungStand.technikOffen = e.target.open; }, true);
function geldFeld(id) { var c = centAus(document.getElementById(id).value); return isNaN(c) ? null : c; }

function berichtHtmlV2(b) {
  return '<div class="zahlen"><div><b>' + eur(b.umsatz.netto) + '</b><span>Umsatz (netto)</span></div><div><b>' + eur(b.trinkgeld) + '</b><span>Trinkgeld</span></div><div><b>' + eur(b.nochAufKarten) + '</b><span>noch auf Karten</span></div></div>' +
    (b.ausstehend ? '<p class="muted" style="margin:8px 0">Hinweis: ' + b.ausstehend + ' Buchung(en) sind auf Geräten noch nicht übertragen und fehlen hier noch.</p>' : '') +
    '<table class="tab" style="margin-top:10px"><tr><td>Aufgebucht</td><td class="n">' + eur(b.aufgebucht) + '</td></tr><tr><td>Abgebucht gesamt</td><td class="n">' + eur(b.umsatz.brutto) + '</td></tr><tr><td>Zurückgenommen (' + b.stornos.anzahl + ')</td><td class="n">' + eur(b.umsatz.zurueckgenommen) + '</td></tr>' +
    '<tr><td>Ausgezahlte Restbeträge</td><td class="n">' + eur(b.ausgezahlt) + '</td></tr><tr><td>Korrekturen am Guthaben</td><td class="n">' + eur(b.korrekturen) + '</td></tr><tr><td>Auf Karten im Minus</td><td class="n">' + eur(b.minus) + '</td></tr>' +
    (b.uebertrag ? '<tr><td>Übertrag vom Vorabend</td><td class="n">' + eur(b.uebertrag) + '</td></tr>' : '') +
    (b.minusKarten && b.minusKarten.anzahl ? '<tr><td>Offene Posten (Minusstände)</td><td class="n">' + eur(b.minusKarten.summe) + ' · ' + b.minusKarten.anzahl + ' Karte(n)</td></tr>' : '') +
    (b.nachgereicht && b.nachgereicht.anzahl ? '<tr><td>Nachgereicht vom Vorabend</td><td class="n">' + b.nachgereicht.anzahl + ' · ' + eur(b.nachgereicht.summe) + '</td></tr>' : '') + '</table>' +
    (b.fundkarte && b.fundkarte.summe ? '<div class="feldTitel" style="margin-top:10px">Trinkgeld aus Fundkarten: ' + eur(b.fundkarte.summe) + '</div>' +
      (b.fundkarte.beteiligte.length ? '<p class="muted" style="margin:0 0 4px">Bei ' + b.fundkarte.beteiligte.length + ' Beteiligten je ' + eur(b.fundkarte.anteil) + (b.fundkarte.rest ? ', Rest ' + b.fundkarte.rest + ' Cent der Reihe nach' : '') + '</p><table class="tab">' +
        b.fundkarte.verteilung.map(function (v) { return '<tr><td>' + esc(v.name) + '</td><td class="n">' + eur(v.cent) + '</td></tr>'; }).join("") + '</table>' : '<p class="muted">Keine Beteiligten gebucht – noch nicht verteilbar.</p>') : '') +
    artikelTabelle(b.artikel) + '<div class="feldTitel" style="margin-top:10px">Je Gerät</div><table class="tab">' + b.proGeraet.map(function (g) { return '<tr><td>' + esc(g.geraet + " " + g.name) + '</td><td class="n">' + eur(g.abgebucht) + '</td><td class="n">TG ' + eur(g.trinkgeld) + '</td></tr>'; }).join("") + '</table>' +
    '<div class="feldTitel" style="margin-top:10px">Je Bediener</div><table class="tab">' + b.proBedienung.map(function (g) { return '<tr><td>' + esc(g.name) + '</td><td class="n">' + eur(g.abgebucht) + '</td><td class="n">TG ' + eur(g.trinkgeld) + '</td></tr>'; }).join("") + '</table>' +
    '<p class="muted">Stand ' + esc(zeitpunkt(Date.parse(b.zeit))) + '</p>';
}
/* ======================= Terminal: Start (Übersicht) ======================= */
function zeichneUebersicht() {
  var e = document.getElementById("uebersichtInhalt"); if (!e) return;
  var d = gastgeberDaten(), t = d.summe, a = db.anlass || {}, liste = db.geraeteListe || [];
  var kartenZahl = Object.keys(db.karten || {}).filter(function (nr) { return !istGeloescht(nr); }).length;
  var geraeteOnline = liste.filter(function (g) { return g.id === db.geraet ? sync.online === true : g.online; }).length;
  var offene = liste.reduce(function (s, g) { return s + (g.id === db.geraet ? ausstehende().length : (g.ausstehend || 0)); }, 0) || (liste.length ? 0 : ausstehende().length);
  var abgelehnt = db.abgelehnt.filter(function (x) { return !x.gesehen; }).length;
  var punkt = function (ok, text, ziel, knopf) { return '<div class="zeile"><span style="width:22px;font-weight:700;color:' + (ok ? 'var(--watt)' : 'var(--messing)') + '">' + (ok ? '✓' : '○') + '</span><span class="grow">' + text + '</span>' + (!ok && ziel ? '<button class="knopf klein" data-gehe="' + ziel + '">' + knopf + '</button>' : '') + '</div>'; };
  var gross = function (ziel, text, sub) { return '<button class="knopf" data-gehe="' + ziel + '" style="display:block;height:auto;white-space:normal;line-height:1.25;padding:16px 12px;text-align:left"><b style="display:block;font-size:17px">' + text + '</b><span style="display:block;font-weight:400;font-size:13px;margin-top:2px">' + sub + '</span></button>'; };
  e.innerHTML =
    '<div class="karte"><div class="titel"><h2>' + esc([a.name, a.verein].filter(Boolean).join(" · ") || "Guthabenkasse") + '</h2></div><div class="inhalt">' +
      '<div class="zahlen" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div><b>' + eur(t.eingang) + '</b><span>geladen</span></div><div><b>' + eur(t.verbrauch) + '</b><span>verbraucht</span></div><div><b>' + eur(t.ausg + t.fund) + '</b><span>ausgezahlt</span></div><div><b>' + eur(t.rest) + '</b><span>Rest auf Karten</span></div></div>' +
      (t.minus ? '<p class="muted" style="margin:8px 0 0">Offen (Minus): ' + eur(t.minus) + '</p>' : '') +
      (offene || abgelehnt ? '<p class="hinweis" style="margin:10px 0 0">' + (offene ? offene + ' Buchung(en) auf Geräten noch nicht in der Ablage. ' : '') + (abgelehnt ? abgelehnt + ' Buchung(en) wurden abgelehnt (Verwaltung → Technik).' : '') + '</p>' : '') + '</div></div>' +
    '<div class="karte"><div class="titel"><h2>Was jetzt?</h2></div><div class="inhalt">' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">' +
        gross("auf", "Aufbuchen", "Guthaben laden") + gross("ab", "Abbuchen", "Karte belasten") + gross("auszahlung", "Auszahlung", "Rest zurückgeben") + gross("karten", "Karten", "anlegen und drucken") + gross("verwaltung", "Abrechnung", "Zahlen und Zusammenfassung") +
        '<button class="knopf hell" id="btnAbendStart" style="display:block;height:auto;white-space:normal;line-height:1.25;padding:16px 12px;text-align:left"><b style="display:block;font-size:17px">Abend abschließen</b><span style="display:block;font-weight:400;font-size:13px;margin-top:2px">Guthaben bleibt</span></button></div></div></div>' +
    '<div class="karte"><div class="titel"><h2>Bereit?</h2></div><div class="inhalt">' +
      punkt(sync.online === true, "Mit der Ablage verbunden", "einstellungen", "Einrichten") +
      punkt(!!(a.name || a.verein), "Anlass eingetragen (steht auf den Karten)", "einstellungen", "Eintragen") +
      punkt(kartenZahl > 0, "Karten angelegt (" + kartenZahl + ")", "karten", "Anlegen") +
      punkt(artikelListe().length > 0, "Artikel und Preise gepflegt (freiwillig, für Tasten und Bestellung)", "verwaltung", "Pflegen") +
      punkt(liste.length >= 2, "Weitere Geräte verbunden (" + Math.max(0, geraeteOnline) + " von " + liste.length + " online)", "", "") + '</div></div>';
}
document.addEventListener("click", function (e) {
  var t = e.target && e.target.closest ? e.target.closest("[data-gehe]") : null; if (!t) { var b = e.target && e.target.closest ? e.target.closest("#btnAbendStart") : null; if (b) abendAbschliessen(); return; }
  reiterZeigen(t.getAttribute("data-gehe"));
});

/* ======================= Verkauf: Tische abrechnen ======================= */
var tische = { orders: {}, cursor: 0, epoche: null, artikel: [], plan: [], offen: null, menge: {}, preise: {}, preisText: {}, bereich: "", filter: "" };
function tischTitel(n) { n = String(n); return /^tisch/i.test(n) ? n : (/^\d/.test(n) ? "Tisch " + n : n); }
function tischeLaden() {
  if (!wolkeBereit()) return;
  if (tische.laedt) { tische.nochmal = true; return; }
  if (tische.zuruecksetzen) { tische.cursor = 0; tische.orders = {}; tische.epoche = null; tische.zuruecksetzen = false; }
  tische.laedt = true;
  var danach = function () { tische.laedt = false; if (tische.nochmal) { tische.nochmal = false; tischeLaden(); } };
  Promise.race([wolkeRufen({ aktion: "bestellung", was: "liste", cursor: tische.cursor, epoche: tische.epoche, wort: db.ablage.wort, geraet: { id: db.geraet } }), nachZeit(12000)]).then(function (a) {
    if (!a || !a.ok) { tische.fehler = (a && a.fehler) || "Keine Antwort"; zeichneTische(); danach(); return; }
    tische.fehler = ""; if (a.reset) tische.orders = {};
    (a.bestellungen || []).forEach(function (o) { tische.orders[o.id] = o; });
    tische.cursor = a.cursor; tische.epoche = a.epoche; tische.artikel = a.artikel || []; tische.plan = a.tische || [];
    zeichneTische(); danach();
  }, function (f) { tische.fehler = String(f && f.message || f); zeichneTische(); danach(); });
}
function tischPreis(o, p) {
  if (typeof p.p === "number") return p.p;
  var l = tische.artikel || []; for (var i = 0; i < l.length; i++) if (l[i].n === p.n) return l[i].p;
  var e = tische.preise[o.id + "#" + o.pos.indexOf(p)]; return typeof e === "number" ? e : undefined;
}
/* Alle Tische: die geplanten (Verwaltung) und die mit offenen Posten; je Tisch die noch nicht bezahlte Menge */
function tischeGruppiert() {
  var g = {}, reihenfolge = [];
  var holen = function (name, bereich) { var key = String(name).trim().toLowerCase(); if (!g[key]) { g[key] = { key: key, name: name, bereich: bereich || "", offene: [], bezahlt: 0, erste: 0 }; reihenfolge.push(key); } else if (bereich && !g[key].bereich) g[key].bereich = bereich; return g[key]; };
  (tische.plan || []).forEach(function (b) { (b.t || []).forEach(function (n) { holen(n, b.n); }); });
  Object.keys(tische.orders).map(function (k) { return tische.orders[k]; }).filter(function (o) { return !o.x; }).sort(function (a, b) { return a.zeit - b.zeit; }).forEach(function (o) {
    var t = holen(o.tisch, "");
    o.pos.forEach(function (p, i) { var rest = p.a - (p.bez || 0); t.bezahlt += p.bez || 0; if (rest > 0) { t.offene.push({ o: o, p: p, i: i, rest: rest, serviert: o.st[p.g] === "serviert" }); if (!t.erste) t.erste = o.zeit; } });
  });
  return reihenfolge.map(function (k) { return g[k]; });
}
function tischSumme(t) { var summe = 0, fehlt = 0, wartet = 0; t.offene.forEach(function (q) { if (!q.serviert) { wartet += q.rest; return; } var p = tischPreis(q.o, q.p); if (p === undefined) fehlt++; else summe += p * q.rest; }); return { summe: summe, fehlt: fehlt, wartet: wartet }; }
function zeichneTische(erzwingen) {
  var e = document.getElementById("tischeInhalt"); if (!e) return;
  if (!erzwingen && document.activeElement && document.activeElement.closest && document.activeElement.closest("#tischeInhalt") && /^INPUT$/.test(document.activeElement.tagName)) return;
  var alle = tischeGruppiert(), t = tische.offen && alle.filter(function (x) { return x.key === tische.offen; })[0];
  var kopf = '<div class="reihe umbruch" style="margin-bottom:8px"><span class="muted">' + (tische.fehler ? '⚠ ' + esc(tische.fehler) : (wolkeBereit() ? 'Aktuell von der Ablage' : 'Keine Ablage')) + '</span><button class="knopf klein" data-tneu="1" style="margin-left:auto">Aktualisieren</button></div>';
  if (!t) {
    tische.offen = null;
    var bereiche = (tische.plan || []).map(function (b) { return b.n; }); var hatSonst = alle.some(function (x) { return !x.bereich; });
    if (hatSonst && bereiche.length) bereiche.push("Sonstige");
    var sichtbar = alle.filter(function (x) {
      if (tische.filter && x.name.toLowerCase().indexOf(tische.filter.toLowerCase()) < 0) return false;
      if (tische.bereich === "Sonstige") return !x.bereich;
      return !tische.bereich || x.bereich === tische.bereich;
    });
    var offeneZahl = alle.filter(function (x) { return x.offene.length; }).length;
    e.innerHTML = kopf + '<p style="margin:0 0 8px"><b>Einen Tisch antippen</b>, um ihn abzurechnen. ' + (offeneZahl ? offeneZahl + ' Tisch' + (offeneZahl === 1 ? '' : 'e') + ' mit offenen Posten.' : 'Noch nichts offen.') + '</p>' +
      (bereiche.length ? '<div class="tChips"><button data-tbereich="" aria-pressed="' + !tische.bereich + '">Alle</button>' + bereiche.map(function (b) { return '<button data-tbereich="' + esc(b) + '" aria-pressed="' + (tische.bereich === b) + '">' + esc(b) + '</button>'; }).join("") + '</div>' : '') +
      '<input id="tischFilter" placeholder="Tisch suchen (Nummer oder Name)" value="' + esc(tische.filter) + '" autocomplete="off" style="margin-bottom:8px">' +
      (sichtbar.length ? '<div class="tGrid">' + sichtbar.map(function (x) {
        var z = tischSumme(x), klasse = !x.offene.length ? "frei" : (z.summe > 0 || z.fehlt ? "bereit" : "wartet");
        var text = !x.offene.length ? (x.bezahlt ? 'bezahlt' : 'frei') : (z.summe > 0 || z.fehlt ? (z.fehlt ? '+ ' : '') + eur(z.summe) + ' €' + (z.wartet ? ' · ' + z.wartet + ' noch nicht serviert' : '') : z.wartet + ' noch nicht serviert');
        return '<button class="tTile ' + klasse + '" data-tisch="' + esc(x.key) + '"><b>' + esc(x.name) + '</b><span>' + esc(text) + '</span></button>';
      }).join("") + '</div>' : '<p class="muted">Keine Tische. Tische und Bereiche legt das Terminal unter Verwaltung fest; Bestellungen erscheinen hier von selbst.</p>');
    return;
  }
  var z = tischSumme(t), gewaehlt = 0, summe = 0, fehltAuswahl = 0;
  t.offene.forEach(function (q) { if (!q.serviert) return; var k = q.o.id + "#" + q.i, n = tische.menge[k] === undefined ? q.rest : tische.menge[k]; if (n <= 0) return; var p = tischPreis(q.o, q.p); gewaehlt += n; if (p === undefined) fehltAuswahl++; else summe += p * n; });
  e.innerHTML = kopf + '<button class="knopf klein" data-tzurueck="1" style="margin-bottom:8px">← Alle Tische</button>' +
    '<div class="tKopf"><b>' + esc(tischTitel(t.name)) + '</b><span class="muted">' + (t.bereich ? esc(t.bereich) + ' · ' : '') + t.offene.length + ' offene Posten' + (t.bezahlt ? ', ' + t.bezahlt + ' Stück bezahlt' : '') + '</span></div>' +
    '<div class="karte"><div class="inhalt">' + (t.offene.length ? t.offene.map(function (q) {
      var k = q.o.id + "#" + q.i, p = tischPreis(q.o, q.p), text = '<b>' + q.rest + '×</b> ' + esc(q.p.n) + (q.p.w ? ' <i>' + esc(q.p.w) + '</i>' : '') + (q.p.bez ? ' <span class="muted">(' + q.p.bez + ' schon bezahlt)</span>' : '');
      var info = '#' + q.o.nr + ' · ' + zeitpunkt(q.o.zeit);
      if (!q.serviert) return '<div class="tPos nein"><span class="grow">' + text + '<br><span class="muted" style="font-size:12px">' + info + ' · <b>noch nicht serviert</b>, kann noch nicht bezahlt werden</span></span></div>';
      var n = tische.menge[k] === undefined ? q.rest : tische.menge[k];
      return '<div class="tPos"><span class="grow">' + text + '<br><span class="muted" style="font-size:12px">' + info + '</span></span>' +
        (p === undefined ? '<input data-tpreis="' + esc(k) + '" inputmode="decimal" placeholder="Preis €" value="' + esc(tische.preisText[k] || "") + '" style="width:80px">' : '') +
        '<div class="tStep"><button data-tminus="' + esc(k) + '" aria-label="weniger">−</button><b>' + n + '</b><button data-tplus="' + esc(k) + '" aria-label="mehr">+</button></div>' +
        '<span class="betrag" style="min-width:64px;text-align:right">' + (p === undefined ? '' : eur(p * n) + ' €') + '</span></div>';
    }).join("") : '<p class="muted" style="margin:0">Hier ist nichts mehr offen.</p>') +
    '<div class="reihe umbruch" style="margin-top:10px"><button class="knopf klein" data-talle="1">Alles</button><button class="knopf klein" data-tkeine="1">Nichts</button></div></div></div>' +
    '<div class="karte"><div class="inhalt"><div class="reihe" style="justify-content:space-between;font-size:20px"><b>Jetzt bezahlt (' + gewaehlt + ' Stück)</b><b>' + eur(summe) + ' €</b></div>' +
    (z.wartet ? '<p class="muted" style="margin:6px 0 0">' + z.wartet + ' Stück noch nicht serviert: wird erst abgerechnet, wenn es geliefert ist.</p>' : '') +
    (fehltAuswahl ? '<p class="hinweis" style="margin:8px 0">Bei ' + fehltAuswahl + ' Posten fehlt der Preis. Bitte oben eintragen.</p>' : '') +
    '<button class="knopf voll gross" id="tischAbbuchen" style="margin-top:8px"' + (!gewaehlt || fehltAuswahl ? ' disabled' : '') + '>' + esc(tischTitel(t.name)) + ': ' + eur(summe) + ' € mit Karte abbuchen</button></div></div>';
}
function tischZuAbbuchen() {
  var t = tischeGruppiert().filter(function (x) { return x.key === tische.offen; })[0]; if (!t) return;
  var refs = [], agg = {};
  t.offene.forEach(function (q) {
    if (!q.serviert) return;
    var k = q.o.id + "#" + q.i, n = tische.menge[k] === undefined ? q.rest : tische.menge[k]; if (n <= 0) return;
    var p = tischPreis(q.o, q.p); if (p === undefined) return;
    var r = { o: q.o.id, i: q.i, q: n }; if (typeof q.p.p !== "number") r.p = p; refs.push(r);
    var key = q.p.n + "|" + p; agg[key] = agg[key] || { n: q.p.n.slice(0, 24), p: p, a: 0 }; agg[key].a += n;
  });
  if (!refs.length) return;
  wk = Object.keys(agg).map(function (k) { return agg[k]; }); wkBest = refs; wkTisch = t.name; tische.menge = {};
  reiterZeigen("ab"); wkSetzen();
  melden(tischTitel(t.name) + ": " + eur(wkSumme()) + " €. Jetzt die Karte scannen.");
}
function tischMenge(k, d) {
  var t = tischeGruppiert().filter(function (x) { return x.key === tische.offen; })[0]; if (!t) return;
  var q = t.offene.filter(function (x) { return x.o.id + "#" + x.i === k; })[0]; if (!q) return;
  var n = tische.menge[k] === undefined ? q.rest : tische.menge[k]; n = Math.max(0, Math.min(q.rest, n + d)); tische.menge[k] = n; zeichneTische(true);
}
document.addEventListener("click", function (e) {
  var t = e.target && e.target.closest ? e.target.closest("#tischeInhalt button") : null; if (!t) return;
  if (t.getAttribute("data-tneu")) { tische.zuruecksetzen = true; tischeLaden(); return; }
  if (t.getAttribute("data-tisch")) { tische.offen = t.getAttribute("data-tisch"); tische.menge = {}; zeichneTische(true); return; }
  if (t.getAttribute("data-tzurueck")) { tische.offen = null; zeichneTische(true); return; }
  if (t.getAttribute("data-tbereich") !== null && t.hasAttribute("data-tbereich")) { tische.bereich = t.getAttribute("data-tbereich"); zeichneTische(true); return; }
  if (t.getAttribute("data-tplus")) { tischMenge(t.getAttribute("data-tplus"), 1); return; }
  if (t.getAttribute("data-tminus")) { tischMenge(t.getAttribute("data-tminus"), -1); return; }
  if (t.getAttribute("data-talle")) { tische.menge = {}; zeichneTische(true); return; }
  if (t.getAttribute("data-tkeine")) { tischeGruppiert().filter(function (x) { return x.key === tische.offen; }).forEach(function (x) { x.offene.forEach(function (q) { tische.menge[q.o.id + "#" + q.i] = 0; }); }); zeichneTische(true); return; }
  if (t.id === "tischAbbuchen") { tischZuAbbuchen(); return; }
});
document.addEventListener("change", function (e) {
  var f = e.target; if (!f || !f.closest || !f.closest("#tischeInhalt")) return;
  if (f.getAttribute("data-tpreis")) { var c = centAus(f.value); tische.preise[f.getAttribute("data-tpreis")] = c >= 0 ? c : undefined; tische.preisText[f.getAttribute("data-tpreis")] = f.value; zeichneTische(true); }
});
document.addEventListener("input", function (e) { var f = e.target; if (f && f.id === "tischFilter") { tische.filter = f.value; var pos = f.selectionStart; zeichneTische(true); var n = document.getElementById("tischFilter"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } } });
setInterval(function () { if (MODUS === "verkauf" && aktiverReiter === "tische" && !document.hidden) tischeLaden(); }, 4000);

/* Anzeige des Tisches auf dem Abbuchen-Reiter */
function tischBannerZeichnen() {
  var reiter = document.getElementById("reiter-ab"); if (!reiter) return;
  var b = document.getElementById("tischBanner");
  if (!b) { var ziel = reiter.querySelector(".betragKarte .inhalt"); if (!ziel) return; b = document.createElement("div"); b.id = "tischBanner"; ziel.insertBefore(b, ziel.firstChild); }
  if (!wkTisch) { b.style.display = "none"; b.innerHTML = ""; return; }
  b.style.display = "";
  b.innerHTML = '<div style="background:#E2F0E7;border-left:5px solid var(--watt);padding:8px 10px;border-radius:6px;margin-bottom:8px;display:flex;align-items:center;gap:8px"><span style="font-size:24px;font-weight:700">' + esc(tischTitel(wkTisch)) + '</span><span class="muted grow">' + wkBest.reduce(function (s, r) { return s + r.q; }, 0) + ' Stück · ' + eur(wkSumme()) + ' €</span><button class="knopf klein" data-tlos="1" type="button">Lösen</button></div>';
}
document.addEventListener("click", function (e) { var t = e.target && e.target.closest ? e.target.closest("[data-tlos]") : null; if (t) { wkLeeren(); try { document.getElementById("abBetrag").value = ""; rundeHinweisZeigen(); } catch (x) {} } });

/* ======================= Artikel-Tasten ======================= */
var wk = [], wkBest = [], wkTisch = "", artikelZiffern = false;
function artikelListe() { return (db.einst && db.einst.artikel) || []; }
function wkSumme() { return wk.reduce(function (s, x) { return s + x.p * x.a; }, 0); }
function wkLeeren() { wk = []; wkBest = []; wkTisch = ""; artikelZeichnen(); }
function wkSetzen() { $("abBetrag").value = wk.length ? eur(wkSumme()).replace(/\./g, "") : ""; try { rundeHinweisZeigen(); } catch (e) {} artikelZeichnen(); }
function wkPruefen() {   /* wurde der Betrag von Hand geändert, gilt der Warenkorb nicht mehr */
  if (wk.length && centAus($("abBetrag").value) !== wkSumme()) { wk = []; wkBest = []; wkTisch = ""; artikelZeichnen(); }
}
function artikelZeichnen() {
  tischBannerZeichnen();
  var reiter = document.getElementById("reiter-ab"); if (!reiter) return;
  var panel = document.getElementById("artikelPanel"), liste = artikelListe();
  if (!panel) {
    var ziel = reiter.querySelector('.tasten[data-fuer="abBetrag"]'); if (!ziel) return;
    panel = document.createElement("div"); panel.id = "artikelPanel";
    ziel.parentNode.insertBefore(panel, ziel);
  }
  if (!liste.length) { panel.style.display = "none"; reiter.classList.remove("ohneZiffern"); wk = []; return; }
  panel.style.display = "";
  reiter.classList.toggle("ohneZiffern", !artikelZiffern);
  var anz = {}; wk.forEach(function (x) { anz[x.n] = x.a; });
  panel.innerHTML = '<div class="artikelRaster">' + liste.map(function (x, i) {
    return '<button type="button" data-art="' + i + '">' + esc(x.n) + '<small>' + esc(euro(x.p)) + '</small>' + (anz[x.n] ? '<span class="zahl">' + anz[x.n] + '</span>' : '') + '</button>';
  }).join("") + '</div>' +
    '<div class="warenkorb"><span>' + (wk.length ? esc(wk.map(function (x) { return x.a + "× " + x.n; }).join(", ")) : '<span class="muted">Artikel antippen, dann Karte scannen</span>') + '</span>' +
    '<button type="button" class="knopf klein" data-artzurueck="1"' + (wk.length ? '' : ' disabled') + '>↶</button>' +
    '<button type="button" class="knopf klein" data-artziffern="1" aria-pressed="' + artikelZiffern + '">123</button></div>';
}
function artikelKlick(e) {
  var t = e.target.closest ? e.target.closest("button") : null; if (!t || !document.getElementById("artikelPanel") || !document.getElementById("artikelPanel").contains(t)) return;
  var art = t.getAttribute("data-art");
  if (art !== null) {
    var x = artikelListe()[Number(art)]; if (!x) return;
    var vorh = wk.filter(function (w) { return w.n === x.n && w.p === x.p; })[0];
    if (vorh) vorh.a++; else wk.push({ n: x.n, p: x.p, a: 1 });
    wkSetzen(); return;
  }
  if (t.getAttribute("data-artzurueck")) { var l = wk[wk.length - 1]; if (l) { if (--l.a <= 0) wk.pop(); } wkSetzen(); return; }
  if (t.getAttribute("data-artziffern")) { artikelZiffern = !artikelZiffern; artikelZeichnen(); }
}
function artikelSumme(buchungen) {   /* je Artikel: Anzahl und Summe, Rücknahmen abgezogen */
  var idx = {}, sum = {};
  buchungen.forEach(function (b) { idx[b.id] = b; });
  var buchen = function (pos, f) { pos.forEach(function (x) { var k = x.n + "|" + x.p, z = sum[k] || (sum[k] = { name: x.n, preis: x.p, anzahl: 0, summe: 0 }); z.anzahl += f * x.a; z.summe += f * x.a * x.p; }); };
  buchungen.forEach(function (b) { if (b.art === "ab" && b.pos) buchen(b.pos, 1); else if (b.art === "storno") { var o = idx[b.ref]; if (o && o.art === "ab" && o.pos) buchen(o.pos, -1); } });
  return Object.keys(sum).map(function (k) { return sum[k]; }).filter(function (z) { return z.anzahl > 0; }).sort(function (x, y) { return y.summe - x.summe; });
}
function artikelTabelle(liste) {
  return liste && liste.length ? '<div class="feldTitel" style="margin-top:10px">Verkauf nach Artikel</div><table class="tab">' + liste.map(function (z) { return '<tr><td>' + z.anzahl + ' × ' + esc(z.name) + ' (' + eur(z.preis) + ')</td><td class="n">' + eur(z.summe) + '</td></tr>'; }).join("") + '</table>' : "";
}
/* Die Artikel einer Karte: Summen und jede Abbuchung mit ihren Artikeln (ausklappbar) */
function artikelText(pos) { return pos.map(function (x) { return x.a + "× " + x.n; }).join(", "); }
function artikelZeile(b) {
  if (b.art !== "ab" || !b.pos) return "";
  return '<div class="muted" style="padding:0 0 5px 54px;font-size:13px">' + esc(artikelText(b.pos)) + '</div>';
}
function kartenArtikelHtml(nr, offen) {
  var alle = db.buchungen.filter(function (b) { return b.karte === nr; }), zur = {};
  db.buchungen.forEach(function (b) { if (b.art === "storno" && b.ref) zur[b.ref] = 1; });
  var abs = alle.filter(function (b) { return b.art === "ab"; });
  if (!abs.some(function (b) { return b.pos; })) return "";
  var summen = artikelSumme(alle);
  var zeilen = abs.slice().reverse().slice(0, 40).map(function (b) {
    return '<div class="zeile"' + (zur[b.id] ? ' style="text-decoration:line-through;opacity:.6"' : '') + '><span class="zeit">' + uhrzeit(b.zeit) + '</span><span class="grow">' + (b.pos ? esc(artikelText(b.pos)) : '<span class="muted">Betrag ohne Artikel</span>') + (zur[b.id] ? ' <span class="muted">(zurückgenommen)</span>' : '') + '</span><span class="betrag">' + euro(-b.cent) + '</span></div>';
  }).join("");
  return '<details class="mehr karteArtikel"' + (offen ? ' open' : '') + ' style="margin:6px 0 10px"><summary>Artikel dieser Karte</summary>' +
    '<table class="tab" style="margin-top:6px">' + summen.map(function (z) { return '<tr><td>' + z.anzahl + ' × ' + esc(z.name) + '</td><td class="n">' + eur(z.summe) + '</td></tr>'; }).join("") + '</table>' +
    '<div class="verlauf" style="margin-top:6px">' + zeilen + '</div></details>';
}
function kartenArtikelWeg(tab) { var e = document.getElementById("kartenArtikel-" + tab); if (e && e.parentNode) e.parentNode.removeChild(e); }
function kartenArtikelZeigen(tab, nr) {
  kartenArtikelWeg(tab);
  var h = kartenArtikelHtml(nr, false); if (!h) return;
  var feld = document.getElementById(tab === "ab" ? "befund2" : "befund"); if (!feld || !feld.parentNode) return;
  var d = document.createElement("div"); d.id = "kartenArtikel-" + tab; d.innerHTML = h;
  feld.parentNode.insertBefore(d, feld.nextSibling);
}
var _urteil = urteil;
urteil = function (tab) { kartenArtikelWeg(tab); return _urteil.apply(this, arguments); };
var _urteilZwei = urteilZwei;
urteilZwei = function (tab) { kartenArtikelWeg(tab); return _urteilZwei.apply(this, arguments); };
var _bestandZeigen = bestandZeigen;
bestandZeigen = function (tab, nr) { _bestandZeigen(tab, nr); kartenArtikelZeigen(tab, nr); };

/* Tische und Bereiche: Bereiche mit ihren Tischen (zum Beispiel Saal 1-20); sie erscheinen in der Bestellung und bei den Tischen am Verkaufsgerät */
var tischeEntwurf = null;
function tischePlan() { return (db.einst && db.einst.tische) || []; }
function tischeKomprimieren(liste) {
  var zerl = function (x) { var m = /^(\D*)(\d+)$/.exec(x); return m ? { p: m[1], n: Number(m[2]), z: m[2] } : null; }, aus = [], i = 0;
  var folgt = function (c, b) { return b && c && b.p === c.p && b.n === c.n + 1 && ((b.z.charAt(0) !== "0" && c.z.charAt(0) !== "0") || b.z.length === c.z.length); };
  while (i < liste.length) {
    var a = zerl(liste[i]); if (!a) { aus.push(liste[i]); i++; continue; }
    var j = i; while (j + 1 < liste.length && folgt(zerl(liste[j]), zerl(liste[j + 1]))) j++;
    if (j - i >= 2) aus.push(liste[i] + "-" + liste[j]); else for (var k = i; k <= j; k++) aus.push(liste[k]);
    i = j + 1;
  }
  return aus.join(", ");
}
function tischeParsen(text) {
  var aus = [];
  String(text || "").split(/[,;\n]+/).forEach(function (t) {
    t = t.trim(); if (!t) return;
    var m = /^(\D*?)(\d+)\s*-\s*(\D*?)(\d+)$/.exec(t);
    if (m && (m[3] === "" || m[3] === m[1]) && Number(m[4]) >= Number(m[2]) && Number(m[4]) - Number(m[2]) < 300) {
      for (var n = Number(m[2]); n <= Number(m[4]); n++) { var z = String(n); while (z.length < m[2].length) z = "0" + z; aus.push(m[1] + z); }
    } else aus.push(t);
  });
  return aus;
}
function tischeZeilen() { if (tischeEntwurf) return tischeEntwurf; return tischePlan().map(function (b) { return { n: b.n, t: tischeKomprimieren(b.t) }; }); }
function tischeBearbeitenHtml() {
  return '<div class="karte" id="tischeKarte"><div class="titel"><h2>Tische und Bereiche</h2></div><div class="inhalt">' +
    '<p style="margin-top:0">Hier legst du fest, welche <b>Tische</b> es gibt und in welchen <b>Bereichen</b> sie stehen (zum Beispiel Saal, Terrasse, Bar). Die Bedienung wählt den Tisch dann mit einem Tipp, und am Verkaufsgerät sind alle Tische einzeln zum Abrechnen aufrufbar.</p>' +
    '<p class="muted">So füllst du eine Zeile aus: <b>Bereich</b> (zum Beispiel <i>Saal</i>) und die <b>Tische</b>, getrennt durch Komma. Eine Reihe schreibst du als <i>1-20</i>, mit Buchstaben <i>T1-T8</i>. Auch Namen gehen: <i>Theke, Stammtisch</i>.</p>' +
    '<div id="tischeEditor"></div>' +
    '<div class="reihe umbruch" style="margin-top:8px"><button class="knopf" id="tischeNeuB" type="button">+ Bereich</button><button class="knopf" id="tischeBeispiel" type="button">Beispiel einfügen</button></div>' +
    '<div class="reihe umbruch" style="margin-top:10px"><button class="knopf voll" id="tischeSpeichern" type="button">Speichern</button><span id="tischeZahl" class="muted"></span></div>' +
    '<div id="tischeMeldung" class="muted" style="margin-top:6px"></div></div></div>';
}
function tischeEditorZeichnen() {
  var e = document.getElementById("tischeEditor"); if (!e) return;
  var z = tischeZeilen(); if (!z.length) z = tischeEntwurf = [{ n: "", t: "" }];
  var raster = 'display:grid;grid-template-columns:130px minmax(0,1fr) 118px;gap:6px;';
  e.innerHTML = '<div style="' + raster + 'font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px"><span>Bereich</span><span>Tische</span><span></span></div>' +
    z.map(function (x, i) {
      return '<div class="tbZeile" style="' + raster + 'margin-bottom:5px;align-items:center"><input class="bN" maxlength="24" placeholder="' + (i === 0 ? "z. B. Saal" : "Bereich") + '" value="' + esc(x.n) + '" style="padding:0 9px;height:40px;font-size:15px">' +
        '<input class="bT" placeholder="' + (i === 0 ? "z. B. 1-20" : "Tische") + '" value="' + esc(x.t) + '" style="padding:0 9px;height:40px;font-size:15px">' +
        '<span style="white-space:nowrap"><button type="button" class="knopf klein" data-tbauf="' + i + '" aria-label="nach oben">↑</button> <button type="button" class="knopf klein" data-tbab="' + i + '" aria-label="nach unten">↓</button> <button type="button" class="knopf klein" data-tbweg="' + i + '" aria-label="Bereich löschen">✕</button></span></div>';
    }).join("");
  var anz = z.reduce(function (s, x) { return s + tischeParsen(x.t).length; }, 0), zahl = document.getElementById("tischeZahl"); if (zahl) zahl.textContent = anz + " Tische";
}
function tischeEingabenLesen() {
  var zeilen = document.querySelectorAll("#tischeEditor .tbZeile"); if (!zeilen.length) return;
  tischeEntwurf = Array.prototype.map.call(zeilen, function (r) { return { n: r.querySelector(".bN").value, t: r.querySelector(".bT").value }; });
}
function tischeSpeichern() {
  tischeEingabenLesen();
  var m = document.getElementById("tischeMeldung"), zeige = function (t) { if (m) m.textContent = t; }, liste = [], fehler = "";
  (tischeEntwurf || []).forEach(function (x, i) {
    if (fehler || (!x.n.trim() && !x.t.trim())) return;
    if (!x.n.trim()) { fehler = "Zeile " + (i + 1) + ": Es fehlt der Name des Bereichs."; return; }
    liste.push({ n: x.n.trim(), t: tischeParsen(x.t) });
  });
  if (fehler) { zeige(fehler); return; }
  if (!wolkeBereit()) { zeige("Das geht nur mit Verbindung zur Ablage."); return; }
  zeige("Speichert …");
  rufeAblage({ aktion: "tische", bereiche: liste }).then(function (a) {
    if (!a.ok) { zeige(a.fehler || "Nicht gespeichert"); return; }
    db.einst = Object.assign({}, db.einst || {}, { tische: a.tische }); sichern(); tischeEntwurf = null; tischeEditorZeichnen();
    zeige(a.tische.length ? a.tische.length + " Bereiche gespeichert. Sie erscheinen auf allen Geräten nach dem nächsten Abgleich." : "Liste geleert.");
  }).then(null, function (f) { zeige("Keine Verbindung: " + (f && f.message || f)); });
}
document.addEventListener("click", function (e) {
  var t = e.target && e.target.closest ? e.target.closest("#tischeKarte button") : null; if (!t) return;
  var m = document.getElementById("tischeMeldung");
  if (t.id === "tischeNeuB") { tischeEingabenLesen(); tischeEntwurf = (tischeEntwurf || []).concat([{ n: "", t: "" }]); tischeEditorZeichnen(); var l = document.querySelectorAll("#tischeEditor .bN"); if (l.length) l[l.length - 1].focus(); return; }
  if (t.id === "tischeBeispiel") {
    tischeEingabenLesen();
    if ((tischeEntwurf || []).some(function (x) { return x.n.trim() || x.t.trim(); }) && !confirm("Das Beispiel ersetzt die Liste, die jetzt hier steht. Weitermachen?")) return;
    tischeEntwurf = [{ n: "Saal", t: "1-20" }, { n: "Terrasse", t: "T1-T8" }, { n: "Bar", t: "Theke, Stammtisch" }]; tischeEditorZeichnen();
    if (m) m.textContent = "Das ist ein Beispiel. Ändere Namen und Tische, lösche, was ihr nicht braucht, und drücke dann Speichern."; return;
  }
  var a = t.getAttribute("data-tbauf"), b = t.getAttribute("data-tbab"), c = t.getAttribute("data-tbweg");
  if (a === null && b === null && c === null) return;
  tischeEingabenLesen(); var z = tischeEntwurf, i = Number(a !== null ? a : (b !== null ? b : c));
  if (a !== null && i > 0) { var x = z[i]; z[i] = z[i - 1]; z[i - 1] = x; } else if (b !== null && i < z.length - 1) { var y = z[i]; z[i] = z[i + 1]; z[i + 1] = y; } else if (c !== null) z.splice(i, 1);
  tischeEditorZeichnen();
});
document.addEventListener("input", function (e) { if (e.target && e.target.closest && e.target.closest("#tischeEditor")) { tischeEingabenLesen(); var z = document.getElementById("tischeZahl"); if (z) z.textContent = (tischeEntwurf || []).reduce(function (s, x) { return s + tischeParsen(x.t).length; }, 0) + " Tische"; } });

/* Artikel und Preise: eine Tabelle zum Ausfüllen, mit Beispiel, Vorlage und Dateiimport */
var artikelEntwurf = null;   /* Eingaben, die noch nicht gespeichert sind (bleiben beim Neuzeichnen erhalten) */
var ARTIKEL_BEISPIEL = [
  ["Bier 0,3 l", "3,80", "G"], ["Bier 0,5 l", "4,80", "G"], ["Wein 0,2 l", "4,50", "G"], ["Apfelschorle", "3,00", "G"], ["Cola", "3,00", "G"], ["Wasser", "2,50", "G"], ["Kaffee", "2,50", "G"],
  ["Bratwurst", "4,50", "S"], ["Pommes", "4,00", "S"], ["Schnitzel mit Pommes", "14,50", "S"], ["Kuchen", "3,50", "S"]];
function artikelZeilen() {
  if (artikelEntwurf) return artikelEntwurf;
  return artikelListe().map(function (x) { return { n: x.n, p: eur(x.p).replace(/\./g, ""), g: x.g === "S" ? "S" : "G" }; });
}
function artikelBearbeitenHtml() {
  return '<div class="karte" id="artikelKarte"><div class="titel"><h2>Artikel und Preise</h2></div><div class="inhalt">' +
    '<p style="margin-top:0">Hier steht, was verkauft wird. Die Artikel erscheinen als <b>Tasten</b> im Reiter Abbuchen und in der App <b>Bestellung</b> (Getränke und Speisen getrennt). Ohne Liste werden Beträge von Hand eingetippt.</p>' +
    '<p class="muted">So füllst du eine Zeile aus: <b>Name</b> (zum Beispiel <i>Bier 0,3 l</i>), <b>Preis</b> in Euro (<i>3,80</i>), <b>Gruppe</b> Getränk oder Speise. Mit „+ Artikel“ kommt eine Zeile dazu, mit ✕ geht sie weg, mit ↑ ↓ änderst du die Reihenfolge.</p>' +
    '<div id="artikelEditor"></div>' +
    '<div class="reihe umbruch" style="margin-top:8px"><button class="knopf" id="artikelNeu" type="button">+ Artikel</button>' +
    '<button class="knopf" id="artikelBeispiel" type="button">Beispielliste einfügen</button>' +
    '<button class="knopf" id="artikelVorlage" type="button">Vorlage für Excel (CSV)</button>' +
    '<label class="knopf" style="cursor:pointer">Datei laden<input type="file" id="artikelDatei" accept=".csv,.txt,text/csv,text/plain" class="hide"></label></div>' +
    '<div class="reihe umbruch" style="margin-top:10px"><button class="knopf voll" id="artikelSpeichern" type="button">Speichern</button><span id="artikelZahl" class="muted"></span></div>' +
    '<div id="artikelMeldung" class="muted" style="margin-top:6px"></div></div></div>';
}
function artikelEditorZeichnen() {
  var e = document.getElementById("artikelEditor"); if (!e) return;
  var z = artikelZeilen();
  if (!z.length) z = artikelEntwurf = [{ n: "", p: "", g: "G" }];
  e.innerHTML = '<div style="display:grid;grid-template-columns:minmax(0,1fr) 78px 112px 118px;gap:6px;font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px"><span>Artikel</span><span>Preis €</span><span>Gruppe</span><span></span></div>' +
    z.map(function (x, i) {
      return '<div class="artZeile" data-i="' + i + '" style="display:grid;grid-template-columns:minmax(0,1fr) 78px 112px 118px;gap:6px;margin-bottom:5px;align-items:center">' +
        '<input class="aN" maxlength="24" placeholder="' + (i === 0 ? "z. B. Bier 0,3 l" : "Name") + '" value="' + esc(x.n) + '" style="padding:0 9px;height:40px;font-size:15px">' +
        '<input class="aP" inputmode="decimal" placeholder="' + (i === 0 ? "3,80" : "0,00") + '" value="' + esc(x.p) + '" style="padding:0 9px;height:40px;font-size:15px;text-align:right">' +
        '<select class="aG" style="padding:0 6px;height:40px;line-height:1.2;font-size:15px"><option value="G"' + (x.g === "S" ? '' : ' selected') + '>Getränk</option><option value="S"' + (x.g === "S" ? ' selected' : '') + '>Speise</option></select>' +
        '<span style="white-space:nowrap"><button type="button" class="knopf klein" data-aauf="' + i + '" aria-label="nach oben">↑</button> <button type="button" class="knopf klein" data-aab="' + i + '" aria-label="nach unten">↓</button> <button type="button" class="knopf klein" data-aweg="' + i + '" aria-label="Zeile löschen">✕</button></span></div>';
    }).join("");
  var zahl = document.getElementById("artikelZahl"); if (zahl) zahl.textContent = z.filter(function (x) { return x.n.trim(); }).length + " von 30 Artikeln";
}
function artikelEingabenLesen() {
  var zeilen = document.querySelectorAll("#artikelEditor .artZeile"); if (!zeilen.length) return;
  artikelEntwurf = Array.prototype.map.call(zeilen, function (r) { return { n: r.querySelector(".aN").value, p: r.querySelector(".aP").value, g: r.querySelector(".aG").value }; });
}
function artikelTextFuellen() { artikelEditorZeichnen(); }
function artikelAusDatei(text) {
  var zeilen = String(text || "").replace(/^\ufeff/, "").split(/\r?\n/).filter(function (z) { return z.trim(); });
  if (!zeilen.length) return [];
  var trenner = zeilen[0].indexOf(";") >= 0 ? ";" : (zeilen[0].indexOf("\t") >= 0 ? "\t" : ",");
  var aus = [];
  zeilen.forEach(function (z, i) {
    var t = z.split(trenner).map(function (x) { return x.replace(/^\s*"?|"?\s*$/g, ""); });
    if (i === 0 && /^name|^artikel/i.test(t[0]) && /preis/i.test(t[1] || "")) return;
    if (!t[0]) return;
    aus.push({ n: t[0].slice(0, 24), p: t[1] || "", g: /^s/i.test(t[2] || "") ? "S" : "G" });
  });
  return aus;
}
function artikelSpeichern() {
  artikelEingabenLesen();
  var m = document.getElementById("artikelMeldung"), zeige = function (t) { if (m) m.textContent = t; };
  var liste = [], fehler = "";
  (artikelEntwurf || []).forEach(function (x, i) {
    if (fehler || (!x.n.trim() && !String(x.p).trim())) return;
    var p = centAus(x.p);
    if (!x.n.trim()) { fehler = "Zeile " + (i + 1) + ": Es fehlt der Name."; return; }
    if (!(p >= 0)) { fehler = "Zeile " + (i + 1) + " („" + x.n.trim() + "“): Der Preis fehlt oder ist keine Zahl. Richtig zum Beispiel 3,80"; return; }
    liste.push({ n: x.n.trim(), p: p, g: x.g === "S" ? "S" : "G" });
  });
  if (fehler) { zeige(fehler); return; }
  if (!wolkeBereit()) { zeige("Das geht nur mit Verbindung zur Ablage."); return; }
  zeige("Speichert …");
  rufeAblage({ aktion: "artikel", artikel: liste }).then(function (a) {
    if (!a.ok) { zeige(a.fehler || "Nicht gespeichert"); return; }
    db.einst = Object.assign({}, db.einst || {}, { artikel: a.artikel, artikelV: a.artikelV }); sichern(); wk = []; artikelEntwurf = null; artikelZeichnen(); artikelEditorZeichnen();
    zeige(a.artikel.length ? a.artikel.length + " Artikel gespeichert. Sie erscheinen auf allen Geräten nach dem nächsten Abgleich." : "Liste geleert.");
  }).then(null, function (f) { zeige("Keine Verbindung: " + (f && f.message || f)); });
}
document.addEventListener("click", function (e) {
  var t = e.target && e.target.closest ? e.target.closest("#artikelKarte button") : null; if (!t) return;
  var m = document.getElementById("artikelMeldung");
  if (t.id === "artikelNeu") { artikelEingabenLesen(); artikelEntwurf = (artikelEntwurf || []).concat([{ n: "", p: "", g: "G" }]); artikelEditorZeichnen(); var l = document.querySelectorAll("#artikelEditor .aN"); if (l.length) l[l.length - 1].focus(); return; }
  if (t.id === "artikelBeispiel") {
    artikelEingabenLesen();
    var vorhanden = (artikelEntwurf || []).some(function (x) { return x.n.trim(); });
    if (vorhanden && !confirm("Die Beispielliste ersetzt die Liste, die jetzt hier steht. Weitermachen?")) return;
    artikelEntwurf = ARTIKEL_BEISPIEL.map(function (x) { return { n: x[0], p: x[1], g: x[2] }; }); artikelEditorZeichnen();
    if (m) m.textContent = "Das ist ein Beispiel. Ändere Namen und Preise, lösche, was ihr nicht braucht, und drücke dann Speichern."; return;
  }
  if (t.id === "artikelVorlage") {
    var csv = "\ufeffName;Preis;Gruppe\r\nBier 0,3 l;3,80;Getränk\r\nCola;3,00;Getränk\r\nSchnitzel mit Pommes;14,50;Speise\r\n";
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "artikel-vorlage.csv"; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    if (m) m.textContent = "Vorlage gespeichert. In Excel füllen (Spalten Name, Preis, Gruppe), als CSV speichern und hier mit „Datei laden“ einlesen."; return;
  }
  var i = t.getAttribute("data-aauf") !== null ? Number(t.getAttribute("data-aauf")) : (t.getAttribute("data-aab") !== null ? Number(t.getAttribute("data-aab")) : (t.getAttribute("data-aweg") !== null ? Number(t.getAttribute("data-aweg")) : -1));
  if (i < 0) return;
  artikelEingabenLesen(); var z = artikelEntwurf;
  if (t.getAttribute("data-aauf") !== null && i > 0) { var x = z[i]; z[i] = z[i - 1]; z[i - 1] = x; }
  else if (t.getAttribute("data-aab") !== null && i < z.length - 1) { var y = z[i]; z[i] = z[i + 1]; z[i + 1] = y; }
  else if (t.getAttribute("data-aweg") !== null) z.splice(i, 1);
  artikelEditorZeichnen();
});
document.addEventListener("change", function (e) {
  var f = e.target; if (!f) return;
  if (f.id === "artikelDatei" && f.files && f.files[0]) {
    var r = new FileReader(), m = document.getElementById("artikelMeldung");
    r.onload = function () {
      var l = artikelAusDatei(r.result);
      if (!l.length) { if (m) m.textContent = "In der Datei habe ich keine Artikel gefunden. Spalten: Name; Preis; Gruppe."; return; }
      artikelEntwurf = l.slice(0, 30); artikelEditorZeichnen();
      if (m) m.textContent = l.length + " Artikel aus der Datei gelesen. Prüfen und dann Speichern." + (l.length > 30 ? " Es wurden nur die ersten 30 übernommen." : "");
    };
    r.readAsText(f.files[0], "utf-8"); f.value = "";
  } else if (f.closest && f.closest("#artikelEditor")) artikelEingabenLesen();
});
document.addEventListener("input", function (e) { if (e.target && e.target.closest && e.target.closest("#artikelEditor")) artikelEingabenLesen(); });

/* ======================= Zusammenfassung für den Gastgeber ======================= */
function gastgeberDaten() {
  var idx = {}, pro = {};
  db.buchungen.forEach(function (b) { idx[b.id] = b; });
  function z(nr) { return pro[nr] || (pro[nr] = { nr: nr, verbrauch: 0, tg: 0, ausg: 0, fund: 0, rest: 0 }); }
  db.buchungen.forEach(function (b) {
    var k = z(b.karte), art = b.art; k.rest += b.cent;
    if (art === "storno") { var o = idx[b.ref]; if (!o) return; art = o.art; }
    if (art === "ab") k.verbrauch += -b.cent;
    else if (art === "trinkgeld") { k.verbrauch += -b.cent; k.tg += -b.cent; }
    else if (art === "auszahlung") k.ausg += -b.cent;
    else if (art === "fundkarte") { k.ausg += -b.cent; k.fund += -b.cent; }
  });
  var liste = Object.keys(pro).sort().map(function (nr) { var k = pro[nr]; k.eingang = k.rest + k.verbrauch + k.ausg; k.name = kartenName(nr) || ""; return k; })
    .filter(function (k) { return k.eingang || k.verbrauch || k.ausg || k.rest; });
  var t = { eingang: 0, verbrauch: 0, tg: 0, ausg: 0, fund: 0, rest: 0, minus: 0, anzahl: liste.length };
  liste.forEach(function (k) { t.eingang += k.eingang; t.verbrauch += k.verbrauch; t.tg += k.tg; t.ausg += k.ausg - k.fund; t.fund += k.fund; if (k.rest > 0) t.rest += k.rest; else t.minus += -k.rest; });
  return { karten: liste, summe: t };
}
function gastgeberHtml() {
  var d = gastgeberDaten(), t = d.summe, a = db.anlass || {}, offen = ausstehende().length;
  var kopf = '<h1 style="margin:0;font-size:22pt">Zusammenfassung</h1><p style="margin:2mm 0 4mm;color:#57685C">' + esc([a.name, a.verein].filter(Boolean).join(" · ")) + (a.name || a.verein ? " · " : "") + esc(zeitpunkt(Date.now())) + '</p>';
  var zahl = function (txt, wert, klein) { return '<div style="flex:1;border:1px solid #8a7a52;background:#F5EEDC;padding:3mm;border-radius:2mm"><div style="font-size:9pt;color:#57685C">' + txt + '</div><div style="font-size:17pt;font-weight:700">' + wert + '</div>' + (klein ? '<div style="font-size:8.5pt;color:#57685C">' + klein + '</div>' : '') + '</div>'; };
  var summen = '<div style="display:flex;gap:3mm;margin-bottom:3mm">' + zahl("Geladen", euro(t.eingang), t.anzahl + " Karten") + zahl("Verbraucht", euro(t.verbrauch), "davon Trinkgeld " + euro(t.tg)) +
    zahl("Ausgezahlt", euro(t.ausg), t.fund ? "dazu eingezogen " + euro(t.fund) : "") + zahl("Rest auf Karten", euro(t.rest), t.minus ? "offen (Minus): " + euro(t.minus) : "") + '</div>';
  var zeilen = d.karten.map(function (k) {
    return '<tr><td>' + esc(k.nr) + '</td><td>' + esc(k.name) + '</td><td class="r">' + euro(k.eingang) + '</td><td class="r">' + euro(k.verbrauch) + '</td><td class="r">' + euro(k.ausg) + '</td><td class="r"><b>' + euro(k.rest) + '</b></td></tr>';
  }).join("");
  return '<style>.gh td,.gh th{border-bottom:1px solid #CDB77E;padding:1.4mm 2mm;font-size:9.5pt;text-align:left}.gh th{background:#F5EEDC;border-top:1px solid #8a7a52}.gh .r{text-align:right;white-space:nowrap}.gh tr{page-break-inside:avoid}.gh thead{display:table-header-group}</style>' +
    '<div style="font-family:Georgia,serif;padding:14mm 16mm;font-size:11pt;color:#10251A">' + kopf + summen +
    (offen ? '<p style="background:#F7E7E2;padding:2mm 3mm;border-radius:2mm;font-size:9.5pt;margin:2mm 0">Achtung: ' + offen + ' Buchung(en) dieses Geräts sind noch nicht in der Ablage. Die Zahlen können sich noch ändern.</p>' : '') +
    (function () { var l = artikelSumme(db.buchungen); return l.length ? '<table class="gh" style="width:60%;border-collapse:collapse;margin:2mm 0 4mm"><thead><tr><th colspan="2">Verbrauch nach Artikel</th></tr></thead><tbody>' + l.map(function (z) { return '<tr><td>' + z.anzahl + ' × ' + esc(z.name) + ' (' + euro(z.preis) + ')</td><td class="r">' + euro(z.summe) + '</td></tr>'; }).join("") + '</tbody></table>' : ''; })() +
    '<table class="gh" style="width:100%;border-collapse:collapse;margin-top:2mm"><thead><tr><th>Karte</th><th>Name</th><th class="r">Geladen</th><th class="r">Verbraucht</th><th class="r">Ausgezahlt</th><th class="r">Rest</th></tr></thead><tbody>' + zeilen + '</tbody></table>' +
    '<p style="font-size:8.5pt;color:#57685C;margin-top:4mm">„Geladen“ enthält Übertrag, Korrekturen und umgebuchte Beträge. „Verbraucht“ enthält Trinkgeld. Zurückgenommene Buchungen sind abgezogen.</p></div>';
}
function gastgeberZeigen(csv) {
  var los = function () {
    if (!Object.keys(db.karten).length && !db.buchungen.length) { vMeld("Noch keine Karten und Buchungen"); return; }
    if (csv) {
      var d = gastgeberDaten(), f = function (c) { return (c / 100).toFixed(2).replace(".", ","); };
      var zeilen = ["Karte;Name;Geladen;Verbraucht;davon Trinkgeld;Ausgezahlt;Eingezogen;Rest"].concat(d.karten.map(function (k) {
        return [k.nr, '"' + String(k.name).replace(/"/g, '""') + '"', f(k.eingang), f(k.verbrauch), f(k.tg), f(k.ausg - k.fund), f(k.fund), f(k.rest)].join(";");
      }));
      var blob = new Blob(["\ufeff" + zeilen.join("\r\n")], { type: "text/csv;charset=utf-8" }), l = document.createElement("a"), n = new Date();
      l.href = URL.createObjectURL(blob); l.download = "gastgeber-zusammenfassung-" + n.getFullYear() + zwei(n.getMonth() + 1) + zwei(n.getDate()) + ".csv";
      document.body.appendChild(l); l.click(); document.body.removeChild(l); setTimeout(function () { URL.revokeObjectURL(l.href); }, 1000);
    } else drucken(gastgeberHtml());
  };
  if (wolkeBereit()) syncJetzt(10000).then(los, los); else los();
}
function sicherungsListeHtml() {
  var l = verwaltungStand.sicherungen;
  if (!l) return '<p class="muted">Noch nicht geladen.</p>';
  if (!l.length) return '<p class="muted">Keine Sicherungen vorhanden.</p>';
  return l.slice(0, 15).map(function (s) {
    return '<div class="zeile"><span class="grow">' + esc(s.name.replace("guthabenkasse-sicherung-", "")) + '</span><span class="muted">' + Math.round(s.groesse / 1024) + ' kB</span><button class="knopf klein" data-wiederher="' + esc(s.name) + '">Wiederherstellen</button></div>';
  }).join("");
}

function berichtDruckenV2(b) {
  $("bogen").className = "";
  $("bogen").innerHTML = '<div style="font-family:Georgia,serif;padding:16mm;font-size:13px"><h1 style="margin:0">Abrechnung</h1><p>' + esc(b.anlass || "") + ' · ' + esc(zeitpunkt(Date.parse(b.zeit))) + '</p>' +
    '<p><b>Umsatz ' + euro(b.umsatz.netto) + '</b> · Trinkgeld ' + euro(b.trinkgeld) + ' · noch auf Karten ' + euro(b.nochAufKarten) + '</p>' + berichtHtmlV2(b) + '</div>';
  setTimeout(function () { window.print(); }, 80);
}
function berichtHolen(mailen) {
  return rufeAblage({ aktion: "bericht", mailen: !!mailen, meldung: { geraet: db.geraet, n: (db.kette[db.geraet] || { n: 0 }).n, k: (db.kette[db.geraet] || { k: "" }).k } }).then(function (a) {
    if (a.ok) { verwaltungStand.bericht = a.bericht; zeichneVerwaltung(); if (mailen) vMeld(a.mail && a.mail.gesendet ? "Mail an " + a.mail.an + " gesendet" : "Mail nicht gesendet" + (a.mail && a.mail.fehler ? ": " + a.mail.fehler : "")); }
    else vMeld(a.fehler || "Keine Antwort");
    return a;
  });
}
abschlussStart = function () {
  if (!wolkeBereit()) { abschlussDrucken(); return; }
  syncJetzt(10000).then(function () { return berichtHolen(false); }).then(function (a) { if (a && a.ok) berichtDruckenV2(a.bericht); }).catch(function (f) { melden("Keine Verbindung: " + f.message); });
};

function v2Verwaltung(e) {
  var t = e.target; if (!t || !t.closest) return;
  var knopf = t.closest("button"); if (!knopf) return;
  var id = knopf.id;
  if (knopf.getAttribute("data-gesehen")) { db.abgelehnt.forEach(function (x) { x.gesehen = true; }); sichern(); zeichneVerwaltung(); zeichneMeine(); zeichneStatus(); return; }
  if (knopf.getAttribute("data-modus")) { db.modus = knopf.getAttribute("data-modus"); sichern(); zeichneEinstellungen(); return; }
  if (knopf.getAttribute("data-tm")) { trinkModusSetzen(knopf.getAttribute("data-tm")); return; }
  if (knopf.getAttribute("data-gentf")) { geraetEntfernen(knopf.getAttribute("data-gentf")); return; }
  if (knopf.getAttribute("data-wiederher")) { wiederherstellen(knopf.getAttribute("data-wiederher")); return; }
  if (!id) return;
  var ab = function (p) { p.then(null, function (f) { vMeld("Keine Verbindung: " + (f && f.message || f)); }); };
  switch (id) {
    case "vJetzt": vMeld("Gleicht ab …"); ab(syncJetzt(15000).then(function (a) { vMeld(a && a.ok ? "Abgeglichen" : "Nicht abgeglichen: " + (a && a.fehler)); zeichneVerwaltung(); })); break;
    case "btnWolkeJetzt": ab(syncJetzt(15000).then(function () { zeichneWolke(); })); break;
    case "vPruefen": ab(rufeAblage({ aktion: "pruefen", ids: [] }).then(function (a) { vMeld(a.ok ? "Die Ablage antwortet richtig (Folgenummer " + a.seq + ")" : "Ablage: " + (a.fehler || "?")); })); break;
    case "btnAbend": abendAbschliessen(); break;
    case "artikelSpeichern": artikelSpeichern(); break;
    case "tischeSpeichern": tischeSpeichern(); break;
    case "vGastgeber": gastgeberZeigen(false); break;
    case "vGastgeberCsv": gastgeberZeigen(true); break;
    case "vAuswerten": ab(berichtHolen(false)); break;
    case "vAbschlussMail": ab(berichtHolen(true)); break;
    case "vAbschlussDruck": if (verwaltungStand.bericht) berichtDruckenV2(verwaltungStand.bericht); else vMeld("Erst auswerten"); break;
    case "sNeu": ab(rufeAblage({ aktion: "sicherung", was: "erstellen" }).then(function (a) { vMeld(a.ok ? "Gesichert: " + a.name : (a.fehler || "?")); return sicherungenLaden(); })); break;
    case "sListe": ab(sicherungenLaden()); break;
    case "sLokal": sicherungSpeichern(); break;
    case "pinBtn": var p = document.getElementById("pinNeu").value.trim(); db.pin = p ? kettenHash("pin|" + p) : ""; sichern(); vMeld(p ? "PIN gesetzt" : "PIN entfernt"); break;
    case "eSpeichern": einstSpeichern(); break;
    case "bDruck": bestehendeDrucken(); break;
    case "kmAnlegenDrucken": if (kartenPlanMerker) kartenAnlegen(kartenPlanMerker, true); break;
    case "kmAnlegen": if (kartenPlanMerker) kartenAnlegen(kartenPlanMerker, false); break;
    case "kmZu": kartenModalZu(); break;
    case "rDruck": rueckDrucken(false); break;
    case "rProbe": rueckDrucken(true); break;
    case "rWeg": rueck.bild = ""; rueckSichern(); rueckZeichnen(); melden("Standard-Rückseite (Anleitung) eingestellt"); break;
    case "gEntfernen": geraetEntfernen(); break;
    case "vNeuLaden":
      if (!confirm("Karten und Stand neu von der Ablage laden? Wartende Kartenänderungen dieses Geräts (" + db.ops.length + ") werden verworfen.")) break;
      db.ops = []; db.opsFehler = ""; db.karten = {}; db.geloescht = {}; db.cursor = 0; db.kv = 0; sichern();
      vMeld("Lädt neu …"); ab(syncJetzt(15000).then(function (a) { vMeld(a && a.ok ? "Neu geladen: " + Object.keys(db.karten).length + " Karten" : "Nicht möglich: " + (a && a.fehler)); zeichneAlles(); zeichneVerwaltung(); })); break;
  }
}
function sicherungenLaden() {
  return rufeAblage({ aktion: "sicherung", was: "liste" }).then(function (a) { if (a.ok) { verwaltungStand.sicherungen = a.liste; var k = document.getElementById("sListeKasten"); if (k) k.innerHTML = sicherungsListeHtml(); } else vMeld(a.fehler || "?"); });
}
function wiederherstellen(name) {
  var w = adminWort("Stand der Ablage durch " + name + " ersetzen?"); if (!w) return;
  rufeAblage({ aktion: "sicherung", was: "wiederherstellen", name: name }, w).then(function (a) {
    if (a.neuer && confirm(a.fehler)) return rufeAblage({ aktion: "sicherung", was: "wiederherstellen", name: name, ueberschreiben: true }, w);
    return a;
  }).then(function (a) {
    if (a.ok) { db.cursor = 0; db.kv = 0; db.buchungen = db.buchungen.filter(function (b) { return !b.s; }); sichern(); vMeld("Wiederhergestellt (" + a.buchungen + " Buchungen); vorher gesichert als " + a.vorher); syncJetzt(15000).then(zeichneVerwaltung); }
    else if (!a.neuer) vMeld(a.fehler || "?");
  }).then(null, function (f) { vMeld("Keine Verbindung: " + f.message); });
}
function einstSpeichern() {
  var w = adminWort("Einstellungen für alle Geräte ändern"); if (!w) return;
  var c = geldFeld("eOffline");
  rufeAblage({ aktion: "einstellungen", einst: { anschreiben: document.getElementById("eAnschreiben").checked, offlineLimit: c === null ? 2000 : c } }, w).then(function (a) {
    if (a.ok) { db.einst = a.einst; sichern(); vMeld("Gespeichert"); zeichneEinstellungen(); } else vMeld(a.fehler || "?");
  }).then(null, function (f) { vMeld("Keine Verbindung: " + f.message); });
}
function geraetEntfernen(buchstabe) {
  var b = buchstabe || prompt("Welches Gerät aus der Liste entfernen? (Buchstabe)"); if (!b) return;
  if (!confirm("Gerät " + b.toUpperCase() + " aus der Liste entfernen?\n\nSeine bisherigen Buchungen bleiben erhalten. Der Buchstabe wird frei und kann von einem Gerät neu belegt werden. Hat das Gerät seinen Speicher verloren, besser einen neuen Buchstaben wählen (sonst meldet die Prüfung doppelte Nummern).")) return;
  var w = adminWort("Gerät " + b.toUpperCase() + " entfernen"); if (!w) return;
  rufeAblage({ aktion: "geraete", was: "entfernen", id: b.toUpperCase() }, w).then(function (a) { vMeld(a.ok ? "Entfernt" : (a.fehler || "?")); return syncJetzt(10000); }).then(zeichneVerwaltung).then(null, function () {});
}

/* ======================= Karte ersetzen und sperren ======================= */
var _detailHtml = detailHtml;
detailHtml = function (nr) {
  var h = _detailHtml(nr), k = db.karten[nr] || {}, status = k.status === "gesperrt" ? (k.ersetztDurch ? "Ersetzt durch " + k.ersetztDurch : "Gesperrt") : "";
  var zusatz = '<div class="reihe umbruch" style="margin:0 0 10px">' +
    (status ? '<span class="hinweis" style="margin:0">' + esc(status) + '</span>' : '') +
    (!k.ersetztDurch ? '<button class="knopf" data-tat="ersetzen">Karte ersetzen</button>' : '') +
    (saldo(nr) > 0 && !k.ersetztDurch ? '<button class="knopf" data-tat="einziehen">Karte einziehen (Fundkarte)</button>' : '') +
    (k.status === "gesperrt" ? (k.ersetztDurch ? '' : '<button class="knopf" data-tat="freigeben">Freigeben</button>') : '<button class="knopf" data-tat="sperren">Sperren</button>') + '</div>';
  h = h.replace('<div class="verlauf">', kartenArtikelHtml(nr, true) + '<div class="verlauf">');
  return h.replace('<div class="reihe umbruch">', zusatz + '<div class="reihe umbruch">');
};
function kartenAktion(was, nr) {
  if (!wolkeBereit()) { melden("Das geht nur mit Verbindung zur Ablage"); return; }
  if (was === "sperren") {
    var grund = prompt("Karte " + nr + " sperren – Grund (zum Beispiel „verloren“):"); if (grund === null) return;
    db.ops.push({ was: "sperren", nr: nr, grund: grund }); if (db.karten[nr]) db.karten[nr].status = "gesperrt";
    sichern(); opsSenden().then(function () { return syncJetzt(10000); }).then(function () { zeichneAlles(); melden("Karte gesperrt"); });
  } else if (was === "freigeben") {
    var w = adminWort("Karte " + nr + " wieder freigeben"); if (!w) return;
    rufeAblage({ aktion: "karten", was: "freigeben", nr: nr }, w).then(function (a) { melden(a.ok ? "Freigegeben" : (a.fehler || "?")); return syncJetzt(10000); }).then(function () { zeichneAlles(); });
  } else if (was === "einziehen") {
    var gu = saldo(nr);
    if (!(gu > 0)) { melden("Auf dieser Karte liegt kein Guthaben"); return; }
    if (!confirm("Karte " + nr + " einziehen?\n\n" + euro(gu) + " werden als Trinkgeld auf alle Beteiligten des Abends verteilt (gleiche Teile, alle, die gebucht haben). Die Karte steht danach auf 0 und bleibt gültig.")) return;
    var idF = "fk-" + neueId();
    syncJetzt(10000).then(function () {
      return rufeAblage({ aktion: "karten", was: "einziehen", nr: nr, id: idF, wer: db.bediener || "" });
    }).then(function (a) {
      if (!a.ok) { melden(a.fehler || "Nicht eingezogen"); return; }
      return syncJetzt(10000).then(function () { zeichneAlles(); melden("Karte eingezogen – " + euro(a.betrag) + " als Trinkgeld verbucht"); });
    }).then(null, function (f) { melden("Keine Verbindung: " + f.message); });
  } else if (was === "ersetzen") {
    var neu = nummerSchreiben(naechsteKartenNummer()), g = saldo(nr);
    if (g < 0) { melden("Eine Karte im Minus wird nicht ersetzt – erst begleichen"); return; }
    if (!confirm("Karte " + nr + " durch die neue Karte " + neu + " ersetzen?\n\nDas Guthaben (" + euro(g) + ") wird auf die neue Karte übertragen, die alte Karte wird gesperrt. Die neue Karte wird danach gedruckt.")) return;
    var code = pruefCodeNeu(), idE = "ers-" + neueId();
    syncJetzt(10000).then(function () {
      return rufeAblage({ aktion: "karten", was: "ersetzen", alt: nr, neu: neu, code: code, id: idE, wer: db.bediener || "" });
    }).then(function (a) {
      if (!a.ok) { melden(a.fehler || "Nicht ersetzt"); return; }
      db.karten[neu] = { nr: neu, ts: Date.now(), code: code, status: "aktiv" };
      var altK = db.karten[nr]; if (altK && altK.name) { db.karten[neu].name = altK.name; db.karten[neu].zusatz = altK.zusatz || ""; }
      if (db.karten[nr]) { db.karten[nr].status = "gesperrt"; db.karten[nr].ersetztDurch = neu; }
      sichern();
      return syncJetzt(10000).then(function () {
        zeichneAlles(); melden("Ersetzt – Guthaben " + euro(a.uebertragen) + " übertragen");
        drucken(_kartenBlatt([neu]));
      });
    }).then(null, function (f) { melden("Keine Verbindung: " + f.message); });
  }
}
function v2Detail(e) {
  var t = e.target.closest ? e.target.closest("[data-tat]") : null;
  if (!t) return;
  var was = t.getAttribute("data-tat");
  if (was !== "ersetzen" && was !== "sperren" && was !== "freigeben" && was !== "einziehen") return;
  var nr = offeneKarte; if (!nr) return;
  e.stopPropagation(); kartenAktion(was, nr);
}

/* ======================= Bestehende Karten nochmal drucken ======================= */
function bestehendeDrucken() {
  var r = bereichNummern($("bVon").value, $("bBis").value), nrs;
  if (r.fehler) { melden(r.fehler); return; }
  var nurGuthaben = $("bGuth").checked;
  var liste = r.leer ? aktiveKarten() : r.alle.filter(function (n) { return db.karten[n] && !istGeloescht(n); });
  nrs = liste.filter(function (n) { var k = db.karten[n]; return !(k && k.status === "gesperrt") && (!nurGuthaben || saldo(n) > 0); });
  var weg = liste.length - nrs.length;
  if (!nrs.length) { melden("Keine passenden Karten gefunden" + (weg ? " (" + weg + " gesperrt oder ohne Guthaben)" : "")); return; }
  if (nrs.length > 200 && !confirm(nrs.length + " Karten drucken?")) return;
  nrs.sort();
  nurWiederdruck = true;
  try { drucken(kartenBlatt(nrs)); } finally { nurWiederdruck = false; }
  melden(nrs.length + " Karte(n) zum Drucken" + (weg ? " · " + weg + " ausgelassen (gesperrt oder ohne Guthaben)" : ""));
}

/* ======================= Rückseite der Karten drucken =======================
   Dasselbe Raster wie die Vorderseite (aus dem Druck gemessen): Spalten bei 16 und 109 mm, Zeilen bei
   12, 72, 132 und 192 mm, Karte 85 × 54 mm. Ein Bild für alle Karten, auf A4 achtmal. */
var RUECK_KEY = "guthabenkasse.rueckseite.v1";
/* Standard: die Rückseite mit der Gebrauchsanleitung (kein Anlass, für jede Veranstaltung) */
var RUECK_STANDARD = "__RUECK_STANDARD__";
var rueck = { bild: "", x: 0, y: 0, anschnitt: true, dreh: false, blaetter: 1 };
try { var rg = JSON.parse(localStorage.getItem(RUECK_KEY) || "{}"); for (var rk in rg) rueck[rk] = rg[rk]; } catch (e) {}
function rueckSichern() { try { localStorage.setItem(RUECK_KEY, JSON.stringify(rueck)); } catch (e) { melden("Das Bild ist für den Gerätespeicher zu groß – bitte ein kleineres wählen."); } }

/* Bild verkleinern (höchstens 1100 Pixel breit ≈ 300 dpi bei 88 mm) und als JPEG merken */
function rueckBildLaden(datei) {
  if (!datei) return;
  var fr = new FileReader();
  fr.onload = function () {
    var bild = new Image();
    bild.onload = function () {
      var f = Math.min(1, 1100 / bild.width), w = Math.round(bild.width * f), h = Math.round(bild.height * f);
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(bild, 0, 0, w, h);
      rueck.bild = c.toDataURL("image/jpeg", 0.92); rueckSichern(); rueckZeichnen();
      var verh = bild.width / bild.height, soll = rueck.anschnitt ? 88 / 57 : 85 / 54;
      if (Math.abs(verh - soll) > 0.03) melden("Hinweis: das Bild hat nicht genau das Seitenverhältnis " + (rueck.anschnitt ? "88 × 57" : "85 × 54") + " mm – es wird zugeschnitten.");
    };
    bild.onerror = function () { melden("Das Bild konnte nicht gelesen werden."); };
    bild.src = fr.result;
  };
  fr.readAsDataURL(datei);
}
function rueckZeichnen() {
  var v = document.getElementById("rVorschau"); if (!v) return;
  v.innerHTML = '<img src="' + (rueck.bild || RUECK_STANDARD) + '" alt="" style="max-width:100%;max-height:120px;border:1px solid #CDB77E;border-radius:3px">' +
    '<div class="muted" style="margin-top:4px">' + (rueck.bild ? 'Eigenes Bild' : 'Standard: Rückseite mit der Gebrauchsanleitung (Deutsch/Englisch), für jede Veranstaltung nutzbar') + '</div>';
  var f = function (id, w) { var e = document.getElementById(id); if (e && document.activeElement !== e) { if (e.type === "checkbox") e.checked = !!w; else e.value = w; } };
  f("rX", rueck.x); f("rY", rueck.y); f("rAnschnitt", rueck.anschnitt); f("rDreh", rueck.dreh); f("rBlaetter", rueck.blaetter);
}
function rueckEinlesen() {
  var z = function (id, min, max, std) { var e = document.getElementById(id); var n = e ? parseFloat(String(e.value).replace(",", ".")) : NaN; return isNaN(n) ? std : Math.max(min, Math.min(max, n)); };
  rueck.x = z("rX", -5, 5, 0); rueck.y = z("rY", -5, 5, 0);
  rueck.anschnitt = !!(document.getElementById("rAnschnitt") || {}).checked;
  rueck.dreh = !!(document.getElementById("rDreh") || {}).checked;
  rueck.blaetter = Math.round(z("rBlaetter", 1, 100, 1)); rueckSichern();
}
/* Eine Seite: acht Plätze wie auf der Vorderseite. Gedreht (Blatt um 180° eingelegt) liegt das Raster
   am unteren Rand gespiegelt: 297 − 246 = 51 mm oben. */
function rueckSeite(passprobe) {
  var an = rueck.anschnitt ? 1.5 : 0, plaetze = "";
  for (var i = 0; i < 8; i++) {
    var inhalt;
    if (passprobe) {
      inhalt = '<svg viewBox="0 0 85 54" width="85mm" height="54mm" style="display:block"><rect x="0.13" y="0.13" width="84.74" height="53.74" fill="none" stroke="#000" stroke-width=".25"/>' +
        '<path d="M42.5 46.5v8M38.5 50.5h8" stroke="#000" stroke-width=".2" fill="none" transform="translate(0,-23.5)"/>' +
        '<text x="3" y="6" font-size="3" font-family="Arial,sans-serif">Passprobe ' + (i + 1) + '</text></svg>';
    } else {
      inhalt = '<img src="' + (rueck.bild || RUECK_STANDARD) + '" alt="" style="position:absolute;left:' + (-an) + 'mm;top:' + (-an) + 'mm;width:' + (85 + 2 * an) + 'mm;height:' + (54 + 2 * an) + 'mm;object-fit:cover;' + (rueck.dreh ? 'transform:rotate(180deg);' : '') + '">';
    }
    plaetze += '<div style="width:85mm;height:54mm;position:relative;overflow:visible">' + inhalt + '</div>';
  }
  /* Versatz über den Seitenrand, nicht über „position“: das Blatt wird nie breiter als 210 mm
     (sonst schrumpft der Druck die Seite, und alles verrutscht). */
  var oben = (rueck.dreh ? 51 : 12) + rueck.y, links = 10 + rueck.x, rechts = 10 - rueck.x;
  return '<div class="bogen karten" style="break-after:page;page-break-after:always;padding:' + oben + 'mm ' + rechts + 'mm ' + (rueck.dreh ? 0 : 12) + 'mm ' + links + 'mm">' + plaetze + '</div>';
}
function rueckDrucken(passprobe) {
  rueckEinlesen();
  var seiten = "", n = passprobe ? 1 : rueck.blaetter;
  for (var i = 0; i < n; i++) seiten += rueckSeite(passprobe);
  drucken(seiten);
}

/* ======================= Auszahlung am Ende des Festes (nur Terminal) =======================
   Karte scannen oder Nummer tippen → der Stand wird frisch abgeglichen → ein großer Knopf zahlt aus.
   Darunter die Liste aller Karten mit Restguthaben und die Summe, die noch auszuzahlen ist. */
var azLaeuft = false, azAktuell = null;
var _kameraIds = kameraIds;
kameraIds = function (t) { return t === "aus" ? { video: "video3", hinweis: "kameraHinweis3", knopf: "btnKamera3" } : _kameraIds(t); };
var _kameraAus = kameraAus;
kameraAus = function () { _kameraAus(); var v = document.getElementById("video3"); if (v) v.classList.add("hide"); var k = document.getElementById("btnKamera3"); if (k) k.textContent = _t("Kamera"); };
phase.aus = "scan";
var _treffer = treffer;
treffer = function (text) {
  if (kameraTab !== "aus") { _treffer(text); return; }
  if (!text) return;
  var j = Date.now();
  if (text === letzterCode && j - letzterTreffer < 4000) { letzterTreffer = j; return; }
  letzterCode = text; letzterTreffer = j;
  auszahlungKarte(text);
};

function azSummen() {
  var s = salden(), offen = 0, n = 0, aus = 0, nAus = 0, rueck = {};
  db.buchungen.forEach(function (b) { if (b.art === "storno") rueck[b.ref] = true; });
  Object.keys(s).forEach(function (nr) { if (!istGeloescht(nr) && s[nr] > 0) { offen += s[nr]; n++; } });
  db.buchungen.forEach(function (b) { if (b.art === "auszahlung" && !rueck[b.id]) { aus += -b.cent; nAus++; } });
  return { offen: offen, n: n, aus: aus, nAus: nAus };
}
function azStandText() {
  if (!wolkeBereit()) return "";
  if (sync.online === false) return "Ohne Verbindung – Stand von " + (db.letzterAbgleich ? uhrzeit(db.letzterAbgleich) + " Uhr" : "?") + ". Vor dem Auszahlen möglichst Verbindung herstellen.";
  return "";
}
function zeichneAuszahlung() {
  var e = document.getElementById("azSumme"); if (!e) return;
  var z = azSummen();
  e.innerHTML = '<div class="zahlen"><div><b>' + eur(z.offen) + '</b><span>noch auszuzahlen</span></div><div><b>' + z.n + '</b><span>Karten mit Guthaben</span></div><div><b>' + eur(z.aus) + '</b><span>schon ausgezahlt (' + z.nAus + ')</span></div></div>' +
    (azStandText() ? '<p class="hinweis" style="margin:8px 0 0">' + esc(azStandText()) + '</p>' : '');
  azListeZeichnen();
}
function azListeZeichnen() {
  var l = document.getElementById("azListe"); if (!l) return;
  var f = String((document.getElementById("azFilter") || {}).value || "").trim().toLowerCase(), s = salden();
  var nrs = Object.keys(s).filter(function (nr) { return s[nr] > 0 && !istGeloescht(nr) && (!f || nr.toLowerCase().indexOf(f) >= 0 || kartenName(nr).toLowerCase().indexOf(f) >= 0); });
  nrs.sort(function (a, b) { var na = kartenName(a), nb = kartenName(b); return na && nb ? na.localeCompare(nb) : (na ? -1 : nb ? 1 : (a < b ? -1 : 1)); });
  l.innerHTML = nrs.length ? nrs.slice(0, 300).map(function (nr) {
    var k = db.karten[nr] || {};
    return '<div class="zeile"><span class="grow"><b class="mono">' + esc(nr) + '</b>' + (kartenName(nr) ? ' · ' + esc(kartenName(nr)) : '') + (k.status === "gesperrt" ? ' <span class="muted">(gesperrt)</span>' : '') + '</span><span class="betrag">' + euro(s[nr]) + '</span><button class="knopf klein" data-az="' + esc(nr) + '">auszahlen</button></div>';
  }).join("") : '<p class="muted" style="margin:6px 0 0">' + (f ? 'Keine passende Karte mit Guthaben.' : 'Keine Karte hat noch Guthaben.') + '</p>';
}
function azKarteZeigen(html, klasse) {
  var k = document.getElementById("azKarte"); if (!k) return;
  k.className = "azKarte " + (klasse || ""); k.innerHTML = html;
  try { k.scrollIntoView({ block: "nearest" }); } catch (e) {}
}
/* Karte finden, Stand frisch holen, dann den Auszahlungsknopf zeigen */
function auszahlungKarte(roh) {
  var nr = kartenNummer(roh) || stapelNummer(String(roh || ""));
  if (!nr) { azKarteZeigen('<div class="azGross">Keine Guthabenkarte</div><div class="muted">Gelesen: ' + esc(String(roh || "").slice(0, 40)) + '</div>', "az-nein"); klingen("nein"); return; }
  azKarteZeigen('<div class="azGross">…</div><div class="muted">Stand wird geholt</div>', "az-warte");
  var vorbereitung = wolkeBereit() ? syncJetzt(6000) : Promise.resolve();
  vorbereitung.then(function () { azKarteAnzeigen(nr); });
}
function azKarteAnzeigen(nr) {
  var s = saldo(nr), k = db.karten[nr], stand = azStandText();
  azAktuell = { nr: nr, cent: s };
  if (!k) { azKarteZeigen('<div class="azGross">Karte unbekannt</div><div class="muted">' + esc(kartenCode(nr)) + ' – hier nicht bekannt, vielleicht fehlt ein Abgleich.</div>', "az-nein"); klingen("nein"); return; }
  var kopf = '<div class="muted">Karte</div><div class="azNr">' + esc(nr) + (kartenName(nr) ? ' · ' + esc(kartenName(nr)) : '') + (k.status === "gesperrt" ? ' <span class="muted">(gesperrt)</span>' : '') + '</div>';
  if (s > 0) {
    azKarteZeigen(kopf + '<div class="muted" style="margin-top:6px">Guthaben</div><div class="azGross">' + euro(s) + '</div>' + (stand ? '<p class="hinweis">' + esc(stand) + '</p>' : '') +
      '<button class="knopf voll azKnopf" id="azZahlen" data-azzahlen="' + esc(nr) + '" data-azcent="' + s + '">' + euro(s) + ' auszahlen</button><button class="knopf" data-azzu="1" style="width:100%;margin-top:8px">Abbrechen</button>', "az-bereit");
    klingen("auf");
  } else if (s < 0) azKarteZeigen(kopf + '<div class="azGross">Offen ' + euro(-s) + '</div><div class="muted">Die Karte steht im Minus – nichts auszuzahlen.</div>', "az-nein");
  else azKarteZeigen(kopf + '<div class="azGross">0,00 €</div><div class="muted">Nichts auszuzahlen (schon ausgezahlt oder leer).</div>', "az-nein");
}
function auszahlungBuchen(nr, gezeigt) {
  if (azLaeuft) return; azLaeuft = true;
  var vorbereitung = wolkeBereit() ? syncJetzt(5000) : Promise.resolve();
  vorbereitung.then(function () {
    var g = saldo(nr);
    if (g !== gezeigt) {
      /* der Stand hat sich geändert (zum Beispiel eine Abbuchung am Tresen): neu zeigen, noch einmal bestätigen */
      azLaeuft = false; melden("Das Guthaben hat sich geändert: jetzt " + euro(g)); azKarteAnzeigen(nr); zeichneAuszahlung(); return;
    }
    if (!(g > 0)) { azLaeuft = false; azKarteAnzeigen(nr); return; }
    var b = buchen(nr, -g, "auszahlung", null, null, true);
    if (wolkeBereit()) b.off = 1;
    sichernBestaetigt().then(function (ok) {
      azLaeuft = false;
      if (!ok) { db.buchungen = db.buchungen.filter(function (x) { return x !== b; }); azKarteZeigen('<div class="azGross">Nicht ausgezahlt</div><div class="muted">Das Gerät kann gerade nicht speichern.</div>', "az-nein"); klingen("nein"); return; }
      azAktuell = null;
      azKarteZeigen('<div class="muted">Ausgezahlt – bar übergeben</div><div class="azGross">' + euro(g) + '</div><div class="muted">Karte ' + esc(nr) + (kartenName(nr) ? ' · ' + esc(kartenName(nr)) : '') + ' steht jetzt auf 0,00 €</div>' +
        '<button class="knopf" data-azzu="1" style="width:100%;margin-top:10px">Nächste Karte</button>', "az-fertig");
      klingen("ab"); if (navigator.vibrate) navigator.vibrate(60);
      zeichneAlles(); zeichneAuszahlung(); wolkeVormerken();
    });
  });
}
function azKlick(e) {
  var t = e.target.closest ? e.target.closest("button") : null; if (!t) return;
  if (t.getAttribute("data-azzahlen")) { auszahlungBuchen(t.getAttribute("data-azzahlen"), Number(t.getAttribute("data-azcent"))); return; }
  if (t.getAttribute("data-azzu")) { azKarteZeigen("", ""); azAktuell = null; var c = document.getElementById("azCode"); if (c) { c.value = ""; } return; }
  if (t.getAttribute("data-az")) { auszahlungKarte(t.getAttribute("data-az")); return; }
  if (t.id === "azSuchen") { var cc = document.getElementById("azCode"); if (cc && cc.value.trim()) { auszahlungKarte(cc.value); cc.select(); } return; }
  if (t.id === "btnKamera3") { klangWecken(); kameraUmschalten("aus"); }
}

/* ======================= Neues Fest ======================= */
var _betriebAufNull = betriebAufNull;
betriebAufNull = function () {
  if (!wolkeBereit()) { _betriebAufNull(); return; }
  if (!confirm("Neues Fest beginnen? Alle Karten und Buchungen werden auf allen Geräten gelöscht. Die Ablage legt vorher ein Archiv an.")) return;
  var w = adminWort("Neues Fest beginnen"); if (!w) return;
  syncJetzt(15000).then(function () {
    return rufeAblage({ aktion: "neubeginn", nummernNeu: $("nummernNeu").checked }, w);
  }).then(function (a) {
    if (!a.ok) { melden(a.fehler || "Nicht möglich"); return; }
    db.buchungen = []; db.karten = {}; db.geloescht = {}; db.cursor = 0; db.kv = 0; db.epoche = a.epoche; db.abgelehnt = []; db.ops = [];
    db.nummernNeu = $("nummernNeu").checked; db.aufBetrag = ""; beschriftungLeeren(); sichern(); zeichneAlles(); zeichneEinstellungen(); urteilBereit("auf"); urteilBereit("ab"); melden("Neues Fest begonnen – Beschriftung leer");
    syncJetzt(10000);
  }).then(null, function (f) { melden("Keine Verbindung: " + f.message); });
};

/* ======================= Abend abschließen ======================= */
function abendAbschliessen() {
  if (!wolkeBereit()) { melden("Das geht nur mit Verbindung zur Ablage"); return; }
  var bericht0 = null, mailen = false;
  melden("Prüft den Stand …");
  syncJetzt(15000).then(function () { return rufeAblage({ aktion: "bericht" }); }).then(function (a) {
    if (!a.ok) { melden(a.fehler || "Nicht möglich"); return; }
    var b = bericht0 = a.bericht, offen = (b.geraete || []).filter(function (g) { return g.ausstehend > 0 || g.offline; });
    var plus = Math.max(0, b.nochAufKarten + (b.minusKarten ? b.minusKarten.summe : 0));
    var text = "Abend abschließen?\n\n" +
      "Restguthaben auf den Karten (bleibt): " + euro(plus) + "\n" +
      "Minusstände (bleiben auf den Karten): " + (b.minusKarten && b.minusKarten.anzahl ? euro(b.minusKarten.summe) + " auf " + b.minusKarten.anzahl + " Karte(n)" : "keine") + "\n" +
      (b.fundkarte && b.fundkarte.summe ? "Trinkgeld aus Fundkarten: " + euro(b.fundkarte.summe) + "\n" : "") +
      (offen.length ? "\nACHTUNG – nicht alles übertragen: " + offen.map(function (g) { return "Gerät " + g.id + (g.ausstehend ? " (" + g.ausstehend + " offen)" : "") + (g.offline ? " ohne Verbindung" : ""); }).join(", ") + ". Nachträgliche Buchungen werden dem neuen Abend als „nachgereicht“ zugerechnet.\n" : "") +
      "\nKarten und Guthaben bleiben, die Abrechnung beginnt neu.";
    if (!confirm(text)) return;
    var tipp = prompt("Zur Bestätigung ABEND ABSCHLIESSEN eintippen:");
    if (!tipp || tipp.trim().toUpperCase() !== "ABEND ABSCHLIESSEN") { melden("Nicht abgeschlossen – Text stimmte nicht"); return; }
    var w = adminWort("Abend abschließen"); if (!w) return;
    if (confirm("Abrechnung des Abends jetzt ausdrucken?")) berichtDruckenV2(b);
    mailen = confirm("Abrechnung des Abends per Mail senden?");
    var vorher = mailen ? rufeAblage({ aktion: "bericht", mailen: true }).then(function (m) {
      vMeld(m.mail && m.mail.gesendet ? "Mail an " + m.mail.an + " gesendet" : "Mail nicht gesendet" + (m.mail && m.mail.fehler ? ": " + m.mail.fehler : ""));
    }) : Promise.resolve();
    return vorher.then(function () { return rufeAblage({ aktion: "neubeginn", behalten: true }, w); }).then(function (r) {
      if (!r.ok) { melden(r.fehler || "Nicht möglich"); return; }
      db.buchungen = []; db.cursor = 0; db.kv = 0; db.epoche = r.epoche; db.aufBetrag = "";
      verwaltungStand.bericht = null; sichern(); zeichneAlles(); zeichneVerwaltung();
      melden("Abend abgeschlossen – Karten und Guthaben bleiben");
      return syncJetzt(10000).then(function () { zeichneAlles(); zeichneVerwaltung(); });
    });
  }).then(null, function (f) { melden("Keine Verbindung: " + (f && f.message || f)); });
}

/* ======================= Tabellenimport: nur die gebräuchlichen Formate ======================= */
var _gaesteLaden = gaesteLaden;
gaesteLaden = function (datei) {
  if (datei && /\.(xls|xml|html?|mht)$/i.test(datei.name || "")) {
    gaesteFehler("Dieses Format wird nicht mehr gelesen. Bitte als .xlsx, .ods oder .csv speichern.");
    return Promise.resolve();
  }
  return _gaesteLaden(datei);
};

/* ======================= Start ======================= */
/* Optionen: Technisches (Gerätezeichen, Ablage, Fassung) wandert in einen eingeklappten Bereich */
function optionenAufraeumen() {
  var sec = document.getElementById("reiter-einstellungen"); if (!sec || document.getElementById("technikOpt")) return;
  var karten = Array.prototype.slice.call(sec.querySelectorAll(".karte"));
  var finde = function (t) { return karten.filter(function (k) { var h = k.querySelector("h2"); return h && h.textContent.trim() === t; })[0]; };
  var det = document.createElement("details"); det.className = "mehr"; det.id = "technikOpt"; det.style.margin = "14px 0";
  det.innerHTML = "<summary>Technik: Gerätezeichen, Ablage, Fassung</summary>";
  var gz = document.getElementById("geraet"), reihe = gz && gz.closest(".reihe");
  if (reihe) {
    var k = document.createElement("div"); k.className = "karte"; k.innerHTML = '<div class="titel"><h2>Gerätezeichen</h2></div><div class="inhalt"></div>';
    k.querySelector(".inhalt").appendChild(reihe); det.appendChild(k);
  }
  ["Ablage", "Fassung"].forEach(function (t) { var c = finde(t); if (c) det.appendChild(c); });
  var ziel = finde("Sicherung und Neubeginn"); if (ziel && ziel.parentNode) ziel.parentNode.insertBefore(det, ziel.nextSibling); else sec.appendChild(det);
}
function v2Start() {
  if (MODUS === "verkauf") { var haupt = document.querySelector("main"); if (haupt && !document.getElementById("reiter-tische")) { var sec = document.createElement("section"); sec.id = "reiter-tische"; sec.className = "hide"; sec.innerHTML = '<div id="tischeInhalt"></div>'; haupt.appendChild(sec); } }
  try { optionenAufraeumen(); } catch (e) {}
  try { if (MODUS === "terminal" && !db.buchungen.length && !Object.keys(db.karten || {}).length) setTimeout(function () { reiterZeigen("uebersicht"); }, 0); } catch (e) {}
  /* Frisches Gerät: Terminal "T", Verkauf "V" (statt eines Zufallsbuchstabens); bei Doppelung wechselt es selbst */
  try {
    if (!db.geraetFestgelegt && !db.buchungen.length && !Object.keys(db.karten || {}).length) { db.geraet = MODUS === "terminal" ? "T" : "V"; db.geraetFestgelegt = true; sichern(); try { zeichneAlles(); } catch (e2) {} var gf = document.getElementById("geraet"); if (gf) gf.value = db.geraet; }
  } catch (e) {}
  /* Wird die Seite von der lokalen Ablage ausgeliefert, steht deren Adresse schon bereit */
  try {
    if (window.GK_ABLAGE && !(db.ablage && db.ablage.adresse)) {
      db.ablage = { adresse: window.GK_ABLAGE, wort: (db.ablage && db.ablage.wort) || "", intervall: (db.ablage && db.ablage.intervall) || 0 };
      sichern(); var af = document.getElementById("wolkeAdresse"); if (af) af.value = window.GK_ABLAGE;
    }
  } catch (e) {}
  NAMEN.uebertrag = "Übertrag vom Vorabend"; NAMEN.fundkarte = "Fundkarte (Trinkgeld)"; NAMEN.ersatz = NAMEN.ersatz || "Kartenersatz";
  if (v2Meldung) setTimeout(function () { melden(v2Meldung); }, 800);
  document.addEventListener("click", v2Klick);
  document.addEventListener("click", azKlick);
  kameraKnoepfe(); kartenAkkordeon();
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "kameraWahl") { kameraSetzen(e.target.value); } });
  document.addEventListener("click", function (e) { var t = e.target.closest ? e.target.closest("button") : null; if (t && t.id === "kameraSuchen") kameraWahlZeichnen(true); });
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", function () { kameraWahlZeichnen(false); });
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "azFilter") azListeZeichnen(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.id === "azCode") { var c = e.target; if (c.value.trim()) { auszahlungKarte(c.value); c.select(); } } });
  document.addEventListener("click", v2Verwaltung);
  document.addEventListener("click", artikelKlick);
  document.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest("#reiter-ab")) setTimeout(wkPruefen, 0); });
  artikelZeichnen();
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("button") : null;
    if (t && t.id === "btnMeineDrucken") meineDrucken();
    if (t && t.id === "btnMeineHolen") meineHolen();
    if (t && t.getAttribute("data-zurueck") && document.getElementById("meineInhalt") && document.getElementById("meineInhalt").contains(t)) { nehmeZurueck(t.getAttribute("data-zurueck")); setTimeout(zeichneMeine, 200); }
  });
  document.addEventListener("click", v2Detail, true);
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "geraetName") { db.geraetName = e.target.value.slice(0, 20); sichern(); }
  });
  document.addEventListener("change", function (e) {
    if (e.target && e.target.id === "rBild") { rueckBildLaden(e.target.files && e.target.files[0]); e.target.value = ""; }
    else if (e.target && /^r(X|Y|Anschnitt|Dreh|Blaetter)$/.test(e.target.id)) rueckEinlesen();
  });
  rueckZeichnen();
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "eBestaetigen") { db.bestaetigen = !!e.target.checked; sichern(); } });
  window.addEventListener("online", function () { sync.online = null; syncJetzt(15000); });
  window.addEventListener("offline", function () { sync.online = false; zeichneStatus(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) syncJetzt(15000); });
  idbOeffnen(function () {
    idbLesen(function (j) {
      if (!j) { sichern(); return; }
      var d = null; try { d = JSON.parse(j); } catch (e) {}
      if (d && (d.rev || 0) > (db.rev || 0)) {
        db = v2Felder(migriere(d)); try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
        standZaehler++; zeichneAlles(); zeichneEinstellungen(); melden("Bestand aus der zweiten Speicherung im Gerät wiederhergestellt");
      }
    });
  });
  if (wolkeBereit()) syncJetzt(15000).then(function () { opsSenden(); });
  zeichneStatus();
  try {
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").then(null, function () {});
  } catch (e) {}
  if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist(); } catch (e) {} }
}

/* Fassung und Status in der Kopfzeile */
var _zeichneAlles = zeichneAlles;
zeichneAlles = function () { _zeichneAlles(); zeichneStatus(); artikelZeichnen(); if (MODUS === "terminal" && aktiverReiter === "auszahlung") zeichneAuszahlung(); if (MODUS === "terminal" && aktiverReiter === "uebersicht") zeichneUebersicht(); if (MODUS === "verkauf" && aktiverReiter === "meine") zeichneMeine(); };
