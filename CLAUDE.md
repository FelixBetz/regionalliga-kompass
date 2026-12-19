# CLAUDE.md

Anleitung für Claude Code in diesem Repository. Die allgemeinen Regeln und die für private Projekte lädt Claude aus
`~/.claude/CLAUDE.md`; hier steht nur, was für dieses Projekt gilt.

## Was es ist

Privates Projekt (Felix, 2026-12-17). Statische Webseite zur Regionalliga-Reform des DFB (Kompassmodell): alle Teams
einer Saison auf einer Karte, Einteilung in Staffeln nach Reisewegen statt nach Verbänden, Vergleich mit heute,
Zeitreise über die letzten Saisons und ein Erklärvideo zum Algorithmus. Läuft auf GitHub Pages, ohne Build und ohne
Server. Jede Session beginnt mit `docs/plan.md`, Abschnitt „Aktueller Stand“; die Diagramme stehen in
`docs/architektur.md`, die Entscheidungen in `docs/adr/`.

## Befehle

Alle Prüfungen: `powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1` (`/pruefen`). Die Hooks in
`.githooks/` rufen es auf: vor jedem Commit mit `-Quick` (Textstil und Syntax), vor jedem Push ganz. Einmal je Klon:
`git config core.hooksPath .githooks`.

```powershell
node --test --test-name-pattern="partition"   # einzelne Tests
python -m http.server 8000                     # lokal starten, dann http://localhost:8000
node tools/build-snapshots.mjs                 # Saison-Schnappschüsse in data/ neu erzeugen (dauert Minuten)
node tools/prove-splits.mjs --limit 1800       # Beweise nach data/proofs.json (bis 30 min je Saison und k)
```

## Zielsystem

- Aktuelle Browser (Chrome, Edge, Firefox) auf Desktop und Handy.
- Leaflet 1.9.4 über unpkg mit SRI-Hash; keine weiteren Bibliotheken, kein npm.
- Node 22 für Tests und das Snapshot-Skript.

## Gerät

Keines. Die Seite läuft im Browser; Claude prüft sie lokal mit `python -m http.server` im Browser-Panel.

## Aufbau

- `index.html`, `style.css`: Oberfläche.
- `js/data.js`: Teams und Koordinaten aus Wikipedia und Wikidata; `js/algo.js`: Einteilung in Staffeln;
  `js/app.js`: Karte, Zeitreise, Seitenleiste; `js/explainer.js`: Erklärvideo; `js/video.js`: Abspieler und
  Zeichnen der Videos; `js/proofs.js`: Beweis-Ansicht und -Video; `js/borders.js`: heutige Verbandsgebiete;
  `js/changes.js`: Auf- und Absteiger; `js/bound.js`: Beweis der Einteilung (ADR 0006).
- `data/`: Schnappschüsse je Saison, erzeugt von `tools/build-snapshots.mjs`, und `data/proofs.json`, erzeugt von
  `tools/prove-splits.mjs`; nie von Hand ändern.
- `test/`: Tests mit `node --test`.

## Repository

GitHub: `FelixBetz/regionalliga-kompass`, öffentlich, MIT-Lizenz. GitHub Pages veröffentlicht `main` aus dem
Wurzelordner; jeder Push auf `main` geht live.

## Abweichungen von den allgemeinen Regeln

- Kein Formatierer und kein Linter für JavaScript: `check.ps1` prüft nur Textstil (`.editorconfig`, keine langen
  Gedankenstriche) und die Syntax mit `node --check`. Ob Prettier und ESLint dazukommen, ist ein offener Punkt im Plan.
- Keine Version in der Seite: ohne Build-Schritt schreibt nichts `git describe` hinein. Die Version ist der Git-Tag.
- Texte der Oberfläche sind deutsch (Zielgruppe), Code-Kommentare und Log-Meldungen englisch.
- Die Schritte S1 bis S6 entstanden vor diesem Aufbau und haben keine Schritt-Dateien.

## Fachliches

- Heutige Regionalligen: Nord, Nordost, West, Südwest, Bayern; jede besteht aus ganzen Bundesländern
  (`REGION_OF_STATE` in `js/borders.js`).
- Reise-km pro Saison: jedes Team fährt einmal zu jedem Gegner, hin und zurück; gemessen in Luftlinie.
- Das Ergebnis des Algorithmus ist bei gleicher Eingabe immer gleich (Seed 42), aber nicht bewiesen optimal
  (ADR 0003).
- Vor 2017/18 sind die Wikipedia-Seiten anders aufgebaut, die Teamlisten deshalb teils lückenhaft.
