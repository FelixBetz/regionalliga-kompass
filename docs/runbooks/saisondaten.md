[Start](../../README.md) › [Runbooks](../../README.md#runbooks) › Saisondaten

# Saisondaten erneuern

## Wann nutzen

- Nach dem Saisonwechsel (ab Juli), sobald die Wikipedia-Seiten der neuen Saison die Teilnehmer nennen.
- Wenn ein Team falsch liegt oder fehlt und Wikipedia oder Wikidata inzwischen korrigiert sind.

## Voraussetzungen

- [Arbeitsplatz](arbeitsplatz.md) eingerichtet, Internet.
- Eigener Branch, z. B. `fix-saisondaten-2027`.

## Schritte

1. Alle Saisons neu erzeugen (dauert einige Minuten; Wikidata drosselt):

   ```powershell
   node tools/build-snapshots.mjs
   ```

   Nur einen Zeitraum, z. B. die neue Saison:

   ```powershell
   node tools/build-snapshots.mjs 2027 2027
   ```

2. Die Ausgabe lesen: je Saison `snapshot <saison> <n> teams, <m> placed`, dazu Zeilen `no position for ...` für
   Teams ohne Position.
3. Prüfen:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1
   ```

4. Seite lokal öffnen, die neue Saison wählen und die Karte ansehen.
5. `data/` committen (`data: update snapshots for 2027/28`), im `CHANGELOG.md` unter `Unreleased` eintragen.

## Prüfung

- Ab 2017/18 hat jede Saison mindestens 85 Teams und mindestens 95 % mit Position (prüft `test/snapshots.test.mjs`).
- Teams ohne Position erscheinen auf der Seite in der Statuszeile und lassen sich dort per Klick setzen.

## Rückweg

- HTTP 429 oder Abbruch: später erneut starten; schon geschriebene Saisons bleiben, ihre Koordinaten füllen den
  Zwischenspeicher.
- Ergebnis schlechter als vorher: `git restore data/`.

## Siehe auch

ADRs: [0002](../adr/0002-daten-aus-wikipedia-und-wikidata.md) · [Plan](../plan.md)
