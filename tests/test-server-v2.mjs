import {server2,dev} from './gsh2.mjs';
let ok=0,bad=0; const t=(n,c)=>{ if(c){ok++;} else {bad++; console.log('FAIL',n);} };
const s=server2(); const T=dev(s,'T','kt','Anna'), V=dev(s,'V','kv','Ben'), V2=dev(s,'W','kw','Cem');
// Karten anlegen
let r=s.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'K7Q2'},{nr:'A0002',code:'ABCD'}]}); t('anlegen',r.ok&&r.neu===2);
t('verkauf darf keine karten',s.post('vk',{aktion:'karten',was:'anlegen',karten:[{nr:'A0009',code:'AAAA'}]}).verweigert);
t('falsches wort',!!s.post('nix',{aktion:'holen'}).fehler);
// Aufbuchen
r=T.sync('ka',[T.buche('A0001',2000,'auf',{kc:'K7Q2'})]); const id1='bT1'; t('auf ok',r.ergebnisse[id1].st==='ok');
// Verkauf versucht aufzubuchen
r=V.sync('vk',[V.buche('A0001',5000,'auf')]); t('verkauf auf abgelehnt',r.ergebnisse['bV1'].st==='abgelehnt'&&r.ergebnisse['bV1'].code==='recht');
// Abbuchung
r=V.sync('vk',[V.buche('A0001',-500,'ab',{kc:'K7Q2'})]); t('ab ok',r.ergebnisse['bV2'].st==='ok'&&r.ergebnisse['bV2'].saldo===1500);
// Doppelt gesendet
const b3=V.buche('A0001',-300,'ab',{kc:'K7Q2'}); r=V.sync('vk',[b3]); const r2=V.sync('vk',[b3]);
t('idempotent',r2.ergebnisse[b3.id].st==='doppelt'&&r2.seq===r.seq);
// Falscher Prüfcode
r=V.sync('vk',[V.buche('A0001',-100,'ab',{kc:'XXXX'})]); t('prüfcode',Object.values(r.ergebnisse)[0].code==='pruefnummer');
// Gleichzeitig: Rest 1200; zwei Geräte buchen je 800 online
const x1=V.buche('A0001',-800,'ab',{kc:'K7Q2'}), x2=V2.buche('A0001',-800,'ab',{kc:'K7Q2'});
const ra=V.sync('vk',[x1]), rb=V2.sync('vk',[x2]);
t('atomar',ra.ergebnisse[x1.id].st==='ok'&&rb.ergebnisse[x2.id].code==='guthaben');
// Offline-Buchung überzieht → ok mit ueber
const y=V2.buche('A0001',-900,'ab',{kc:'K7Q2',off:1}); r=V2.sync('vk',[y]);
t('offline überzogen gekennzeichnet',r.ergebnisse[y.id].st==='ok'&&r.ergebnisse[y.id].ueber===true);
// Storno: Verkauf, eigene letzte
T.sync('ka',[T.buche('A0001',3000,'auf',{kc:'K7Q2'})]);
const last=V.buche('A0001',-100,'ab',{kc:'K7Q2'}); // aktuell Saldo? Prüfen
r=V.sync('vk',[last]); const sid='st-'+last.id;
const st=(d,ref,rolle='vk')=>{ const b=d.buche('A0001',0,'storno',{ref,id:'st-'+ref}); return d.sync(rolle,[b]).ergebnisse['st-'+ref]; };
const s1=st(V,last.id); t('storno ok',s1.st==='ok'||s1.code==='guthaben');
const s2=st(V,last.id); t('doppel-storno',s2.st==='doppelt'||s2.st==='abgelehnt');
const cnt=s.post('ka',{aktion:'holen'}).daten.buchungen.filter(b=>b.ref===last.id&&b.art==='storno').length; t('storno einmal',cnt===1);
// Storno einer fremden Buchung durch Verkauf
const fremd=st(V2,'bV2'); t('fremd storno',fremd.st==='abgelehnt'&&fremd.code==='recht');
// Storno von Storno
t('storno von storno',st(T,'st-'+last.id,'ka').code==='storno');
// Karte ersetzen
r=s.post('ka',{aktion:'karten',was:'ersetzen',alt:'A0001',neu:'A0003',code:'ZZZZ',id:'ers1',geraet:{id:'T'}});
t('ersetzen',r.ok); 
r=s.post('ka',{aktion:'karten',was:'ersetzen',alt:'A0001',neu:'A0003',code:'ZZZZ',id:'ers1',geraet:{id:'T'}}); t('ersetzen idempotent',r.ok&&r.schon);
const sa=s.post('ka',{aktion:'holen'}).daten.buchungen; const sal={}; sa.forEach(b=>sal[b.karte]=(sal[b.karte]||0)+b.cent);
t('guthaben übertragen',sal['A0001']===0&&sal['A0003']>0);
r=V.sync('vk',[V.buche('A0001',-100,'ab',{kc:'K7Q2'})]); t('gesperrte karte',Object.values(r.ergebnisse)[0].code==='gesperrt');
// Altkarte ohne Code wird akzeptiert
r=T.sync('ka',[T.buche('A0100',1000,'auf')]); t('altkarte auf',Object.values(r.ergebnisse)[0].st==='ok');
r=V.sync('vk',[V.buche('A0100',-200,'ab')]); t('altkarte ab',Object.values(r.ergebnisse)[0].st==='ok');
// Geräte max 3
let lim=null; for(const [i,id] of ['X','Y','Z','Q'].entries()){ const D=dev(s,id,'k'+id); const rr=D.sync('vk',[]); if(rr.fehler&&rr.geraeteLimit) lim=i; } t('siebtes gerät wird abgelehnt (Grenze 6)',lim===3,String(lim));
const T2=dev(s,'T','andere'); r=T2.sync('ka',[]); t('gleicher buchstabe',!!r.fehler&&r.geraetKonflikt);
// Verkauf: Bericht nur eigene, Kasse: vollständig
r=s.post('vk',{aktion:'bericht',geraet:{id:'V'}}); t('meine abrechnung',r.ok&&r.geraet==='V'&&r.bericht===undefined);
r=s.post('ka',{aktion:'bericht'}); t('gesamt',r.ok&&r.bericht.proGeraet.length>=2);
t('abschluss vorläufig',r.bericht.endgueltig===false);
// Neubeginn nur Admin
t('neubeginn kasse',s.post('ka',{aktion:'neubeginn'}).verweigert);
// Sicherung + Restore
r=s.post('ka',{aktion:'sicherung',was:'erstellen'}); t('sicherung',r.ok);
t('restore kasse verboten',s.post('ka',{aktion:'sicherung',was:'wiederherstellen',name:r.name}).verweigert);
const before=s.post('ka',{aktion:'holen'}).daten.buchungen.length;
const nm=r.name; T.sync('ka',[T.buche('A0100',500,'auf')]);
r=s.post('ad',{aktion:'sicherung',was:'wiederherstellen',name:nm}); t('restore neuer→warnung',r.neuer===true);
r=s.post('ad',{aktion:'sicherung',was:'wiederherstellen',name:nm,ueberschreiben:true}); t('restore',r.ok);
t('restore stand',s.post('ka',{aktion:'holen'}).daten.buchungen.length===before);
// Kassenbuch
s.post('ka',{aktion:'kassenbuch',eintrag:{id:'k1',art:'anfang',cent:10000}}); s.post('ka',{aktion:'kassenbuch',eintrag:{id:'k1',art:'anfang',cent:10000}});
r=s.post('ka',{aktion:'bericht'}); t('kassenbuch einmal',r.bericht.kasse.anfang===10000);
// Abschluss mit ausstehendem
r=s.post('ka',{aktion:'abschluss'}); t('abschluss verweigert',!!r.fehler&&r.vorlaeufig);
// Neubeginn Admin
r=s.post('ad',{aktion:'neubeginn'}); t('neubeginn admin',r.ok);
// Kompatibilität: Gerät mit Fassung 0.12 (holen/legen)
{ const s2=server2(); const B=(n,c,a)=>({id:'alt'+n,karte:'B0001',cent:c,art:a,zeit:1700000000000+n,geraet:'B',n:n,k:'x'+n});
  const paket={karten:{B0001:{nr:'B0001',ts:1}},buchungen:[B(1,1000,'auf'),B(2,-300,'ab')],anlass:{name:'Alt',verein:'',zusatz:'',ts:1},geloescht:{},epoche:0,nummernNeu:false};
  const r1=s2.post('ka',{aktion:'legen',daten:paket,geraet:'B'}); const r2=s2.post('ka',{aktion:'legen',daten:paket,geraet:'B'});
  const h=s2.post('ka',{aktion:'holen'});
  t('alt: legen ok',r1.ok&&r2.ok); t('alt: keine Doppelten',h.daten.buchungen.length===2&&h.daten.buchungen.every(b=>typeof b.s==='number'));
  t('alt: Verkauf darf nicht legen',!!s2.post('vk',{aktion:'legen',daten:paket,geraet:'B'}).verweigert);
  const sy=dev(s2,'T','k1').sync('ka',[]); t('alt→neu: Buchungen per Abgleich sichtbar',sy.buchungen.length===2);
}
// Gerät, das sich nie mehr meldet: Abschluss blockiert, dann am Terminal übernommen
{ const s3=server2(); const D=dev(s3,'D','kd'); const E=dev(s3,'E','ke');
  s3.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'AAAA'}]});
  D.sync('ka',[D.buche('A0001',1000,'auf')]); E.sync('ka',[]);
  s3.post('ka',{aktion:'legen',daten:{karten:{},buchungen:[{id:'g1',karte:'A0001',cent:-100,art:'ab',zeit:1700000000001,geraet:'Q',n:1,k:'x'}],anlass:{},geloescht:{},epoche:0},geraet:'Q'});
  let b=s3.post('ka',{aktion:'bericht'}).bericht; const q=b.pruefung.geraete.find(g=>g.geraet==='Q');
  t('nie gemeldetes Gerät blockiert den Abschluss',!b.endgueltig&&q&&!q.gemeldet);
  t('Verkauf darf kein Gerät abschließen',!!s3.post('vk',{aktion:'quittieren',was:'geraet',id:'Q'}).verweigert||!s3.post('vk',{aktion:'quittieren',was:'geraet',id:'Q'}).ok);
  t('Terminal übernimmt Gerät',s3.post('ka',{aktion:'quittieren',was:'geraet',id:'Q'}).ok);
  b=s3.post('ka',{aktion:'bericht'}).bericht; t('Gerät Q stimmt jetzt',b.pruefung.geraete.find(g=>g.geraet==='Q').passt);
}
// Auffälligkeiten quittieren (nur Administrator), später neue Auffälligkeit wieder offen
{ const s4=server2(); const D=dev(s4,'D','kd'); s4.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'AAAA'}]});
  const b1=D.buche('A0001',500,'auf'); D.buche('A0001',500,'auf'); const b3=D.buche('A0001',500,'auf');   // Nummer 2 nie gesendet → Lücke
  D.sync('ka',[b1,b3]);
  let r=s4.post('ka',{aktion:'bericht'}).bericht; t('Lücke → Auffälligkeit offen',r.pruefung.befundOffen&&r.pruefung.luecken.length===1);
  t('Kasse darf nicht quittieren',!!s4.post('ka',{aktion:'quittieren',was:'befund',text:'x'}).verweigert);
  t('Admin quittiert',s4.post('ad',{aktion:'quittieren',was:'befund',text:'Test'}).ok);
  r=s4.post('ka',{aktion:'bericht'}).bericht; t('danach nicht mehr offen',!r.pruefung.befundOffen&&r.pruefung.quittiertText==='Test');
  const b5=D.buche('A0001',500,'auf'); D.buche('A0001',500,'auf'); const b7=D.buche('A0001',500,'auf'); D.sync('ka',[b5,b7]);
  r=s4.post('ka',{aktion:'bericht'}).bericht; t('neue Lücke → wieder offen',r.pruefung.befundOffen);
}
// Abfragen im Takt schreiben nichts: Stand bleibt, Gerät erscheint online
{ const s5=server2(); const D=dev(s5,'D','kd'); D.sync('ka',[]); const st0=s5.post('ka',{aktion:'holen'}).stand;
  for(let i=0;i<5;i++){ s5.zeit(s5.jetzt()+15000); D.sync('ka',[]); }
  t('Abfragen ohne Änderung schreiben nicht',s5.post('ka',{aktion:'holen'}).stand===st0);
  const l=D.sync('ka',[]).geraete.find(g=>g.id==='D'); t('Gerät online über Herzschlag',l&&l.online);
  const X=dev(s5,'D','fremd'); for(let i=0;i<4;i++) X.sync('ka',[]);
  t('Konflikt-Vermerk nicht im Minutentakt',s5.post('ad',{aktion:'bericht'}).bericht.vermerke.filter(v=>/abgewiesen/.test(v.text)).length===1);
}
// Anzeigegerät: nur Bestand, nichts sonst
{ const s6=server2(); const D=dev(s6,'D','kd');
  s6.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'K7Q2'}]});
  D.sync('ka',[D.buche('A0001',1250,'auf')]); D.sync('ka',[D.buche('A0100',500,'auf')]);
  let r=s6.post('an',{aktion:'bestand',karte:'GK-A0001-K7Q2'}); t('Anzeige: Bestand mit Prüfnummer',r.ok&&r.st==='ok'&&r.cent===1250);
  t('Anzeige: Prüfnummer fehlt → unbekannt',s6.post('an',{aktion:'bestand',karte:'GK-A0001'}).st==='unbekannt');
  t('Anzeige: falsche Prüfnummer → unbekannt',s6.post('an',{aktion:'bestand',karte:'GK-A0001-ZZZZ'}).st==='unbekannt');
  t('Anzeige: Altkarte ohne Prüfnummer',s6.post('an',{aktion:'bestand',karte:'GK-A0100'}).cent===500);
  t('Anzeige: Unsinn → unbekannt',s6.post('an',{aktion:'bestand',karte:'hallo'}).st==='unbekannt');
  for(const aktion of ['holen','sync','legen','bericht','karten','sicherung','geraete','neubeginn','quittieren']) if(!s6.post('an',{aktion,geraet:{id:'X',schluessel:'x'}}).verweigert) t('Anzeige darf nichts: '+aktion,false);
  t('Anzeige: verweigert Rest (Sammelprüfung)',true);
  const st0=s6.post('ka',{aktion:'holen'}).stand; for(let i=0;i<5;i++) s6.post('an',{aktion:'bestand',karte:'GK-A0100'});
  t('Anzeige schreibt nichts',s6.post('ka',{aktion:'holen'}).stand===st0);
  s6.post('ka',{aktion:'karten',was:'sperren',nr:'A0001',grund:'x',geraet:{id:'D'}});
  t('Anzeige: gesperrte Karte',s6.post('an',{aktion:'bestand',karte:'GK-A0001-K7Q2'}).st==='gesperrt');
  let limit=false; for(let i=0;i<40;i++){ if(s6.post('an',{aktion:'bestand',karte:'GK-A0100'}).zuviele) limit=true; } t('Anzeige: Begrenzung je Minute',limit);
  t('Verkauf/Kasse dürfen auch abfragen',s6.post('vk',{aktion:'bestand',karte:'GK-A0100'}).cent===500);
}
{ const g=server2().sb.doGet().text; t('Browser-Seite nennt Fassung und Wörter',/Skriptfassung/.test(g)&&/Anzeige:\s+ja/.test(g)&&!/\bvk\b|\bka\b|\bad\b/.test(g.replace(/Verkauf|Kasse|Admin|Anzeige/g,''))); }
// Abend abschließen / Fundkarte
{ const s7=server2(); const T=dev(s7,'T','kt','Anna'), V=dev(s7,'V','kv','Ben');
  s7.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'K7Q2'},{nr:'A0002',code:'ABCD'},{nr:'A0003',code:'EFGH'},{nr:'A0004',code:'JJJJ'}]});
  T.sync('ka',[T.buche('A0001',2000,'auf',{kc:'K7Q2'}),T.buche('A0002',1000,'auf',{kc:'ABCD'}),T.buche('A0003',1250,'auf',{kc:'EFGH'})]);
  V.sync('vk',[V.buche('A0001',-500,'ab',{kc:'K7Q2',wer:'Ben'})]);
  V.sync('vk',[V.buche('A0002',-300,'ab',{kc:'ABCD',wer:'Anna'})]);
  const ber=()=>s7.post('ka',{aktion:'bericht'}).bericht;
  t('verkauf darf keinen Übertrag senden',V.sync('vk',[V.buche('A0001',999,'uebertrag')]).ergebnisse['bV3'].code==='recht');
  t('Kasse darf keinen Übertrag senden',T.sync('ka',[T.buche('A0001',999,'fundkarte')]).ergebnisse['bT4'].st==='abgelehnt');
  // Fundkarte
  t('Einziehen: verkauf verboten',s7.post('vk',{aktion:'karten',was:'einziehen',nr:'A0003',id:'fk1',geraet:{id:'V'}}).verweigert);
  t('Einziehen: ohne Guthaben',!!s7.post('ka',{aktion:'karten',was:'einziehen',nr:'A0004',id:'fk0',geraet:{id:'T'}}).fehler);
  let r=s7.post('ka',{aktion:'karten',was:'einziehen',nr:'A0003',id:'fk1',wer:'Anna',geraet:{id:'T'}}); t('Einziehen ok',r.ok&&r.betrag===1250);
  r=s7.post('ka',{aktion:'karten',was:'einziehen',nr:'A0003',id:'fk1',geraet:{id:'T'}}); t('Einziehen idempotent',r.ok&&r.schon&&r.betrag===1250);
  let b=ber();
  t('Fundkarte: Summe',b.fundkarte.summe===1250);
  t('Fundkarte: Beteiligte alphabetisch',b.fundkarte.beteiligte.join()==='Anna,Ben');
  t('Fundkarte: Verteilung',b.fundkarte.verteilung.map(v=>v.name+v.cent).join()==='Anna625,Ben625');
  t('Fundkarte ist kein Umsatz',b.umsatz.netto===800);
  t('Fundkarte nicht in Aufgebucht/Auszahlung',b.aufgebucht===4250&&b.ausgezahlt===0);
  // Rest-Cents alphabetisch
  s7.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0005',code:'QQQQ'}]});
  T.sync('ka',[T.buche('A0005',1,'auf',{kc:'QQQQ'})]); r=s7.post('ka',{aktion:'karten',was:'einziehen',nr:'A0005',id:'fk2',geraet:{id:'T'}});
  b=ber(); t('Cent-Rest alphabetisch',b.fundkarte.summe===1251&&b.fundkarte.verteilung[0].cent===626&&b.fundkarte.verteilung[1].cent===625);
  // Minusstand: Offline-Überziehung
  const o=V.buche('A0002',-900,'ab',{kc:'ABCD',off:1,wer:'Ben'}); V.sync('vk',[o]);
  b=ber(); t('Minusstand erkannt',b.minusKarten.anzahl===1&&b.minusKarten.summe===200);
  // Abend abschließen
  t('Abend: kasse verboten',s7.post('ka',{aktion:'neubeginn',behalten:true}).verweigert);
  r=s7.post('ad',{aktion:'neubeginn',behalten:true,geraet:{id:'T'}});
  t('Abend ok',r.ok&&r.behalten&&r.epocheArt==='abend');
  t('Übertrag-Zähler',r.uebertrag.karten===2&&r.uebertrag.minus===200);
  const h=s7.post('ka',{aktion:'holen'}).daten;
  t('Karten bleiben',Object.keys(h.karten).length===5);
  const sal={}; h.buchungen.forEach(x=>sal[x.karte]=(sal[x.karte]||0)+x.cent);
  t('Guthaben bleibt (A0001)',sal.A0001===1500); t('Minus bleibt (A0002)',sal.A0002===-200); t('Fundkarte bleibt 0',!sal.A0003);
  t('nur Übertrag in neuer Epoche',h.buchungen.every(x=>x.art==='uebertrag'));
  t('Archiv angelegt',s7.post('ad',{aktion:'sicherung',was:'liste'}).liste.some(x=>/abend/.test(x.name)));
  b=ber();
  t('Übertrag ist kein Umsatz/Aufbuchung',b.umsatz.netto===0&&b.aufgebucht===0&&b.uebertrag===1300);
  t('Nach Abschluss keine Fundkarten-Summe',b.fundkarte.summe===0);
  r=V.sync('vk',[V.buche('A0001',-400,'ab',{kc:'K7Q2',wer:'Ben'})]); t('Neuer Abend: mit Übertrag buchen',Object.values(r.ergebnisse)[0].st==='ok');
  // Nachzügler vom Vorabend
  r=V.sync('vk',[Object.assign(V.buche('A0001',-100,'ab',{kc:'K7Q2',wer:'Ben',off:1}),{})],{epoche:1});
  b=ber(); t('Nachgereicht gezählt',b.nachgereicht.anzahl===1&&b.nachgereicht.summe===100);
  // zweiter Abschluss: Übertrag aus Übertrag
  r=s7.post('ad',{aktion:'neubeginn',behalten:true,geraet:{id:'T'}}); const h2=s7.post('ka',{aktion:'holen'}).daten; const sal2={}; h2.buchungen.forEach(x=>sal2[x.karte]=(sal2[x.karte]||0)+x.cent);
  t('Zweiter Abend: Guthaben unverändert',sal2.A0001===1000&&sal2.A0002===-200);
  // Neues Fest löscht weiterhin alles
  r=s7.post('ad',{aktion:'neubeginn',geraet:{id:'T'}}); const h3=s7.post('ka',{aktion:'holen'}).daten;
  t('Neues Fest löscht Karten',Object.keys(h3.karten).length===0&&h3.buchungen.length===0);
}
// Artikel
{ const s8=server2(); const T=dev(s8,'T','kt','Anna'), V=dev(s8,'V','kv','Ben');
  s8.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'K7Q2'}]});
  T.sync('ka',[T.buche('A0001',5000,'auf',{kc:'K7Q2'})]);
  t('Artikel: Verkauf darf keine Liste setzen',s8.post('vk',{aktion:'artikel',artikel:[{n:'Bier',p:380}],geraet:{id:'V'}}).verweigert);
  let r=s8.post('ka',{aktion:'artikel',artikel:[{n:'Bier 0,3',p:380},{n:'Cola',p:300},{n:'Schnitzel',p:1450}],geraet:{id:'T'}}); t('Artikel: Kasse setzt Liste',r.ok&&r.artikel.length===3&&r.artikelV===1);
  t('Artikel: doppelt abgelehnt',!!s8.post('ka',{aktion:'artikel',artikel:[{n:'Bier',p:1},{n:'bier',p:2}]}).fehler);
  t('Artikel: Preis ungültig abgelehnt',!!s8.post('ka',{aktion:'artikel',artikel:[{n:'X',p:-5}]}).fehler&&!!s8.post('ka',{aktion:'artikel',artikel:[{n:'X',p:1.5}]}).fehler);
  r=V.sync('vk',[]); t('Artikel: Verkaufsgerät bekommt die Liste per Abgleich',r.einst.artikel.length===3&&r.einst.artikelV===1);
  // Buchung mit Artikeln
  const b1=V.buche('A0001',-1060,'ab',{kc:'K7Q2',wer:'Ben',pos:[{n:'Bier 0,3',p:380,a:2},{n:'Cola',p:300,a:1}]}); r=V.sync('vk',[b1]);
  t('Artikelbuchung angenommen',r.ergebnisse[b1.id].st==='ok');
  const gespeichert=s8.post('ka',{aktion:'holen'}).daten.buchungen.find(x=>x.id===b1.id); t('Artikel stehen an der Buchung',gespeichert.pos&&gespeichert.pos.length===2);
  const b2=V.buche('A0001',-500,'ab',{kc:'K7Q2',wer:'Ben',pos:[{n:'Bier 0,3',p:380,a:1}]}); V.sync('vk',[b2]);
  t('Summe passt nicht: Buchung bleibt, Artikel entfallen',!s8.post('ka',{aktion:'holen'}).daten.buchungen.find(x=>x.id===b2.id).pos);
  const b3=V.buche('A0001',-1450,'ab',{kc:'K7Q2',wer:'Ben',pos:[{n:'Schnitzel',p:1450,a:1}]}); V.sync('vk',[b3]);
  let b=s8.post('ka',{aktion:'bericht'}).bericht;
  t('Bericht nach Artikel',b.artikel.length===3&&b.artikel.find(z=>z.name==='Bier 0,3').anzahl===2&&b.artikel.find(z=>z.name==='Schnitzel').summe===1450,JSON.stringify(b.artikel));
  const sto=V.buche('A0001',1450,'storno',{ref:b3.id,id:'st-'+b3.id}); V.sync('vk',[sto]);
  b=s8.post('ka',{aktion:'bericht'}).bericht; t('Rücknahme zieht Artikel ab',!b.artikel.find(z=>z.name==='Schnitzel'),JSON.stringify(b.artikel));
  t('Artikelbericht im Mailtext',/Verkauf nach Artikel/.test(s8.sb.berichtText(b))&&/Bier 0,3/.test(s8.sb.berichtHtml(b)));
  const fa=V.buche('A0001',-100,'ab',{kc:'K7Q2',pos:[{n:'x'.repeat(40),p:100,a:1}]}); V.sync('vk',[fa]);
  t('Zu langer Name: keine Artikel gespeichert',!s8.post('ka',{aktion:'holen'}).daten.buchungen.find(x=>x.id===fa.id).pos);
  r=s8.post('ad',{aktion:'neubeginn',behalten:true,geraet:{id:'T'}}); t('Liste bleibt nach Abend und Fest',V.sync('vk',[]).einst.artikel.length===3&&(s8.post('ad',{aktion:'neubeginn',geraet:{id:'T'}}),V.sync('vk',[]).einst.artikel.length===3));
  t('Version der Skriptfassung',/Skriptfassung 2\.\d/.test(s8.sb.doGet().text));
}
// Bestellungen
{ const s9=server2(); const bs=(w,o)=>s9.post(w,Object.assign({aktion:'bestellung'},o));
  s9.post('ka',{aktion:'artikel',artikel:[{n:'Bier',p:380,g:'G'},{n:'Schnitzel',p:1450,g:'S'}]});
  const pos=[{n:'Bier',a:2,g:'G'},{n:'Schnitzel',a:1,g:'S',w:'ohne Zwiebeln'}];
  t('Bestellung: Anzeige-Wort und Verkauf dürfen nicht',bs('an',{was:'neu'}).verweigert===true||bs('an',{was:'neu'}).fehler!==undefined);
  t('Bestellung: Verkauf darf nur lesen',bs('vk',{was:'liste',cursor:0}).ok&&!!bs('vk',{was:'neu',id:'o-vk-1',tisch:'1',pos:[{n:'Bier',a:1,g:'G'}]}).verweigert&&!!bs('vk',{was:'status',id:'x',gruppe:'G',status:'arbeit'}).verweigert&&!!bs('vk',{was:'storno',id:'x'}).verweigert);
  t('Bestellgerät darf nichts anderes',!!s9.post('or',{aktion:'holen'}).verweigert&&!!s9.post('ku',{aktion:'karten',was:'anlegen',karten:[]}).verweigert&&!!s9.post('or',{aktion:'bestand',karte:'GK-A0001'}).verweigert);
  let r=bs('or',{was:'neu',id:'o-test-1',tisch:'Tisch 5',notiz:'Allergie Nüsse',wer:'Anna',pos}); t('Bestellung aufgeben',r.ok&&r.bestellung.nr===1&&r.bestellung.st.G==='neu'&&r.bestellung.st.S==='neu',JSON.stringify(r));
  r=bs('or',{was:'neu',id:'o-test-1',tisch:'Tisch 5',pos}); t('Bestellung idempotent',r.ok&&r.schon&&bs('or',{was:'liste',cursor:0}).bestellungen.length===1);
  t('Küche darf nicht aufnehmen',!!bs('ku',{was:'neu',id:'o-test-2',tisch:'1',pos}).verweigert);
  t('Ohne Bezeichnung abgelehnt',!!bs('or',{was:'neu',id:'o-test-3',tisch:' ',pos}).fehler);
  t('Leere und ungültige Positionen abgelehnt',!!bs('or',{was:'neu',id:'o-test-4',tisch:'1',pos:[]}).fehler&&!!bs('or',{was:'neu',id:'o-test-5',tisch:'1',pos:[{n:'X',a:0,g:'G'}]}).fehler&&!!bs('or',{was:'neu',id:'o-test-6',tisch:'1',pos:[{n:'X',a:1,g:'Q'}]}).fehler);
  r=bs('ku',{was:'liste',cursor:0}); t('Küche sieht die Bestellung und die Artikelliste mit Gruppe',r.ok&&r.bestellungen.length===1&&r.artikel.length===2&&r.artikel[1].g==='S');
  const c1=r.cursor; t('Nichts Neues seit dem Stand',bs('ku',{was:'liste',cursor:c1,epoche:r.epoche}).bestellungen.length===0);
  r=bs('ku',{was:'status',id:'o-test-1',gruppe:'G',status:'arbeit'}); t('Küche: Getränke in Arbeit',r.ok&&r.bestellung.st.G==='arbeit'&&r.bestellung.st.S==='neu');
  t('Änderung kommt per Abgleich',bs('or',{was:'liste',cursor:c1}).bestellungen[0].st.G==='arbeit');
  t('Bedienung darf nicht auf „fertig“ setzen',!!bs('or',{was:'status',id:'o-test-1',gruppe:'G',status:'fertig'}).verweigert);
  bs('ku',{was:'status',id:'o-test-1',gruppe:'G',status:'fertig'});
  t('Bedienung darf „serviert“ nach „fertig“',bs('or',{was:'status',id:'o-test-1',gruppe:'G',status:'serviert'}).ok);
  t('Bedienung darf „serviert“ nicht vorzeitig',!!bs('or',{was:'status',id:'o-test-1',gruppe:'S',status:'serviert'}).verweigert);
  t('Stornieren, wenn Küche angefangen hat: abgelehnt für Bedienung',/Küche hat schon/.test(bs('or',{was:'storno',id:'o-test-1'}).fehler||''));
  bs('or',{was:'neu',id:'o-test-7',tisch:'Tisch 6',pos:[{n:'Bier',a:1,g:'G'}]});
  t('Unberührte Bestellung lässt sich stornieren',bs('or',{was:'storno',id:'o-test-7'}).ok&&bs('or',{was:'liste',cursor:0}).bestellungen.find(o=>o.id==='o-test-7').x>0);
  t('Stornierte Bestellung nimmt keinen Status mehr',!!bs('ku',{was:'status',id:'o-test-7',gruppe:'G',status:'arbeit'}).fehler);
  t('Kasse darf alles (Status und Aufnahme)',bs('ka',{was:'status',id:'o-test-1',gruppe:'S',status:'fertig'}).ok&&bs('ka',{was:'neu',id:'o-test-8',tisch:'Bar',pos:[{n:'Cola',a:1,g:'G'}]}).ok);
  t('Laufende Nummern',bs('or',{was:'liste',cursor:0}).bestellungen.map(o=>o.nr).join()==='1,2,3');
  const ep=bs('or',{was:'liste',cursor:0}).epoche;
  s9.post('ad',{aktion:'neubeginn',behalten:true,geraet:{id:'T'}});
  r=bs('or',{was:'liste',cursor:99,epoche:ep}); t('Nach Abend abschließen: leer, Reset gemeldet',r.reset===true&&r.bestellungen.length===0);
  r=bs('or',{was:'neu',id:'o-test-9',tisch:'Tisch 1',pos:[{n:'Bier',a:1,g:'G'}]}); t('Neuer Abend: Nummer beginnt von vorn',r.ok&&r.bestellung.nr===1);
  t('Artikelliste bleibt',bs('or',{was:'liste',cursor:0}).artikel.length===2);
  t('Infoseite nennt die neuen Wörter',/Bestellung aufnehmen: ja/.test(s9.sb.doGet().text)&&/Bestellanzeige/.test(s9.sb.doGet().text)&&/Skriptfassung 2\.\d/.test(s9.sb.doGet().text));
}
// Offene Rollen (ohne Zugangswort)
{ const so=server2({offen:['verkauf','anzeige','order','kueche']}); const o=(o)=>so.post('',o);
  so.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'K7Q2'}]});
  const T=dev(so,'T','kt','Anna'); T.sync('ka',[T.buche('A0001',2000,'auf',{kc:'K7Q2'})]);
  t('Offen: ohne Wort und ohne Aufgabe: abgewiesen',!!o({aktion:'holen'}).fehler);
  t('Offen: Kasse bleibt geschützt (Anspruch zählt nicht)',!!o({aktion:'holen',rolle:'kasse'}).fehler&&!!o({aktion:'holen',rolle:'admin'}).fehler);
  const V=dev(so,'V','kv','Ben');
  let r=so.post('',{aktion:'sync',rolle:'verkauf',geraet:V.g(),neu:[V.buche('A0001',-300,'ab',{kc:'K7Q2'})],cursor:0,kv:0}); t('Offen: Verkauf bucht ohne Wort',r.ok&&Object.values(r.ergebnisse)[0].st==='ok'&&r.rolle==='verkauf',JSON.stringify(r).slice(0,200));
  r=so.post('',{aktion:'sync',rolle:'verkauf',geraet:V.g(),neu:[V.buche('A0001',500,'auf')],cursor:0,kv:0}); t('Offen: Verkauf darf trotzdem nicht aufbuchen',Object.values(r.ergebnisse)[0].code==='recht');
  t('Offen: Verkauf darf keine Karten anlegen',!!so.post('',{aktion:'karten',was:'anlegen',rolle:'verkauf',karten:[]}).verweigert);
  t('Offen: Anzeige fragt Bestand ohne Wort',so.post('',{aktion:'bestand',rolle:'anzeige',karte:'GK-A0001-K7Q2'}).cent===1700);
  t('Offen: Anzeige darf sonst nichts',!!so.post('',{aktion:'holen',rolle:'anzeige'}).verweigert);
  t('Offen: Bestellung aufnehmen ohne Wort',so.post('',{aktion:'bestellung',rolle:'order',was:'neu',id:'o-offen-1',tisch:'1',pos:[{n:'Bier',a:1,g:'G'}]}).ok);
  t('Offen: Bestellanzeige ohne Wort setzt Status, kann nicht aufnehmen',so.post('',{aktion:'bestellung',rolle:'kueche',was:'status',id:'o-offen-1',gruppe:'G',status:'arbeit'}).ok&&!!so.post('',{aktion:'bestellung',rolle:'kueche',was:'neu',id:'o-offen-2',tisch:'1',pos:[{n:'Bier',a:1,g:'G'}]}).verweigert);
  t('Offen: Bestellgerät darf nichts anderes',!!so.post('',{aktion:'holen',rolle:'order'}).verweigert);
  t('Offen: Terminal mit Wort geht weiter',so.post('ka',{aktion:'holen'}).ok);
  t('Infoseite sagt „offen“',/Verkauf:\s+offen/.test(so.sb.doGet().text)&&/Skriptfassung 2\.\d/.test(so.sb.doGet().text));
  const sg=server2(); t('Geschlossen (Standard): Anspruch allein reicht nicht',!!sg.post('',{aktion:'holen',rolle:'verkauf'}).fehler);
}
// Posten abhaken und Tisch bezahlen
{ const sp=server2(); const bs=(w,o)=>sp.post(w,Object.assign({aktion:'bestellung'},o));
  sp.post('ka',{aktion:'karten',was:'anlegen',karten:[{nr:'A0001',code:'K7Q2'},{nr:'A0002',code:'ABCD'}]});
  const T=dev(sp,'T','kt','Anna'), V=dev(sp,'V','kv','Ben'), W=dev(sp,'W','kw','Cem');
  T.sync('ka',[T.buche('A0001',5000,'auf',{kc:'K7Q2'}),T.buche('A0002',5000,'auf',{kc:'ABCD'})]);
  const pos=[{n:'Bier',a:2,g:'G',p:380},{n:'Cola',a:1,g:'G',p:300},{n:'Schnitzel',a:1,g:'S',p:1450},{n:'Frei',a:1,g:'S'}];
  let r=bs('or',{was:'neu',id:'o-pay-1',tisch:'Tisch 7',wer:'Anna',pos}); t('Bestellung mit Preisen und Haken-Feld',r.ok&&r.bestellung.pos[0].p===380&&r.bestellung.pos[0].f===0&&r.bestellung.pos[3].p===undefined);
  t('Ungültiger Preis abgelehnt',!!bs('or',{was:'neu',id:'o-pay-x',tisch:'1',pos:[{n:'X',a:1,g:'G',p:-1}]}).fehler);
  // Posten abhaken
  t('Bedienung darf keine Posten abhaken',!!bs('or',{was:'posten',id:'o-pay-1',gruppe:'G',indices:[0],fertig:true}).verweigert);
  r=bs('ku',{was:'posten',id:'o-pay-1',gruppe:'G',indices:[0],fertig:true}); t('Erster Haken: Gruppe „in Arbeit“',r.ok&&r.bestellung.st.G==='arbeit'&&r.bestellung.pos[0].f>0&&r.bestellung.pos[1].f===0);
  r=bs('ku',{was:'posten',id:'o-pay-1',gruppe:'G',indices:[1],fertig:true}); t('Letzter Haken: Gruppe „fertig“',r.bestellung.st.G==='fertig'&&r.bestellung.st.S==='neu');
  r=bs('ku',{was:'posten',id:'o-pay-1',gruppe:'G',indices:[0],fertig:false}); t('Haken weg: wieder „in Arbeit“',r.bestellung.st.G==='arbeit');
  r=bs('ku',{was:'status',id:'o-pay-1',gruppe:'S',status:'fertig'}); t('Gruppenknopf „fertig“ hakt alle Posten ab',r.bestellung.pos[2].f>0&&r.bestellung.pos[3].f>0&&r.bestellung.st.S==='fertig');
  r=bs('ku',{was:'posten',id:'o-pay-1',gruppe:'S',alle:true,fertig:false}); t('Alle Haken weg setzt zurück',r.bestellung.st.S==='neu'&&r.bestellung.pos[2].f===0);
  // Bezahlen: nur servierte Posten
  const ref=(i,q,extra)=>Object.assign({o:'o-pay-1',i,q:q||pos[i].a},extra||{});
  let b0=V.buche('A0001',-(2*380+300),'ab',{kc:'K7Q2',best:[ref(0),ref(1)]}); r=V.sync('vk',[b0]);
  t('Nicht servierte Posten sind nicht bezahlbar',r.ergebnisse[b0.id].st==='abgelehnt'&&r.ergebnisse[b0.id].code==='bezahlt'&&/noch nicht serviert/.test(r.ergebnisse[b0.id].grund),JSON.stringify(r.ergebnisse[b0.id]));
  t('Dabei wird nichts abgebucht',sp.post('ka',{aktion:'holen'}).daten.buchungen.filter(x=>x.art==='ab').length===0);
  bs('ku',{was:'status',id:'o-pay-1',gruppe:'G',status:'serviert'});
  let bq=V.buche('A0001',-(3*380),'ab',{kc:'K7Q2',best:[ref(0,3)]}); r=V.sync('vk',[bq]); t('Mehr als bestellt ist nicht bezahlbar',r.ergebnisse[bq.id].st==='abgelehnt');
  let bS=V.buche('A0001',-1450,'ab',{kc:'K7Q2',best:[ref(2)]}); r=V.sync('vk',[bS]); t('Speisen noch nicht serviert, Getränke schon',r.ergebnisse[bS.id].st==='abgelehnt');
  // Teilzahlung nach Menge: zwei Gäste zahlen je ein Bier
  let b1=V.buche('A0001',-380,'ab',{kc:'K7Q2',best:[ref(0,1)]}); r=V.sync('vk',[b1]); t('Ein Bier von zwei bezahlt',r.ergebnisse[b1.id].st==='ok');
  let o=bs('vk',{was:'liste',cursor:0}).bestellungen[0]; t('Menge bezahlt: 1 von 2',o.pos[0].bez===1&&o.pos[0].bb.length===1&&o.pos[0].bb[0].id===b1.id);
  let b2=W.buche('A0002',-(380+300),'ab',{kc:'ABCD',best:[ref(0,1),ref(1)]}); r=W.sync('vk',[b2]); t('Zweiter Gast: das zweite Bier und die Cola',r.ergebnisse[b2.id].st==='ok'&&bs('vk',{was:'liste',cursor:0}).bestellungen[0].pos[0].bez===2);
  let b3=W.buche('A0002',-380,'ab',{kc:'ABCD',best:[ref(0,1)]}); r=W.sync('vk',[b3]); t('Dritter Versuch: nichts mehr offen, nichts abgebucht',r.ergebnisse[b3.id].st==='abgelehnt'&&r.ergebnisse[b3.id].code==='bezahlt'&&sp.post('ka',{aktion:'holen'}).daten.buchungen.filter(x=>x.id===b3.id).length===0);
  let b4=W.buche('A0002',-100,'ab',{kc:'ABCD',best:[ref(1,1),ref(1,1)]}); r=W.sync('vk',[b4]); t('Derselbe Posten doppelt in einer Buchung abgelehnt',r.ergebnisse[b4.id].st==='abgelehnt');
  let bx=W.buche('A0002',-1000,'ab',{kc:'ABCD',best:[ref(0,1)]}); r=W.sync('vk',[bx]); t('Summe muss zu den Posten passen',r.ergebnisse[bx.id].st==='abgelehnt'&&/Summe|bezahlt/.test(r.ergebnisse[bx.id].grund));
  bs('ku',{was:'status',id:'o-pay-1',gruppe:'S',status:'serviert'});
  let b5=W.buche('A0002',-1500,'ab',{kc:'ABCD',best:[ref(2),ref(3,1,{p:50})]}); r=W.sync('vk',[b5]); t('Posten ohne Preis: Preis aus der Anfrage',r.ergebnisse[b5.id].st==='ok'&&bs('vk',{was:'liste',cursor:0}).bestellungen[0].pos[3].bez===1);
  { const bu=W.buche('A0002',-100,'ab',{kc:'ABCD',best:[{o:'nix',i:0,q:1,p:100}]}); t('Unbekannte Bestellung abgelehnt',W.sync('vk',[bu]).ergebnisse[bu.id].st==='abgelehnt'); }
  r=V.sync('vk',[b1]); t('Wiederholte Buchung gilt als doppelt, nicht als neue Zahlung',r.ergebnisse[b1.id].st==='doppelt'&&bs('vk',{was:'liste',cursor:0}).bestellungen[0].pos[0].bez===2);
  // Rücknahme gibt nur die Menge dieser Buchung frei
  const st=V.buche('A0001',380,'storno',{ref:b1.id,id:'st-'+b1.id}); r=V.sync('vk',[st]); t('Rücknahme klappt',r.ergebnisse['st-'+b1.id].st==='ok');
  o=bs('vk',{was:'liste',cursor:0}).bestellungen[0]; t('Nach der Rücknahme ist ein Bier wieder offen, das andere bleibt bezahlt',o.pos[0].bez===1&&o.pos[0].bb.length===1&&o.pos[0].bb[0].id===b2.id);
  // Stornierte Bestellung kann nicht bezahlt werden
  bs('or',{was:'neu',id:'o-pay-2',tisch:'Tisch 8',pos:[{n:'Cola',a:1,g:'G',p:300}]}); bs('ku',{was:'status',id:'o-pay-2',gruppe:'G',status:'serviert'}); bs('ka',{was:'storno',id:'o-pay-2'});
  let b6=V.buche('A0001',-300,'ab',{kc:'K7Q2',best:[{o:'o-pay-2',i:0,q:1}]}); r=V.sync('vk',[b6]); t('Stornierte Bestellung nicht bezahlbar',r.ergebnisse[b6.id].st==='abgelehnt');
  // Bestellposten nur bei Abbuchungen
  const bad=T.buche('A0001',500,'auf',{kc:'K7Q2',best:[ref(0,1)]}); r=T.sync('ka',[bad]); t('„best“ nur bei Abbuchungen',r.ergebnisse[bad.id].st==='abgelehnt');
  // Tisch merken
  let bt=V.buche('A0001',-1450+1450-100,'ab',{kc:'K7Q2',tisch:'Tisch 7'}); r=V.sync('vk',[bt]); t('Tisch steht an der Abbuchung',sp.post('ka',{aktion:'holen'}).daten.buchungen.find(x=>x.id===bt.id).tisch==='Tisch 7');
}
// Tische und Bereiche
{ const st2=server2();
  t('Verkauf darf keine Tische festlegen',!!st2.post('vk',{aktion:'tische',bereiche:[]}).verweigert);
  let r=st2.post('ka',{aktion:'tische',bereiche:[{n:'Saal',t:['1','2','3','2']},{n:'Terrasse',t:['T1','T2']},{n:'Bar',t:[]}],geraet:{id:'T'}}); t('Kasse legt Bereiche fest, doppelte Tische entfallen',r.ok&&r.tische.length===3&&r.tische[0].t.length===3&&r.tischeV===1);
  t('Doppelter Bereich abgelehnt',!!st2.post('ka',{aktion:'tische',bereiche:[{n:'Saal',t:[]},{n:'saal',t:[]}]}).fehler);
  t('Bereich ohne Namen abgelehnt',!!st2.post('ka',{aktion:'tische',bereiche:[{n:' ',t:['1']}]}).fehler);
  t('Bestellgeräte und Verkauf bekommen die Tische mit der Liste',st2.post('or',{aktion:'bestellung',was:'liste',cursor:0}).tische.length===3||st2.post('ka',{aktion:'bestellung',was:'liste',cursor:0}).tische.length===3);
  const V3=dev(st2,'V','kv'); t('Tische kommen im Abgleich',V3.sync('vk',[]).einst.tische.length===3);
}
console.log(ok+' ok, '+bad+' Fehler');
