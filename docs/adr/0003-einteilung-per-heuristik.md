[Start](../../README.md) › [Entscheidungen](../../README.md#entscheidungen-adrs) › 0003 Einteilung per Heuristik

# 0003 Einteilung per Heuristik nach Reise-km

| | |
|---|---|
| Status | entschieden (Felix, 2026-12-16 und 2026-12-17; nachträglich festgehalten 2026-12-17) |
| Datum | 2026-12-17 |

## Kontext

Das Kompassmodell teilt die Teams jedes Jahr neu nach Lage ein. Eine Quelle sprach von einer Einteilung per KI;
Felix hält das für Quatsch und wollte einen nachvollziehbaren Algorithmus nach Entfernungen. Ziel: k gleich große
Staffeln (Größen unterscheiden sich höchstens um 1) mit möglichst wenigen Reise-km. Reise-km einer Saison sind die
Summe der Luftlinien zwischen allen Teams derselben Staffel, hin und zurück.

Für 91 Teams in vier Staffeln gibt es rund 10^51 Einteilungen. Das Problem ist NP-schwer; eine bewiesen beste Lösung
liefert nur ein Solver, und der kann bei dieser Größe Minuten bis Stunden brauchen.

## Optionen

| Option | Vorteile | Nachteile |
|---|---|---|
| A: Heuristik im Browser: k-means++ mit Platzgrenze, dann paarweises Tauschen, 60 Durchläufe, fester Seed | unter 1 s, live bei jeder Änderung, nachvollziehbar (Erklärvideo) | nicht bewiesen optimal |
| B: exakter Solver (ganzzahlige Optimierung, z. B. OR-Tools) | bewiesen optimal | im Browser zu langsam; nur vorab je Saison möglich |
| C: KI | | nicht nachvollziehbar, nicht reproduzierbar; von Felix abgelehnt |

## Entscheidung

Option A. Sie rechnet live im Browser, liefert bei gleicher Eingabe immer dasselbe Ergebnis (Seed 42) und lässt sich
im Erklärvideo Schritt für Schritt zeigen. Felix hat Derbys als Vorgabe wieder entfernt (2026-12-17); gerechnet wird
nur mit echten Entfernungen.

## Folgen

- Das Ergebnis ist ein sehr gutes lokales Optimum, kein bewiesenes globales. Gemessen am 2026-12-17 mit 10 bis 20
  anderen Seeds: für 2026/27, 2024/25 und 2022/23 findet Seed 42 die beste bekannte Einteilung, für 2025/26 liegt er
  0,7 % und für 2023/24 0,3 % darüber. 300 statt 60 Durchläufe beheben das nicht zuverlässig.
- ~~Verbesserung (Iterated Local Search) und ein Vergleich mit dem exakten Optimum stehen als Vorschlag im
  [Plan](../plan.md).~~
- Nachtrag 2026-12-17 (S8): Die Heuristik schüttelt jetzt jeden Durchlauf (Iterated Local Search) und trifft damit in
  allen 40 gemessenen Fällen (2017/18 bis 2026/27, 3 bis 6 Staffeln) die beste bekannte Einteilung; Rechenzeit etwa
  eine Sekunde. Die Entscheidung selbst bleibt: Heuristik im Browser, kein exakter Solver
  ([S8](../schritte/s8-algorithmus-verbessern.md)).
- Nachtrag 2026-12-18 (S9): Ob die Einteilung der Heuristik die kürzeste ist, rechnet jetzt ein eigenes Verfahren
  vorab nach; die Einteilung im Browser bleibt bei der Heuristik ([ADR 0006](0006-beweis-mit-eigener-untergrenze.md)).
- Bei 4 Staffeln heißen die Staffeln Nord, Ost, Süd, West (beste Zuordnung der Schwerpunkte über alle Permutationen),
  sonst nach acht Himmelsrichtungen.

## Siehe auch

[Architektur](../architektur.md) · [js/algo.js](../../js/algo.js) · [Plan](../plan.md)
