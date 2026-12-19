[Start](../../README.md) › [Plan](../plan.md) › [Erledigte Schritte](README.md) › S9

# S9 Beweis der Einteilung

Abgeschlossen 2026-12-19.

## Ziel

Zeigen, ob die Einteilung der Heuristik die kürzeste mögliche ist. Ursprünglich: Versuch mit einem exakten Löser an
einer Saison, Rechenzeit messen (Felix, 2026-12-17). Nach einer Recherche und drei Versuchen entschied Felix sich für
eine eigene Untergrenze mit Verzweigung, vorab gerechnet ([ADR 0006](../adr/0006-beweis-mit-eigener-untergrenze.md)).
S8 und S9 werden zusammen getestet und gemergt (Felix, 2026-12-17). Dazu eine Ansicht, was bewiesen ist und wie, mit
einem Video (Felix, 2026-12-18: in S9, als Fenster, eigenes Beweis-Video).

## Umgesetzt

- `js/bound.js` (reines JavaScript, keine Abhängigkeit):
  - `eigSym`: Eigenwerte und -vektoren symmetrischer Matrizen, portiert aus JAMA (tred2/tql2,
    <https://math.nist.gov/javanumerics/jama/>, Public Domain, passt zu MIT; Felix, 2026-12-18).
  - `proveSplit(teams, assign, k, { timeLimit, maxNodes })`: Untergrenze aus einer semidefiniten Relaxation mit
    Dreiecksbedingungen, gelöst mit ADMM, und Verzweigung nach Staffel-Zuordnung mit Ankerteams. Ergebnis: bewiesen
    oder Lücke; findet die Verzweigung eine kürzere Einteilung, gibt sie diese zurück.
  - `splitCost`, `splitKey`: Kilometer einer Einteilung und Fingerabdruck der Teams für die Zuordnung auf der Seite.
  - `proofText`, `proofTable`, `splitCount`: Anzeigetext, Übersichtstabelle und Zahl der möglichen Einteilungen.
- `tools/prove-splits.mjs` rechnet je Saison und 3 bis 6 Staffeln mit Zeitlimit (Standard 30 Minuten), schreibt nach
  jedem Fall `data/proofs.json` und überspringt Fertiges ([Runbook Beweise](../runbooks/beweise.md)).
- Seite: unter „Staffeln laut Algorithmus“ steht „✓ kürzeste mögliche Einteilung“ (grün) oder „höchstens x % länger
  als die kürzeste mögliche“, mit Erklärung beim Darüberfahren. Ist ein Team verschoben oder entfernt, steht nichts da.
- Beweis-Ansicht (`js/proofs.js`): Ein Klick auf die Angabe oder auf „Beweise“ im Info-Menü öffnet ein Fenster mit
  allen gerechneten Saisons und Staffelzahlen, einer Erklärung in drei Schritten und, wenn es zur Einteilung auf der
  Seite einen Beweis oder eine Grenze gibt, einem Video dazu. Das Video zeigt mit den echten Teams und Zahlen: die
  Frage, die Zahl der möglichen Einteilungen, die Untergrenze, einen vereinfachten Baum der Fälle mit echten
  Teamnamen und das Ergebnis. Direkt aufrufbar mit `#beweise` und `#beweisvideo` (`#beweisvideo=40` springt zu
  Sekunde 40).
- Abspieler und Zeichenhilfen des Erklärvideos liegen jetzt in `js/video.js`; Erklär- und Beweis-Video nutzen beide.
- `data/proofs.json`: gerechnet für 2026/27 und 2025/26 (siehe Ergebnis); die übrigen Saisons rechnet Felix nach dem
  Runbook, wenn er will.
- Tests `test/bound.test.mjs`: Eigenwerte; Kilometer und Fingerabdruck; Beweis gegen Ausprobieren aller Einteilungen
  (12 Teams in 3 und 4 Staffeln, 11 Teams in 3 Staffeln); eine absichtlich schlechte Einteilung wird nicht als
  kürzeste ausgegeben, sondern durch die kürzeste ersetzt; vorzeitiger Abbruch liefert eine gültige Untergrenze.

## Prüfung

Testplan für Felix (zusammen mit dem von [S8](s8-algorithmus-verbessern.md#prüfung)):

| # | Befehl oder Handgriff | Erwartet |
|---|---|---|
| 1 | `powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1` | `check passed` |
| 2 | `python -m http.server 8000`, <http://localhost:8000>, Saison 2025/26, Ansicht „Algorithmus“, 4 Staffeln | unter „Staffeln laut Algorithmus“ grün „✓ kürzeste mögliche Einteilung“ |
| 3 | Staffeln auf 3, 5, 6 stellen | je nach `data/proofs.json` „✓ kürzeste mögliche Einteilung“ oder „höchstens x % länger als die kürzeste mögliche“ |
| 4 | Mit der Maus über die Angabe fahren | Erklärung in Alltagssprache |
| 5 | Staffeln auf 7 stellen | keine Angabe (nicht gerechnet) |
| 5a | Staffeln wieder auf 4, Ansicht „Heute“ | keine Angabe; zurück zu „Algorithmus“: Angabe wieder da |
| 6 | Ein Team in den Staffelkästen anklicken (ausschließen) | Angabe verschwindet; nach „Alle zurückholen“ ist sie wieder da |
| 7 | Einen Marker verschieben | Angabe verschwindet; nach „Marker-Korrekturen zurücksetzen“ wieder da |
| 8 | Saison 2019/20 wählen | keine Angabe, solange diese Saison nicht gerechnet ist |
| 8a | Saison 2026/27, 4 Staffeln, auf die grüne Angabe klicken | Fenster „Ist die Einteilung die kürzeste?“ mit Tabelle (2026/27 und 2025/26, 3 bis 6 Staffeln), Zelle der Seite umrandet; Erklärung in drei Schritten |
| 8b | Im Fenster „▶ Video zum Beweis“ | Video, etwa 1 Minute, 5 Teile: Frage, zu viele Möglichkeiten (Stellenzahl), Untergrenze, Baum mit echten Teamnamen, „✓ Kürzer geht es nicht“ |
| 8c | Staffeln auf 6, Video öffnen, ans Ende springen | „Eine Grenze, kein Beweis“ mit „≤ x %“ wie in der Tabelle |
| 8d | Staffeln auf 7, Info-Menü, „Beweise: Ist die Einteilung die kürzeste?“ | Fenster mit Tabelle, ohne Video-Knopf, Hinweis „kein Video“ |
| 8e | <http://localhost:8000/#beweisvideo=40> öffnen | Beweis-Video steht angehalten bei 0:40 |
| 8f | Erklärvideo „So funktioniert's“ öffnen | läuft wie vorher (Abspieler wurde ausgelagert) |
| 9 | Optional: `node tools/prove-splits.mjs --years 2024 --k 3 --limit 600` | Zeilen `prove 2024/25 k=3 ...`, am Ende `proven optimal` oder `gap ... %`; neuer Eintrag in `data/proofs.json` |

Ergebnis:

- Tests: `node --test` 54 von 54 bestanden (davon 14 neue in `test/bound.test.mjs` und 4 in `test/video.test.mjs`:
  jede Szene beider Videos zeichnen, Direktlinks lesen).
- Eigene Durchsicht (2026-12-18): Direktlink `#beweise` öffnete das Fenster nicht (Suchmuster falsch, jetzt
  `proofHash` mit Test); auf dem Handy war die Spalte „6 Staffeln“ abgeschnitten (jetzt Kurzformen „✓“, „≤ x %“).
- Prüfer (2026-12-18): 11 Funde. Behoben: Angabe auch in der Ansicht „Heute“; falscher Text, wenn eine kürzere
  Einteilung bewiesen ist (Anzeigetext jetzt als getestete Funktion `proofText`); Randfall beim Abbruch nach einer
  gefundenen kürzeren Einteilung; vererbte Dreiecksbedingungen ohne Gewicht; Quelle von `eigSym`; Runbook,
  Diagramm, Platzhalter, CSS. Ohne eigenen Test: der Randfall beim Abbruch (schwer nachzustellen, die Grenze war
  auch vorher gültig).
- Vorab-Rechnung 2026/27 und 2025/26 mit 30 Minuten je Fall (2026-12-18): 5 von 8 Fällen bewiesen.
  2026/27: 4 Staffeln (7 min) und 5 Staffeln (7 min) bewiesen; 3 Staffeln höchstens 0,03 %, 6 Staffeln höchstens
  3,5 % länger. 2025/26: 3, 4 und 5 Staffeln (14 min) bewiesen; 6 Staffeln höchstens 4,4 % länger. Eine kürzere
  Einteilung als die des Algorithmus wurde nie gefunden.
- Nachrechnung der offenen Fälle mit 3 Stunden je Fall (2026-12-18/19): 2026/27 mit 3 Staffeln bewiesen (73 s); damit
  6 von 8. 6 Staffeln bleiben offen: 2026/27 höchstens 1,6 % länger (801 Teilfälle), 2025/26 höchstens 3,5 % länger
  (231 Teilfälle). Auch hier keine kürzere Einteilung als die des Algorithmus.
- Prüfer zur Beweis-Ansicht (2026-12-18): 14 Funde. Behoben: Im Erklärvideo fehlte nach dem Auslagern `FONT`, es
  blieb bei „Durchläufe“ stehen (jetzt mit Rauchtest `test/video.test.mjs`); der Baum ist als ausgedachtes Beispiel
  gekennzeichnet; „oft Milliarden“; Zeitlimit aus den Daten statt fest im Text; Plan, README, Nachtrag in ADR 0004;
  ungenutzte Felder entfernt. Offen bleibt der Test für den Randfall beim Abbruch (siehe oben).
- Beweis-Ansicht im Browser geprüft (2026-12-18): Fenster, Video bewiesen und nicht bewiesen, ohne Video bei 7
  Staffeln, Sprungmarken, alle Szenen des Erklärvideos; keine Fehler in der Konsole.
- Felix im Browser (2026-12-19): S8 und S9 zusammen getestet, „passt alles“.

## Erkenntnisse

- Recherche (2026-12-17, `reports/Exakte Staffeleinteilung im Browser.md`, nicht in Git): kein fertiges Verfahren
  beweist Ligaeinteilungen dieser Größe; die Literatur schafft etwa 50 Teams. Die Geometrie hilft nicht (gerade
  Trennlinien gelten nur für quadrierte Entfernungen); einfache Untergrenzen lassen 13 bis 25 % Lücke.
- Versuch B, HiGHS 1.16 als WebAssembly (2026-12-17, 2025/26, 4 Staffeln): 16 Teams bewiesen in 27 s; 20 Teams nach
  60 s Lücke 70 %; 90 Teams nach 5 Minuten Lücke 98 % und 250.639 km statt 141.359 km der Heuristik. Das übliche
  Modell startet mit einer Untergrenze nahe 0, und jede Einteilung kommt 24-mal vor (vertauschte Staffelnamen).
- Versuch C, Untergrenze allein (400 Schritte, etwa 10 s je Fall; 2019, 2022, 2025 mit 3 bis 6 Staffeln): Lücke
  0,35 % bis 6,7 %. Mit Dreiecksbedingungen (1.500 Schritte, 30 bis 70 s): 2019/20 mit 5 und 2025/26 mit 4 Staffeln
  bewiesen, sonst 0,09 % bis 5,3 %; mehr Schritte helfen dann nicht mehr.
- Verzweigung nach Teampaaren (15 bis 20 Minuten je Fall): nur 2022/23 mit 5 Staffeln zusätzlich bewiesen. Ein Paar
  festzulegen bewegt die Untergrenze bei Staffeln mit 20 bis 30 Teams kaum.
- Verzweigung nach Staffel-Zuordnung mit Ankerteams (30 Minuten je Fall): zusätzlich 2022/23 und 2025/26 mit 3 und
  2025/26 mit 5 Staffeln bewiesen, zusammen 6 von 12 Fällen. Offen: 2019/20 mit 3 (0,19 %), 4 (2,0 %) und
  6 Staffeln (3,3 %), 2022/23 mit 4 (1,1 %) und 6 Staffeln (2,0 %), 2025/26 mit 6 Staffeln (4,2 %).
- Wichtig für die Verzweigung: Die Untergrenze springt während der Rechnung; ein Zweig muss den Stand mit der besten
  Untergrenze weitergeben, nicht den letzten, sonst beginnt jeder Kindzweig weit unten.
- In keinem Fall fand die Verzweigung eine kürzere Einteilung als die Heuristik.

## Offen

- Übrige Saisons rechnen (Runbook Beweise), wenn Felix will; mit 30 Minuten je Fall bis zu etwa 30 Stunden.
- 4 und 6 Staffeln sind oft nicht in 30 Minuten zu beweisen; stärkere Schnitte (z. B. Bedingungen für k+1 Teams, von
  denen zwei in derselben Staffel sein müssen) könnten helfen. Als Idee in den Plan.

## Siehe auch

[Plan](../plan.md) · ADRs: [0003](../adr/0003-einteilung-per-heuristik.md) ·
[0006](../adr/0006-beweis-mit-eigener-untergrenze.md) · [Runbook Beweise](../runbooks/beweise.md)
