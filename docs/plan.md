[Start](../README.md) › Plan

# Plan und Fortschritt

## Aktueller Stand

**Stand 2026-12-17**

- Die Seite ist fertig und liegt auf GitHub (`FelixBetz/regionalliga-kompass`): Karte, Einteilung, Vergleich mit
  heute, Zeitreise, Erklärvideo, heutige Verbandsgebiete.
- Projekt auf den Aufbau nach den Regeln gebracht: privat, MIT, `CLAUDE.md`, ADRs, Runbooks, Tests, `check.ps1`,
  Hooks. Code-Kommentare englisch.
- GitHub Pages muss Felix noch einschalten ([Runbook GitHub Pages](runbooks/github-pages.md)).

**Nächster Schritt:** S7 Auf- und Absteiger ist entwickelt und wartet auf Felix' Test
([Testplan](schritte/s7-auf-und-absteiger.md#prüfung)).

## Schritte

Status: ✅ erledigt · 🔄 in Arbeit · ⏳ offen · ⏸ zurückgestellt

Ablauf: Claude entwickelt einen Schritt auf einem eigenen Branch, Felix testet, dann wird gemergt und der nächste
Schritt beginnt.

| # | Schritt | Status |
|---|---|---|
| S1 | Karte und Einteilung: Teams aus Wikipedia/Wikidata, Algorithmus, Vergleich mit heute | ✅ |
| S2 | Zeitreise über die letzten Saisons, Schnappschüsse in `data/` | ✅ |
| S3 | Neues Design: alles auf einem Bildschirm | ✅ |
| S4 | Erklärvideo zum Algorithmus | ✅ |
| S5 | Heutige Verbandsgebiete auf der Karte | ✅ |
| S6 | Veröffentlichung auf GitHub Pages vorbereitet | ✅ |
| [S7](schritte/s7-auf-und-absteiger.md) | Zu- und Abgänge als Auf- und Absteiger kennzeichnen | 🔄 |
| S8 | offen, siehe „Offene Punkte“ | ⏳ |

S1 bis S6 entstanden vor dem Projektaufbau, in einer Sitzung am 2026-12-16 und 2026-12-17; sie haben keine
Schritt-Dateien. Felix hat jeden Stand im Browser angesehen und Änderungen angefordert, bis er passte.

## Offene Punkte

Zu entscheiden (Felix), je mit Empfehlung von Claude:

- [ ] Ziel von S8. Empfehlung: **Algorithmus verbessern** (Iterated Local Search: nach dem Tauschen einige Teams
  zufällig verschieben und erneut tauschen). Mit Seed 42 findet die Seite für 2025/26 und 2023/24 nicht die beste
  bekannte Einteilung (0,7 % bzw. 0,3 % mehr Reise-km); siehe [ADR 0003](adr/0003-einteilung-per-heuristik.md).
  Alternativen: exakte Lösung je Saison vorab berechnen (Idee unten); Erklärvideo um die Auslosung der Startpunkte
  erweitern.
- [ ] Prettier und ESLint als Formatierer und Linter? Empfehlung: erst, wenn mehr Code dazukommt; sie brauchen npm
  und eine Lock-Datei, das Projekt kommt bisher ohne Abhängigkeiten aus.
- [ ] GitHub Pages einschalten (Felix, in den Einstellungen des Repos).

## Ideen

Ideen ohne Schritt; wird eine eingeplant, bekommt sie einen Schritt.

- [ ] Exakte, bewiesen optimale Einteilung je Saison vorab mit einem Solver (z. B. OR-Tools) berechnen, als
  Vergleich für den Algorithmus.
- [ ] Im Erklärvideo vor jeder Auslosung zeigen, wie groß die Chance jedes Teams ist (k-means++).
- [ ] Die 21 Landesverbände statt der fünf Regionalliga-Gebiete einzeichnen (braucht eine andere Datenquelle).
- [ ] ~~Einteilung per KI~~
- [ ] ~~Derbys erzwingen~~
- [ ] ~~Erklärvideo als Datei speichern~~

## Siehe auch

[Erledigte Schritte](schritte/README.md) · [Architektur](architektur.md) ·
[Entscheidungen](../README.md#entscheidungen-adrs)
