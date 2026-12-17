[Start](../../README.md) › [Plan](../plan.md) › [Erledigte Schritte](README.md) › S7

# S7 Auf- und Absteiger

Abgeschlossen 2026-12-17.

## Ziel

Die Zu- und Abgänge gegenüber der Vorsaison nicht nur als „neu“ und „weg“ zeigen, sondern als Aufsteiger und
Absteiger erkennbar machen (Felix, 2026-12-17).

## Umgesetzt

- Jede Saison kennt jetzt auch die 20 Teams der 3. Liga, gelesen aus der Abschlusstabelle der Wikipedia-Seite
  `3. Fußball-Liga JJJJ/JJ` (`fetchThirdLeague` in `js/data.js`); die Schnappschüsse in `data/` sind neu erzeugt.
- `js/changes.js` ordnet jeden Zu- und Abgang einer Richtung zu:
  - neu und in der Vorsaison in der 3. Liga: ▼ Absteiger aus der 3. Liga, sonst ▲ Aufsteiger aus der Oberliga;
  - weg und jetzt in der 3. Liga: ▲ Aufsteiger in die 3. Liga, sonst ▼ Absteiger in die Oberliga oder zurückgezogen.
- Karte: grüner Pfeil ▲ oder roter Pfeil ▼ über neuen Teams und über den gestrichelten Kreisen der Abgänge; der
  Tooltip nennt die Richtung. Legende um „▲ Aufsteiger ▼ Absteiger“ ergänzt.
- Kästchen unter der Karte: „+20 neu ▲16 ▼4“ und „−19 weg ▲4 ▼15“; das Popover gliedert nach Richtung.
- Seitenleiste: neue Teams mit Pfeil vor dem Namen.
- Ohne Liste der 3. Liga (z. B. Wikipedia nicht erreichbar beim Live-Laden) bleibt es bei „neu“ und „weg“ ohne Pfeil.
- Das Popover des linken Kästchens ist am linken Rand ausgerichtet, damit es auf schmalen Bildschirmen nicht aus dem
  Bild ragt.
- Browser-Zwischenspeicher auf `rlk:v2` umgestellt, damit alte Stände ohne 3. Liga nicht mehr benutzt werden.

## Prüfung

Testplan für Felix (Seite lokal mit `python -m http.server 8000`, dann <http://localhost:8000>):

| # | Befehl oder Handgriff | Erwartet |
|---|---|---|
| 1 | `powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1` | `check passed` |
| 2 | Saison 2026/27 wählen, unter der Karte die Kästchen ansehen | „+20 neu ▲16 ▼4“ und „−19 weg ▲4 ▼15“ |
| 3 | Kästchen „neu“ öffnen | ▼ Absteiger aus der 3. Liga: Erzgebirge Aue, SSV Ulm 1846, 1. FC Schweinfurt 05, TSV 1860 München |
| 4 | Kästchen „weg“ öffnen | ▲ Aufsteiger in die 3. Liga: u. a. SV Meppen, Würzburger Kickers |
| 5 | Auf der Karte über einen Marker mit Pfeil fahren | Tooltip nennt „Aufsteiger aus der Oberliga“ oder „Absteiger aus der 3. Liga“ |
| 6 | Über einen gestrichelten Kreis mit Pfeil fahren | „Aufsteiger in die 3. Liga“ oder „Absteiger in die Oberliga oder zurückgezogen“ |
| 7 | Zeitreise abspielen (▶) | Pfeile wechseln mit jeder Saison; Karte bleibt lesbar |
| 8 | Seitenleiste ansehen | neue Teams fett mit ▲ oder ▼ vor dem Namen |
| 9 | Am Handy (oder schmales Fenster) die Kästchen öffnen | Popover passt auf den Bildschirm |

Ergebnis:

- Tests: 32 von 32 bestanden (`node --test`, 2026-12-17).
- Felix im Browser auf der Live-Seite (2026-12-17): bestanden, „passt alles“.

## Erkenntnisse

- Die Seiten der 3. Liga haben keinen Abschnitt „Teilnehmer“; die Abschlusstabelle (Vorlage `Fußballtabelle`) ist
  in allen Saisons seit 2012/13 gleich aufgebaut. Ältere Seiten setzen ein Vereinslogo vor den Link, manche Vereine
  stehen kursiv (Lizenzentzug, Rückzug).
- „Absteiger in die Oberliga“ und „zurückgezogen“ lassen sich mit den Daten nicht trennen; sie stehen deshalb
  zusammen.
- In den Saisons vor 2017/18 bleiben die Kästchen wie bisher ausgeblendet, weil die Teamlisten lückenhaft sind.

## Offen

- Nichts.

## Siehe auch

[Plan](../plan.md) · ADRs: [0002](../adr/0002-daten-aus-wikipedia-und-wikidata.md)
