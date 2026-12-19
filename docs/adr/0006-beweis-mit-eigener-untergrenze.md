[Start](../../README.md) › [Entscheidungen](../../README.md#entscheidungen-adrs) › 0006 Beweis mit eigener Untergrenze

# 0006 Beweis der Einteilung mit eigener Untergrenze, vorab berechnet

| | |
|---|---|
| Status | entschieden (Felix, 2026-12-17) |
| Datum | 2026-12-18 |

## Kontext

Die Heuristik ([ADR 0003](0003-einteilung-per-heuristik.md)) findet seit S8 in allen gemessenen Fällen die beste
bekannte Einteilung, beweist aber nicht, dass es keine kürzere gibt. Felix wollte ein Verfahren, das das beweist,
am liebsten im Browser. Eine Recherche (`reports/Exakte Staffeleinteilung im Browser.md`, nicht in Git) fand dafür
kein fertiges Verfahren: Bewiesen optimale Ligaeinteilungen gibt es in der Literatur nur bis etwa 50 Teams.

## Optionen

| Option | Vorteile | Nachteile |
|---|---|---|
| A: einfache Untergrenze (jedes Team mit seinen nächsten Gegnern) | wenige Zeilen, Millisekunden | garantiert nur „höchstens 13 bis 25 % über dem Optimum“ |
| B: fertiger Löser für ganzzahlige Optimierung (HiGHS als WebAssembly, MIT) | wenig eigener Code | gemessen: 20 Teams nach 60 s nicht bewiesen (Lücke 70 %), 90 Teams nach 5 Minuten Lücke 98 % und schlechtere Einteilung als die Heuristik |
| C: eigene starke Untergrenze (semidefinite Relaxation, gelöst mit ADMM, mit Dreiecksbedingungen) und Verzweigung, in reinem JavaScript | keine Abhängigkeit; Untergrenze nach Sekunden bis Minuten oft eng; viele Fälle bewiesen | viel eigener Code, mathematisch anspruchsvoll; für den Browser zu langsam; nicht jeder Fall in vertretbarer Zeit beweisbar |

## Entscheidung

Option C (Felix, 2026-12-17), vorab in Node gerechnet: `tools/prove-splits.mjs` rechnet für jede Saison und 3 bis 6
Staffeln mit Zeitlimit und schreibt das Ergebnis nach `data/proofs.json`. Die Seite zeigt es neben der Einteilung:
„kürzeste mögliche Einteilung“ oder „höchstens x % länger als die kürzeste mögliche“. Die Einteilung selbst rechnet
weiter die Heuristik im Browser.

Verzweigt wird nach Staffel-Zuordnung mit Ankerteams: Das Team, das am weitesten von allen schon zugeordneten Teams
liegt, eröffnet eine neue Staffel oder kommt in eine begonnene, bis k Staffeln begonnen sind; danach wird das Team,
bei dem die Rechnung am unsichersten ist, nacheinander jeder Staffel zugeordnet. Verzweigen nach Teampaaren („gleiche
Staffel“ / „verschiedene Staffeln“) wurde gemessen und war deutlich schwächer.

## Folgen

- Die Angabe gilt nur für genau die Teams und Positionen des Schnappschusses. Verschiebt oder entfernt ein Besucher
  ein Team, verschwindet sie (Fingerabdruck `key` in `data/proofs.json`).
- Gemessen 2026-12-17/18 an 2019/20, 2022/23 und 2025/26 mit 3 bis 6 Staffeln (30 Minuten je Fall): 6 von 12 Fällen
  bewiesen, alle mit der Einteilung der Heuristik. 3 und 5 Staffeln meist in Minuten, 4 und 6 Staffeln oft nicht in
  30 Minuten (Lücke dort 1 bis 4 %).
- Die Rechnung für alle Saisons dauert Stunden; das Skript überspringt Fertiges und lässt sich unterbrechen
  ([Runbook](../runbooks/beweise.md)).
- Findet die Verzweigung eine kürzere Einteilung als die Heuristik, meldet das Skript sie; die Seite zeigt dann nur
  die Grenze, nie „kürzeste mögliche“.
- Die Eigenwert-Rechnung ist aus JAMA portiert (Public Domain, <https://math.nist.gov/javanumerics/jama/>); fremder
  Code, von Felix freigegeben (2026-12-18). Sonst keine Abhängigkeit.
- Der Beweis ist numerisch: „bewiesen“ heißt, keine Einteilung ist um mehr als einen Meter kürzer. Rundungsfehler der
  Gleitkommarechnung liegen weit darunter.

## Siehe auch

[ADR 0003](0003-einteilung-per-heuristik.md) · [js/bound.js](../../js/bound.js) ·
[tools/prove-splits.mjs](../../tools/prove-splits.mjs) · [S9](../schritte/s9-beweis.md) · [Plan](../plan.md)
