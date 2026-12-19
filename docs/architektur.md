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

Drei Programme: die Seite im Browser und zwei Skripte, die Felix in Node startet. Das Snapshot-Skript teilt sich
`js/data.js` mit der Seite, das Beweis-Skript `js/algo.js` und `js/bound.js`.

```mermaid
flowchart LR
  T[tools/build-snapshots.mjs, Node] -->|schreibt| D[(data/season-JJJJ.json)]
  T --> DJ[js/data.js]
  PS[tools/prove-splits.mjs, Node] -->|liest| D
  PS -->|schreibt| PR[(data/proofs.json)]
  PS --> BJ[js/bound.js]
  PS --> AJ[js/algo.js]
  W --> AJ
  W --> BJ
  W[Seite im Browser] --> DJ
  W -->|liest| D
  W -->|liest| PR
  W -->|speichert| LS[(localStorage)]
```

Teile: [tools/build-snapshots.mjs](../tools/build-snapshots.mjs) · [tools/prove-splits.mjs](../tools/prove-splits.mjs) ·
[js/data.js](../js/data.js) · [js/algo.js](../js/algo.js) · [js/bound.js](../js/bound.js) · [data/](../data/) ·
[Runbook Saisondaten](runbooks/saisondaten.md) · [Runbook Beweise](runbooks/beweise.md)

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
  APP --> BND[js/bound.js: Beweis der Einteilung]
  APP --> PRF[js/proofs.js: Beweis-Ansicht und -Video]
  EXP --> ALGO
  EXP --> VID[js/video.js: Abspieler und Zeichnen]
  PRF --> VID
  PRF --> BND
  BND --> ALGO
```

Teile: [js/app.js](../js/app.js) · [js/data.js](../js/data.js) · [js/algo.js](../js/algo.js) ·
[js/explainer.js](../js/explainer.js) · [js/borders.js](../js/borders.js) · [js/changes.js](../js/changes.js) ·
[js/bound.js](../js/bound.js) · [js/proofs.js](../js/proofs.js) · [js/video.js](../js/video.js)

- **data.js** liest die Teamliste aus dem Abschnitt „Teilnehmer“ der Saisonseite, bei älteren Seiten aus der ersten
  Spalte der Kreuztabelle. Koordinaten kommen aus Wikidata (Spielstätte P115, Verein, Sitz P159, Ort P131); ganze
  Bundesländer gelten als zu grob. Rückfall: Spielort-Karte der Saisonseite, für zweite Mannschaften der Stammverein.
- **algo.js** teilt die Teams in k Staffeln mit möglichst kleiner Summe der Entfernungen innerhalb der Staffeln
  ([ADR 0003](adr/0003-einteilung-per-heuristik.md)) und berechnet die Kennzahlen. Mit `trace: true` zeichnet es
  jeden Zwischenschritt für das Erklärvideo auf.
- **app.js** zeigt Karte und Seitenleiste, vergleicht mit den heutigen Ligen, spielt die Zeitreise ab und merkt sich
  verschobene Marker und ausgeschlossene Teams im `localStorage`. Fertige Einteilungen behält es, solange die Seite
  offen ist; die Zeitreise rechnet sie beim ersten Abspielen für alle Saisons vorab.
- **explainer.js** zeichnet das Erklärvideo auf ein Canvas ([ADR 0004](adr/0004-erklaervideo-als-canvas-animation.md)).
- **changes.js** vergleicht zwei Saisons und ordnet jeden Zu- und Abgang als Auf- oder Absteiger ein; dafür
  liest data.js je Saison auch die 20 Teams der 3. Liga aus deren Abschlusstabelle.
- **bound.js** beweist vorab, dass eine Einteilung die kürzeste ist, oder gibt an, wie weit sie höchstens darüber
  liegt: Untergrenze aus einer semidefiniten Relaxation mit Dreiecksbedingungen, gelöst mit ADMM, dazu eine
  Verzweigung ([ADR 0006](adr/0006-beweis-mit-eigener-untergrenze.md)). Die Seite rechnet damit nicht selbst; sie
  nutzt nur die kleinen Hilfen (`splitKey`, `splitCost`, `proofText`, `proofTable`, `splitCount`), um das Ergebnis
  aus `data/proofs.json` der angezeigten Einteilung zuzuordnen und darzustellen.
- **proofs.js** zeigt das Fenster mit allen Beweisen und das Beweis-Video mit den echten Teams der Saison.
- **video.js** ist der Abspieler beider Videos mit den gemeinsamen Zeichenhilfen (Karte, Punkte, Textspalte).
- **borders.js** setzt die fünf Gebiete aus Bundesländer-Umrissen zusammen und berechnet die Grenzlinien zwischen
  ihnen ([ADR 0005](adr/0005-verbandsgebiete-aus-bundeslaendern.md)).

## Siehe auch

[Plan](plan.md) · [Entscheidungen](../README.md#entscheidungen-adrs)
