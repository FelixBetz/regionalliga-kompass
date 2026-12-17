[Start](../README.md) › Architektur

# Architektur

Drei Ebenen nach C4, je Ebene ein Diagramm.

## 1. System und Nachbarn

Die Seite läuft ganz im Browser. GitHub Pages liefert nur Dateien aus; alles Weitere holt der Browser selbst.

```mermaid
flowchart LR
  U[Besucher im Browser] --> S[Regionalliga-Kompass]
  GH[GitHub Pages] -->|HTML, JS, Schnappschüsse| S
  S -->|Teamlisten, nur live| WP[Wikipedia-API]
  S -->|Koordinaten, nur live| WD[Wikidata-API]
  S -->|Kartenkacheln| OSM[OpenStreetMap]
  S -->|Leaflet| UN[unpkg]
  S -->|Bundesländer-Umrisse| JS[jsDelivr / deutschlandGeoJSON]
```

Teile: [index.html](../index.html) · [ADR 0001](adr/0001-statische-seite-auf-github-pages.md) ·
[ADR 0002](adr/0002-daten-aus-wikipedia-und-wikidata.md) · [ADR 0005](adr/0005-verbandsgebiete-aus-bundeslaendern.md)

## 2. Programme und Dienste

Zwei Programme teilen sich `js/data.js`: die Seite im Browser und das Snapshot-Skript, das Felix in Node startet.

```mermaid
flowchart LR
  T[tools/build-snapshots.mjs, Node] -->|schreibt| D[(data/season-JJJJ.json)]
  T --> DJ[js/data.js]
  W[Seite im Browser] --> DJ
  W -->|liest| D
  W -->|speichert| LS[(localStorage)]
```

Teile: [tools/build-snapshots.mjs](../tools/build-snapshots.mjs) · [js/data.js](../js/data.js) · [data/](../data/) ·
[Runbook Saisondaten](runbooks/saisondaten.md)

Eine Saison lädt die Seite in dieser Reihenfolge: Speicher der offenen Seite, `localStorage`, Schnappschuss in
`data/`, live über Wikipedia und Wikidata. „Neu laden“ lädt immer live; das dauert beim ersten Mal etwa 30 Sekunden,
weil Wikidata drosselt.

## 3. Bausteine der Seite

```mermaid
flowchart TD
  APP[js/app.js: Karte, Zeitreise, Seitenleiste] --> DATA[js/data.js: Teams und Koordinaten]
  APP --> ALGO[js/algo.js: Einteilung und Kennzahlen]
  APP --> EXP[js/explainer.js: Erklärvideo]
  APP --> BOR[js/borders.js: heutige Verbandsgebiete]
  APP --> CHG[js/changes.js: Auf- und Absteiger]
  EXP --> ALGO
```

Teile: [js/app.js](../js/app.js) · [js/data.js](../js/data.js) · [js/algo.js](../js/algo.js) ·
[js/explainer.js](../js/explainer.js) · [js/borders.js](../js/borders.js) · [js/changes.js](../js/changes.js)

- **data.js** liest die Teamliste aus dem Abschnitt „Teilnehmer“ der Saisonseite, bei älteren Seiten aus der ersten
  Spalte der Kreuztabelle. Koordinaten kommen aus Wikidata (Spielstätte P115, Verein, Sitz P159, Ort P131); ganze
  Bundesländer gelten als zu grob. Rückfall: Spielort-Karte der Saisonseite, für zweite Mannschaften der Stammverein.
- **algo.js** teilt die Teams in k Staffeln mit möglichst kleiner Summe der Entfernungen innerhalb der Staffeln
  ([ADR 0003](adr/0003-einteilung-per-heuristik.md)) und berechnet die Kennzahlen. Mit `trace: true` zeichnet es
  jeden Zwischenschritt für das Erklärvideo auf.
- **app.js** zeigt Karte und Seitenleiste, vergleicht mit den heutigen Ligen, spielt die Zeitreise ab und merkt sich
  verschobene Marker und ausgeschlossene Teams im `localStorage`.
- **explainer.js** zeichnet das Erklärvideo auf ein Canvas ([ADR 0004](adr/0004-erklaervideo-als-canvas-animation.md)).
- **changes.js** vergleicht zwei Saisons und ordnet jeden Zu- und Abgang als Auf- oder Absteiger ein; dafür
  liest data.js je Saison auch die 20 Teams der 3. Liga aus deren Abschlusstabelle.
- **borders.js** setzt die fünf Gebiete aus Bundesländer-Umrissen zusammen und berechnet die Grenzlinien zwischen
  ihnen ([ADR 0005](adr/0005-verbandsgebiete-aus-bundeslaendern.md)).

## Siehe auch

[Plan](plan.md) · [Entscheidungen](../README.md#entscheidungen-adrs)
