[Start](../../README.md) › [Runbooks](../../README.md#runbooks) › Release

# Release

## Wann nutzen

Ein Stand soll als Version festgehalten werden: aus dem Abschnitt `Unreleased` im `CHANGELOG.md` wird eine Version
mit Datum, Git-Tag und Release Notes. Live geht die Seite schon mit jedem Push auf `main`
([GitHub Pages](github-pages.md)); die Version markiert nur den Stand.

## Voraussetzungen

- Alle Schritte der Version sind von Felix getestet und nach `main` gemergt.
- `main` ist ausgecheckt, ohne lokale Änderungen.

## Schritte

1. Prüfen, dass alles grün ist:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1
   ```

2. Version festlegen (Semantic Versioning): MAJOR bei inkompatiblen Änderungen (z. B. anderes Format der
   Schnappschüsse), MINOR bei neuen Funktionen, PATCH bei reinen Fehlerbehebungen.
3. Im `CHANGELOG.md` die Überschrift `## [Unreleased]` in `## [X.Y.Z] - JJJJ-MM-TT` umbenennen und darüber eine
   neue, leere Überschrift `## [Unreleased]` anlegen. Committen: `release: vX.Y.Z`.
4. Release Notes aus dem `CHANGELOG.md` schreiben und den Tag damit setzen (`--cleanup=verbatim`, sonst löscht Git
   die Zeilen, die mit `#` beginnen):

   ```powershell
   $v = 'X.Y.Z'
   $text = Get-Content -Raw -Encoding UTF8 CHANGELOG.md
   $notes = [regex]::Match($text, "(?ms)^## \[$([regex]::Escape($v))\].*?(?=^## \[|\z)").Value.Trim()
   [IO.File]::WriteAllText("$env:TEMP\release-notes-v$v.md", $notes + "`n")
   git tag -a "v$v" --cleanup=verbatim -F "$env:TEMP\release-notes-v$v.md"
   ```

5. Bauen: entfällt, die Seite hat keinen Build-Schritt. Ergebnis ist die Seite selbst.
6. Pushen; GitHub Pages veröffentlicht `main` dann von selbst:

   ```powershell
   git push
   git push origin vX.Y.Z
   ```

7. Optional auf GitHub unter **Releases** aus dem Tag ein Release machen und die Release Notes einfügen.

## Prüfung

- `git describe` zeigt `vX.Y.Z`; `git tag -n99 vX.Y.Z` zeigt die Release Notes.
- <https://felixbetz.github.io/regionalliga-kompass/> zeigt den neuen Stand (nach ein bis zwei Minuten). Die Seite
  selbst zeigt keine Version; maßgeblich ist der Tag auf GitHub.

## Rückweg

- Tag noch nicht gepusht: `git tag -d vX.Y.Z`, dann ab Schritt 4 neu.
- Tag schon gepusht: den Tag nicht verschieben, sondern eine neue Version mit der Korrektur.

## Siehe auch

[Changelog](../../CHANGELOG.md) · [GitHub Pages](github-pages.md) · [Plan](../plan.md)
