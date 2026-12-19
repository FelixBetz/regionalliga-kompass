[Start](../../README.md) › [Entscheidungen](../../README.md#entscheidungen-adrs) › 0004 Erklärvideo als Canvas-Animation

# 0004 Erklärvideo als Animation im Browser

| | |
|---|---|
| Status | entschieden (Felix, 2026-12-17; nachträglich festgehalten 2026-12-17) |
| Datum | 2026-12-17 |

## Kontext

Felix wollte ein Informationsvideo, das erklärt, wie der Algorithmus funktioniert, eingebaut in die Seite.

## Optionen

| Option | Vorteile | Nachteile |
|---|---|---|
| A: Animation auf einem Canvas, berechnet aus dem echten Lauf des Algorithmus | zeigt die gewählte Saison und Staffelzahl; klein; immer aktuell | läuft nur auf der Seite |
| B: fertige Videodatei (MP4) | überall abspielbar, teilbar | zeigt nur ein festes Beispiel; muss bei Änderungen neu erstellt werden; groß im Repo |

## Entscheidung

Option A: `js/explainer.js` zeichnet acht Kapitel mit Untertiteln (etwa 70 Sekunden) aus den Zwischenschritten, die
`partition(..., { trace: true })` aufzeichnet. Ein Export als WebM-Datei war eingebaut; Felix brauchte ihn nicht, er
wurde wieder entfernt (2026-12-17).

## Folgen

- Das Video zeigt immer genau die Einteilung, die auch die Karte zeigt.
- Direktlink zum Teilen: `#video` öffnet es, `#video=40` springt an Sekunde 40.
- Ändert sich der Algorithmus, muss das Video mitgezogen werden (Kapitel und Texte in `buildScenes`).
- Nachtrag 2026-12-17 (S8): neues Kapitel „Schütteln“, jetzt neun Kapitel und etwa 84 Sekunden; die Texte kommen
  ohne Fachbegriffe aus ([S8](../schritte/s8-algorithmus-verbessern.md)).
- Nachtrag 2026-12-18 (S9): Ein zweites Video nach demselben Prinzip zeigt den Beweis (`js/proofs.js`, Direktlink
  `#beweisvideo`). Abspieler und Zeichenhilfen liegen dafür gemeinsam in `js/video.js`; ein Test zeichnet jede Szene
  beider Videos ([S9](../schritte/s9-beweis.md)).

## Siehe auch

[Architektur](../architektur.md) · [js/explainer.js](../../js/explainer.js) · [Plan](../plan.md)
