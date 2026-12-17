# Changelog

Alle wichtigen Änderungen dieses Projekts. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
Versionen nach [Semantic Versioning](https://semver.org/lang/de/). Rubriken je Version: Hinzugefügt, Geändert,
Veraltet, Entfernt, Behoben, Sicherheit; nur die, in denen etwas steht.

## [Unreleased]

### Hinzugefügt

- Karte mit allen Regionalliga-Teams einer Saison (Wikipedia und Wikidata, Schnappschüsse ab 2012/13).
- Einteilung in k Staffeln nach Reisewegen mit Vergleich zu den heutigen fünf Regionalligen.
- Zeitreise über die letzten bis zu zehn Saisons mit Zu- und Abgängen.
- Erklärvideo zum Algorithmus mit den Teams der gewählten Saison.
- Heutige Verbandsgebiete als gestreifte Flächen auf der Karte, abschaltbar.
- Zu- und Abgänge als Auf- und Absteiger gekennzeichnet (▲/▼ auf der Karte, in den Kästchen und in der
  Seitenleiste); dafür lädt jede Saison auch die Teams der 3. Liga.
- Projekt angelegt: Lizenz MIT, `CLAUDE.md`, Plan, Architektur, ADRs, Runbooks, Tests mit `node --test`,
  `dev_scripts/check.ps1` und Git-Hooks.

### Geändert

- Code-Kommentare und Log-Meldungen auf Englisch.
