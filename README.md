# Regionalliga-Kompass

Wie könnte die Regionalliga nach der DFB-Reform (Kompassmodell, ab 2028/29) aussehen? Die Seite zeigt alle Teams
einer Saison auf einer Karte und teilt sie per Algorithmus in Staffeln mit möglichst kurzen Reisewegen ein, statt
nach Verbandsgrenzen. Sie vergleicht das Ergebnis mit den heutigen fünf Regionalligen.

**Live:** <https://felixbetz.github.io/regionalliga-kompass/>

- Karte mit allen Teams, heutige Verbandsgebiete gestreift, Staffeln des Algorithmus als Flächen
- Kennzahlen: Ø Auswärtsfahrt, Ø km pro Saison, weiteste Fahrt, Auswärtsspiele; jeweils gegen heute
- Zeitreise über die letzten bis zu zehn Saisons
- Vorab gerechnete Beweise: je Saison „kürzeste mögliche Einteilung“ oder „höchstens x % länger“, mit Übersicht
  (Direktlink `#beweise`) und einem Video, wie bewiesen wird (`#beweisvideo`)
- Erklärvideo „So funktioniert's“ mit den echten Teams der gewählten Saison (Direktlink `#video`)

## Wo finde ich was

```mermaid
flowchart LR
  R((README)) --> P[Plan und Fortschritt]
  R --> A[Architektur]
  R --> ADR[Entscheidungen]
  R --> RB[Runbooks]
  R --> C[Changelog]
  P --> S[Erledigte Schritte]
  A --> ADR
  RB --> ADR
```

[Plan und Fortschritt](docs/plan.md) · [Architektur](docs/architektur.md) · [Entscheidungen](#entscheidungen-adrs) ·
[Runbooks](#runbooks) · [Erledigte Schritte](docs/schritte/README.md) · [Changelog](CHANGELOG.md)

## Aktueller Stand

Siehe [Plan: Aktueller Stand](docs/plan.md#aktueller-stand).

## Entscheidungen (ADRs)

| Nr. | Entscheidung |
|---|---|
| [0001](docs/adr/0001-statische-seite-auf-github-pages.md) | Statische Seite auf GitHub Pages, ohne Build und ohne Server |
| [0002](docs/adr/0002-daten-aus-wikipedia-und-wikidata.md) | Daten aus Wikipedia und Wikidata, mit Schnappschüssen im Repo |
| [0003](docs/adr/0003-einteilung-per-heuristik.md) | Einteilung per Heuristik nach Reise-km, nicht per KI |
| [0004](docs/adr/0004-erklaervideo-als-canvas-animation.md) | Erklärvideo als Animation im Browser statt als Videodatei |
| [0005](docs/adr/0005-verbandsgebiete-aus-bundeslaendern.md) | Heutige Verbandsgebiete aus Bundesländer-Umrissen |
| [0006](docs/adr/0006-beweis-mit-eigener-untergrenze.md) | Beweis der Einteilung mit eigener Untergrenze, vorab berechnet |

Vorlage für neue Entscheidungen: [docs/adr/_vorlage.md](docs/adr/_vorlage.md)

## Runbooks

| Runbook | Wofür |
|---|---|
| [Arbeitsplatz](docs/runbooks/arbeitsplatz.md) | Werkzeuge einrichten, Seite lokal starten |
| [Saisondaten](docs/runbooks/saisondaten.md) | Schnappschüsse in `data/` erneuern, z. B. nach dem Saisonwechsel |
| [Beweise](docs/runbooks/beweise.md) | Vorab rechnen, ob die Einteilungen die kürzesten sind (`data/proofs.json`) |
| [GitHub Pages](docs/runbooks/github-pages.md) | Veröffentlichung einrichten und prüfen |
| [Release](docs/runbooks/release.md) | Version taggen und veröffentlichen |

Vorlage für neue Runbooks: [docs/runbooks/_vorlage.md](docs/runbooks/_vorlage.md)

## Lizenz und Quellen

Code unter [MIT](LICENSE). Daten von [Wikipedia](https://de.wikipedia.org) (CC BY-SA) und
[Wikidata](https://www.wikidata.org) (CC0), Karte © [OpenStreetMap](https://www.openstreetmap.org/copyright)-Mitwirkende,
Bundesländer-Umrisse aus [deutschlandGeoJSON](https://github.com/isellsoap/deutschlandGeoJSON) (Unlicense),
Karten-Bibliothek [Leaflet](https://leafletjs.com) (BSD-2-Clause).

## Siehe auch

[Plan](docs/plan.md) · [Architektur](docs/architektur.md) · [Changelog](CHANGELOG.md)
