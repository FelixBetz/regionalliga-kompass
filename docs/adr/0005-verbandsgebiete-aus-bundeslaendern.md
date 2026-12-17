[Start](../../README.md) › [Entscheidungen](../../README.md#entscheidungen-adrs) › 0005 Verbandsgebiete aus Bundesländern

# 0005 Heutige Verbandsgebiete aus Bundesländer-Umrissen

| | |
|---|---|
| Status | entschieden (Felix, 2026-12-17; nachträglich festgehalten 2026-12-17) |
| Datum | 2026-12-17 |

## Kontext

Felix wollte die heutigen Verbandsgrenzen auf der Karte sehen, um sie mit den berechneten Staffeln zu vergleichen.
Dünne Grenzlinien allein waren ihm zu schwer zu erkennen; gewünscht waren leicht gefärbte, gestreifte Flächen.

## Optionen

| Option | Vorteile | Nachteile |
|---|---|---|
| A: fünf Regionalliga-Gebiete, zusammengesetzt aus Bundesländer-Umrissen (deutschlandGeoJSON über jsDelivr, ca. 100 KB) | jedes Gebiet besteht aus ganzen Ländern; frei (Unlicense); keine Kopie im Repo | hängt von jsDelivr ab |
| B: dieselben Umrisse als Datei im Repo | unabhängig von jsDelivr | fremde Daten im Repo, mit Übersicht in `third_party/` |
| C: die 21 Landesverbände | feiner | folgen nicht immer Ländergrenzen; keine fertige Quelle |

## Entscheidung

Option A. Grenzlinien sind nur die Kanten, die zwei Länder aus verschiedenen Gebieten teilen; die Flächen sind schräg
gestreift in der Farbe der heutigen Liga, abgeschwächt, damit Teams und Staffeln lesbar bleiben (Felix, 2026-12-17).

## Folgen

- Schlägt das Laden fehl, läuft die Seite ohne Gebiete weiter; der Schalter „heutige Verbände“ ist dann aus.
- Die Grenzen sind die von heute; sie gelten seit 2012/13 fast unverändert, passen also auch zur Zeitreise.

## Siehe auch

[Architektur](../architektur.md) · [js/borders.js](../../js/borders.js) · [Plan](../plan.md)
