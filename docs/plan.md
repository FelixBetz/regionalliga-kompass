[Start](../README.md) › Plan

# Plan und Fortschritt

## Aktueller Stand

**Stand 2026-12-19**

- Die Seite ist fertig und liegt auf GitHub (`FelixBetz/regionalliga-kompass`): Karte, Einteilung, Vergleich mit
  heute, Zeitreise, Erklärvideo, heutige Verbandsgebiete.
- Projekt auf den Aufbau nach den Regeln gebracht: privat, MIT, `CLAUDE.md`, ADRs, Runbooks, Tests, `check.ps1`,
  Hooks. Code-Kommentare englisch.
- Die Seite ist live: <https://felixbetz.github.io/regionalliga-kompass/>.
- S7: Zu- und Abgänge erscheinen als Auf- und Absteiger (▲/▼), von Felix getestet.
- S8 und S9, von Felix getestet: Der Algorithmus schüttelt jeden Durchlauf; ein Vorab-Skript beweist, ob eine
  Einteilung die kürzeste ist, und die Seite zeigt das an, mit einer Übersicht aller Beweise und einem Video dazu;
  ausgeschlossene Teams lassen sich alle auf einmal zurückholen.
- Nachrechnung mit 3 Stunden je Fall (Felix, 2026-12-18): 2026/27 und 2025/26 sind mit 3, 4 und 5 Staffeln
  bewiesen; 6 Staffeln bleiben offen (höchstens 1,6 % bzw. 3,5 % länger).

**Nächster Schritt:** S8 und S9 committen und pushen (Felix), dann S10: Regeln des DFB-Beschlusses (siehe unten).

## Schritte

Status: ✅ erledigt · 🔄 in Arbeit · ⏳ offen · ⏸ zurückgestellt

Ablauf: Claude entwickelt einen Schritt auf einem eigenen Branch, Felix testet, dann wird gemergt und der nächste
Schritt beginnt.

| # | Schritt | Status |
|---|---|---|
| S1 | Karte und Einteilung: Teams aus Wikipedia/Wikidata, Algorithmus, Vergleich mit heute | ✅ |
| S2 | Zeitreise über die letzten Saisons, Schnappschüsse in `data/` | ✅ |
| S3 | Neues Design: alles auf einem Bildschirm | ✅ |
| S4 | Erklärvideo zum Algorithmus | ✅ |
| S5 | Heutige Verbandsgebiete auf der Karte | ✅ |
| S6 | Veröffentlichung auf GitHub Pages vorbereitet | ✅ |
| [S7](schritte/s7-auf-und-absteiger.md) | Zu- und Abgänge als Auf- und Absteiger kennzeichnen | ✅ |
| [S8](schritte/s8-algorithmus-verbessern.md) | Algorithmus verbessern: Durchschütteln, Erklärvideo ohne Fachbegriffe | ✅ |
| [S9](schritte/s9-beweis.md) | Beweis der Einteilung: eigene Untergrenze mit Verzweigung, vorab gerechnet, Anzeige auf der Seite | ✅ |
| S10 | Regeln des DFB-Beschlusses vom 2026-12-18: 80 Teams nach Quoten, höchstens 7 zweite Mannschaften je Staffel, Vereine eines Oberliga-Gebiets in höchstens 2 Staffeln | ⏳ |

