[Start](../../README.md) › [Entscheidungen](../../README.md#entscheidungen-adrs) › 0001 Statische Seite auf GitHub Pages

# 0001 Statische Seite auf GitHub Pages

| | |
|---|---|
| Status | entschieden (Felix, 2026-12-16; nachträglich festgehalten 2026-12-17) |
| Datum | 2026-12-16 |

## Kontext

Felix wollte eine Webseite, die er auf GitHub Pages veröffentlicht. GitHub Pages liefert nur Dateien aus: kein
Server, keine Datenbank, keine geheimen Schlüssel.

## Optionen

| Option | Vorteile | Nachteile |
|---|---|---|
| A: reine Dateien, ES-Module, ohne Build | nichts zu installieren, jeder Push geht direkt live | kein Bundler, keine Typen, Bibliotheken nur über CDN |
| B: Framework mit Build (z. B. Vite) und GitHub Action | Komfort, Typen | Abhängigkeiten, Lock-Datei, Build in CI |
| C: eigener Server | Daten zentral holen und zwischenspeichern | kostet Betrieb, passt nicht zu GitHub Pages |

## Entscheidung

Option A: HTML, CSS und JavaScript-Module ohne Build; die einzige Bibliothek (Leaflet) kommt über unpkg mit SRI-Hash.
Für die Aufgabe reicht das, und es bleibt ohne Werkzeugkette wartbar.

## Folgen

- Alle Pfade sind relativ, damit die Seite unter `https://<benutzer>.github.io/<repo>/` läuft; `.nojekyll` verhindert
  die Verarbeitung durch Jekyll.
- Daten holt der Browser selbst, also nur aus Quellen mit CORS ([ADR 0002](0002-daten-aus-wikipedia-und-wikidata.md)).
- Keine Version in der Seite, weil kein Build sie hineinschreibt; die Version ist der Git-Tag.
- Kein Formatierer und Linter aus npm (offener Punkt im [Plan](../plan.md)).

## Siehe auch

[Architektur](../architektur.md) · [Runbook GitHub Pages](../runbooks/github-pages.md) · [Plan](../plan.md)
