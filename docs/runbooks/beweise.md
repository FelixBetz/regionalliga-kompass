[Start](../../README.md) › [Runbooks](../../README.md#runbooks) › Beweise

# Beweise der Einteilung rechnen

## Wann nutzen

- Nach dem Erneuern der Saisondaten ([Saisondaten](saisondaten.md)): Neue oder geänderte Saisons haben noch keinen
  Eintrag in `data/proofs.json`, die Seite zeigt dort nichts an.
- Wenn offene Fälle mit mehr Rechenzeit noch bewiesen werden sollen.

Warum es diese Rechnung gibt und was sie aussagt: [ADR 0006](../adr/0006-beweis-mit-eigener-untergrenze.md).

## Voraussetzungen

- [Arbeitsplatz](arbeitsplatz.md) eingerichtet (Node 22). Kein Internet nötig.
- Eigener Branch, z. B. `fix-beweise-2027`.
- Zeit: bis zu `--limit` Sekunden je Saison und Staffelzahl; bewiesene Fälle sind meist nach Minuten fertig. Der
  Rechner sollte nicht in den Ruhezustand gehen.

## Schritte

1. Rechnen, Standard: alle Saisons, 3 bis 6 Staffeln, 30 Minuten je Fall:

   ```powershell
   node tools/prove-splits.mjs
   ```

   Nur bestimmte Saisons oder Staffelzahlen, mit eigenem Zeitlimit in Sekunden:

   ```powershell
   node tools/prove-splits.mjs --years 2027 --k 3,4,5,6 --limit 3600
   ```

2. Die Ausgabe lesen: je Fall `prove <saison> k=<k> proven optimal` oder `gap <x> %`, minütlich ein
   Zwischenstand. Eine Zeile `found a split ... shorter than the page's` heißt: Die Heuristik lag daneben; dann im
   [Plan](../plan.md) einen offenen Punkt anlegen.
3. Abbrechen ist jederzeit möglich (Strg+C): Jeder fertige Fall steht schon in `data/proofs.json`. Beim nächsten Start
   werden bewiesene Fälle und Fälle mit mindestens gleichem Zeitlimit übersprungen.
4. Prüfen:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1
   ```

5. Seite lokal öffnen, Saison und Staffelzahl wählen: unter „Staffeln laut Algorithmus“ steht
   „✓ kürzeste mögliche Einteilung“ oder „höchstens x % länger als die kürzeste mögliche“.
6. `data/proofs.json` committen (`data: prove splits for 2027/28`), im `CHANGELOG.md` unter `Unreleased` eintragen.

## Prüfung

- `data/proofs.json` hat je Saison und Staffelzahl einen Eintrag mit `proven` oder `gap`.
- Die Seite zeigt die Angabe nur, solange kein Team verschoben oder entfernt ist.

## Rückweg

- Ergebnis unerwünscht: `git restore data/proofs.json`.
- Einen nicht bewiesenen Fall mit mehr Zeit rechnen: ein höheres `--limit` angeben. Bewiesene Fälle rechnet das
  Skript erst neu, wenn sich ihre Teams ändern (neuer Schnappschuss).

## Siehe auch

ADRs: [0006](../adr/0006-beweis-mit-eigener-untergrenze.md) · [Saisondaten](saisondaten.md) · [Plan](../plan.md)