S10 (Felix, 2026-12-19): Punkte 1 bis 3 aus dem
[kicker-Artikel](https://www.kicker.de/kompass-modell-so-sehen-die-regionalligen-ab-2028-aus-1282272/artikel);
Derbys nicht, solange der DFB keine Regel dafür nennt.

Recherche dazu (2026-12-19). Quellen: Antrag „Qualifikation für die viergleisige Regionalliga“ im
[Antragspaket des DFB](https://assets.dfb.de/uploads/000/342/010/original_2026-12-04_Antragspaket_AO_DFB-Bundestag_18.12.2026.pdf?1796458307=)
(S. 7, 20 bis 22) und die [Meldung des DFB](https://www.dfb.de/news/kompassmodell-kommt-dfb-bundestag-beschliesst-regionalliga-reform/)
zum Beschluss.

- 80 Teams: 4 Absteiger aus der 3. Liga, dazu aus dem Gebiet jeder Regionalliga Bayern 14, Nord 15, Nordost 14,
  Südwest 17, West 16. Wie diese bestimmt werden (Tabellenplätze, eventuell Aufsteiger aus der Oberliga), legt jeder
  Träger bis zum 2027-07-01 fest. Zweite Mannschaften von Drittligisten sind nicht zugelassen.
- Tabellenplätze: `parseTableTeams` in `js/data.js` liest die Abschlusstabelle schon (für die 3. Liga); die Seiten
  der Regionalligen haben dieselbe Vorlage (2025/26 und 2026/27 geprüft, ältere Saisons noch nicht).
- Zweite Mannschaften: in den Daten am Namen mit „ II“ erkennbar (2026/27: 20 von 91). Die Regel greift schon heute:
  2026/27 hätte die Staffel West 8, 2025/26 genau 7.
- Oberliga-Gebiete: 12 Oberligen (Schleswig-Holstein, Hamburg, Bremen, Niedersachsen, Nordost, Westfalen,
  Niederrhein, Mittelrhein, Hessen, Rheinland-Pfalz/Saar, Baden-Württemberg, Bayern); Bayernliga und Oberliga
  Nordost spielen je in zwei Staffeln. Zuordnung über das Bundesland aus den Koordinaten; Nordrhein-Westfalen hat
  drei Verbände, dort braucht jeder Verein eine Zuordnung. Die Regel greift schon heute: 2024/25 und 2025/26
  verteilt der Algorithmus die Bayernliga auf 3 Staffeln.
- Beweis: Die bisherige Untergrenze gilt mit den neuen Regeln weiter (mehr Regeln machen die kürzeste Einteilung
  nur länger). Nur die fertig zugeteilten Teilfälle müssen die Regeln prüfen; die Lücke kann größer werden.

Entschieden (Felix, 2026-12-19: wie empfohlen):

- [x] Welche 80 Teams? Entscheidung: aus der Abschlusstabelle jeder Regionalliga die besten 14 bis 17 ohne die
  Aufsteiger in die 3. Liga, dazu die letzten 4 der 3. Liga; Aufsteiger aus der Oberliga nicht (keine Daten). In der
  laufenden Saison nach dem aktuellen Tabellenstand, mit dem Ersten jeder Staffel als Aufsteiger.
- [x] Bayernliga und Oberliga Nordost: ein Gebiet oder je zwei (Nord und Süd)? Entscheidung: ein Gebiet, so steht es im
  Beschluss („Oberligagebiet“), und so greift die Regel.
- [x] Vereine in Nordrhein-Westfalen: Westfalen, Niederrhein oder Mittelrhein? Entscheidung: Liste in `js/data.js`
  je Verein, mit Test, dass kein Verein aus Nordrhein-Westfalen fehlt.
- [x] Ein Schalter auf der Seite „Regeln des Beschlusses“ (an) gegen „alle Teams, nur Reisewege“? Entscheidung: ja,
  dann bleibt der Vergleich mit S1 bis S9 möglich.

S1 bis S6 entstanden vor dem Projektaufbau, in einer Sitzung am 2026-12-16 und 2026-12-17; sie haben keine
Schritt-Dateien. Felix hat jeden Stand im Browser angesehen und Änderungen angefordert, bis er passte.

## Offene Punkte

Zu entscheiden (Felix), je mit Empfehlung von Claude:

- [x] Ziel von S8: Algorithmus verbessern (Felix, 2026-12-17).
- [x] Ziel von S9: Versuch mit einem exakten Löser an einer Saison, Rechenzeit messen; danach entscheiden, ob alle
  Saisons vorab bewiesen optimal berechnet werden (Felix, 2026-12-17).
- [x] S8 und S9 gehören zusammen: S8 wird erst mit S9 getestet und gemergt; gesucht ist ein exaktes Verfahren, das
  im Browser läuft; dazu eine Recherche mit Lösungen und Pro und Contra (Felix, 2026-12-17).
- [ ] ~~Womit rechnet der Löser in S9? Er läuft nur in einem Vorab-Skript unter `tools/`, nicht auf der Seite.
  Empfehlung: Python mit `highspy`, Alternativen Node mit `highs` oder Python mit OR-Tools.~~
- [x] Weg für S9: C, eine eigene starke Untergrenze (SDP-Relaxation, gelöst mit ADMM) in reinem JavaScript, ohne
  Abhängigkeit, mit Verzweigung; vorab gerechnet, Anzeige auf der Seite (Felix, 2026-12-17 und 2026-12-18). Versuche
  und Messungen: [S9](schritte/s9-beweis.md#erkenntnisse), [ADR 0006](adr/0006-beweis-mit-eigener-untergrenze.md).
- [ ] Recherche-Dateien `research_notes/` und `reports/` (aus S9, nicht in Git): behalten (z. B. nach
  `docs/recherche/`) oder in die `.gitignore`? Empfehlung: den Bericht nach `docs/recherche/` übernehmen, die
  Rohnotizen in die `.gitignore`.
- [ ] Prettier und ESLint als Formatierer und Linter? Empfehlung: erst, wenn mehr Code dazukommt; sie brauchen npm
  und eine Lock-Datei, das Projekt kommt bisher ohne Abhängigkeiten aus.
- [x] GitHub Pages einschalten (Felix, erledigt 2026-12-17).

## Ideen

Ideen ohne Schritt; wird eine eingeplant, bekommt sie einen Schritt.

- [ ] Im Erklärvideo vor jeder Auslosung zeigen, wie groß die Chance jedes Teams ist (k-means++).
- [ ] Beweise für die übrigen Saisons rechnen ([Runbook Beweise](runbooks/beweise.md)); mit 30 Minuten je Fall bis zu
  etwa 30 Stunden.
- [ ] Stärkere Schnitte für den Beweis bei 4 und 6 Staffeln (z. B.: von k+1 Teams spielen immer zwei in derselben
  Staffel), damit auch diese Fälle in vertretbarer Zeit bewiesen werden.
- [ ] Die 21 Landesverbände statt der fünf Regionalliga-Gebiete einzeichnen (braucht eine andere Datenquelle).
- [ ] ~~Einteilung per KI~~
- [ ] ~~Derbys erzwingen~~
- [ ] ~~Erklärvideo als Datei speichern~~

## Siehe auch

[Erledigte Schritte](schritte/README.md) · [Architektur](architektur.md) ·
[Entscheidungen](../README.md#entscheidungen-adrs)
