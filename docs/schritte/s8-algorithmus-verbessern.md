[Start](../../README.md) › [Plan](../plan.md) › [Erledigte Schritte](README.md) › S8

# S8 Algorithmus verbessern

Abgeschlossen 2026-12-19.

## Ziel

Der Algorithmus soll mit dem festen Seed 42 die beste bekannte Einteilung finden, auch in den Saisons, in denen er
bisher bis zu 1 % zu lange Reisewege lieferte (Felix, 2026-12-17). Erklärungen auf der Seite sollen auch Menschen
ohne Informatik-Hintergrund verstehen (Felix, 2026-12-17).

## Umgesetzt

- Neuer Schritt „Durchschütteln“ in `js/algo.js` (Fachbegriff: Iterated Local Search): Nach dem Tauschen wechseln
  in jedem der 60 Durchläufe 15-mal je drei Teams probeweise mit einem nahen Team einer anderen Staffel die Staffel,
  dann wird wieder getauscht. Ist das Ergebnis nicht länger, bleibt es.
- Messung über alle Saisons 2017/18 bis 2026/27 mit 3 bis 6 Staffeln (40 Fälle): vorher 27 von 40 bei der besten
  bekannten Einteilung, schlimmster Fall 1,04 % darüber; jetzt 40 von 40. Die beste bekannte Einteilung stammt aus
  langen Suchläufen mit vielen Seeds.
- Rechenzeit je Einteilung im Browser: vorher etwa 0,2 s, jetzt etwa eine Sekunde (gemessen 0,6 bis 0,85 s).
  Die Seite merkt sich jede berechnete Einteilung; die Zeitreise rechnet beim ersten Abspielen alle Saisons vorab
  („Staffeln für ... werden berechnet“) und läuft danach auch im schnellen Tempo flüssig.
- Erklärvideo: neues Kapitel „Schütteln“ (Schritt 4) mit den Teams, die die Staffel wechseln, und der Ersparnis;
  „Durchläufe“ ist jetzt Schritt 5. Fachbegriffe („k-means++“, „k-means mit Platzgrenze“) durch Alltagssprache
  ersetzt. Das Video dauert jetzt 1:24.
- Tests: drei echte Saisons (2019/20 mit 5, 2022/23 mit 6, 2025/26 mit 4 Staffeln), in denen der alte Algorithmus
  danebenlag, als feste Testdaten in `test/fixtures/`; der Test verlangt die beste bekannte Einteilung. Ein
  weiterer Test prüft die Aufzeichnung des Schüttelns, die das Erklärvideo zeigt.
- Auf Felix' Wunsch dazugekommen: ausgeschlossene Teams alle auf einmal zurückholen, mit „Alle zurückholen“ unter
  der Liste der nicht berücksichtigten Teams (ab zwei Teams) und mit „Ausgeschlossene Teams zurückholen“ unter
  „So funktioniert's“ (wirkt auch auf Teams anderer Saisons).

## Prüfung

Testplan für Felix (Seite lokal mit `python -m http.server 8000`, dann <http://localhost:8000>):

| # | Befehl oder Handgriff | Erwartet |
|---|---|---|
| 1 | `powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1` | `check passed` |
| 2 | Saison 2025/26, Ansicht „Algorithmus“, 4 Staffeln; Kennzahl „Ø km / Saison“ ansehen | kleiner als vorher (Live-Seite zum Vergleich) |
| 3 | Staffeln zwischen 3, 4, 5 und 6 umstellen | neue Einteilung nach höchstens etwa einer Sekunde; zurück zu einer schon gesehenen Zahl sofort |
| 4 | Zeitreise im Tempo „schnell“ abspielen | erst Hinweis „Staffeln für ... werden berechnet“ (einige Sekunden), dann flüssiger Ablauf |
| 5 | Zeitreise ein zweites Mal abspielen | startet ohne Wartezeit |
| 6 | „So funktioniert's“ öffnen, Kapitel „Schütteln“ ansehen | eingekreiste Teams wechseln die Staffel, Kilometer sinken; Text ohne Fachbegriffe verständlich |
| 7 | Ganzes Video ansehen | acht Kapitel plus Ergebnis, Länge 1:24, alles verständlich |
| 8 | Seite neu laden, mehrmals dieselbe Saison | immer dieselbe Einteilung (fester Seed) |
| 9 | Ansicht „Algorithmus“: zwei Teams in den Staffelkästen anklicken, dann „Alle zurückholen“ | beide Teams wieder in den Staffeln, Liste „Nicht berücksichtigt“ weg |
| 10 | Ein Team ausschließen, „i“ oben rechts öffnen, „Ausgeschlossene Teams zurückholen“ | Team wieder in den Staffeln; nach Neuladen bleibt es drin |

Ergebnis:

- Tests: 36 von 36 bestanden (`node --test`, 2026-12-17).
- Felix im Browser (2026-12-19): S8 und S9 zusammen getestet, „passt alles“.

## Erkenntnisse

- Nur die beste Einteilung lange zu schütteln reicht nicht: In einigen Saisons liegt die beste Lösung grundsätzlich
  anders (eine ganze Region in einer anderen Staffel). Erst kurzes Schütteln in jedem der 60 Durchläufe findet sie
  alle.
- Geschüttelt wird nur mit nahen Teams (die 8 nächsten aus anderen Staffeln); ein Tausch quer durchs Land bringt nie
  etwas und kostet nur Zeit.
- Bewiesen optimal ist das Ergebnis weiterhin nicht (ADR 0003); es trifft aber in allen gemessenen Fällen die beste
  bekannte Einteilung.

## Offen

- Nichts.

## Siehe auch

[Plan](../plan.md) · ADRs: [0003](../adr/0003-einteilung-per-heuristik.md) ·
[0004](../adr/0004-erklaervideo-als-canvas-animation.md)
