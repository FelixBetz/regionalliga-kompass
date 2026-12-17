[Start](../../README.md) › [Entscheidungen](../../README.md#entscheidungen-adrs) › 0002 Daten aus Wikipedia und Wikidata

# 0002 Daten aus Wikipedia und Wikidata

| | |
|---|---|
| Status | entschieden (Felix, 2026-12-16; nachträglich festgehalten 2026-12-17) |
| Datum | 2026-12-16 |

## Kontext

Felix wollte alle Teams der Regionalligen „über eine API“ holen, auch für frühere Saisons. Gebraucht werden je Saison
die Teams der fünf Ligen und für jedes Team eine Position. Die Quelle muss ohne Schlüssel und mit CORS aus dem
Browser erreichbar sein ([ADR 0001](0001-statische-seite-auf-github-pages.md)).

## Optionen

| Option | Vorteile | Nachteile |
|---|---|---|
| A: Wikipedia (Saisonseiten) und Wikidata (Koordinaten), API mit `origin=*` | vollständig ab 2012/13, frei, CORS | Wikitext parsen; ältere Seiten anders aufgebaut; Wikidata drosselt |
| B: OpenLigaDB | Fußball-API | Regionalligen unvollständig (geprüft 2026-12-16) |
| C: TheSportsDB | Fußball-API | freier Testschlüssel abgeschaltet (geprüft 2026-12-16) |
| D: Wikidata per SPARQL | eine Abfrage für alles | antwortete beim Test mit HTTP 429 |

## Entscheidung

Option A, dazu Schnappschüsse je Saison im Repo (`data/season-JJJJ.json`), erzeugt von `tools/build-snapshots.mjs`.
So lädt die Seite sofort und die Zeitreise läuft flüssig; „Neu laden“ holt eine Saison trotzdem live.

## Folgen

- Teams kommen aus dem Abschnitt „Teilnehmer“, bei älteren Seiten aus der Kreuztabelle; die längere Liste gewinnt.
- Positionen: Spielstätte, Verein, Sitz, Ort aus Wikidata; zu grobe Orte (ganze Bundesländer) werden übersprungen;
  Rückfall auf die Spielort-Karte der Saisonseite und bei zweiten Mannschaften auf den Stammverein.
- Vor 2017/18 sind die Listen teils lückenhaft; diese Saisons laufen nicht in der Zeitreise mit.
- Wikipedia-Daten stehen unter CC BY-SA, Wikidata unter CC0; die Seite nennt beide.
- Nach dem Saisonwechsel müssen die Schnappschüsse erneuert werden ([Runbook Saisondaten](../runbooks/saisondaten.md)).

## Siehe auch

[Architektur](../architektur.md) · [Plan](../plan.md)
