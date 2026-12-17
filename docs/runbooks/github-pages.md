[Start](../../README.md) › [Runbooks](../../README.md#runbooks) › GitHub Pages

# GitHub Pages einrichten

## Wann nutzen

Einmal, um die Seite zu veröffentlichen; oder wenn die Seite unter der Adresse nicht mehr erscheint.

## Voraussetzungen

- Repository `FelixBetz/regionalliga-kompass` ist öffentlich (Pages ist sonst kostenpflichtig).
- `main` enthält `index.html` und `.nojekyll` im Wurzelordner.

## Schritte

1. <https://github.com/FelixBetz/regionalliga-kompass/settings/pages> öffnen.
2. Unter „Build and deployment“: **Source** = **Deploy from a branch**, **Branch** = `main`, Ordner `/ (root)`,
   **Save**.
3. Ein bis zwei Minuten warten; oben erscheint die Adresse.
4. Optional auf der Startseite des Repos bei „About“ (Zahnrad): **Website** = „Use your GitHub Pages website“;
   Topics `regionalliga`, `fussball`, `karte`, `leaflet`, `openstreetmap`, `wikidata`, `github-pages`, `dfb-reform`,
   `kompassmodell`.

## Prüfung

- <https://felixbetz.github.io/regionalliga-kompass/> zeigt Karte, Staffeln und das Erklärvideo.
- Unter **Actions** ist der Lauf „pages build and deployment“ grün.

## Rückweg

- 404: Branch oder Ordner in Schritt 2 prüfen; nach einem Push einige Minuten warten.
- Veröffentlichung beenden: in Schritt 2 **Source** auf „None“ stellen.

## Siehe auch

ADRs: [0001](../adr/0001-statische-seite-auf-github-pages.md) · [Release](release.md) · [Plan](../plan.md)
