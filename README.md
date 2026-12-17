# Regionalliga-Kompass

Statische Webseite: Sie zeigt alle Teams der fünf Regionalligen einer Saison auf einer Karte und teilt sie per Algorithmus in Staffeln mit möglichst kurzen Reisewegen ein. Standard sind 4, wie im Kompassmodell.

## Daten

Die Seite lädt die Daten live im Browser, ohne Server und ohne API-Key:

| Was | Quelle |
|---|---|
| Teams einer Saison | Wikipedia-API, Abschnitt „Teilnehmer“ der Seiten `Fußball-Regionalliga <Liga> <Saison>` |
| Koordinaten | Wikidata-API: Heimspielstätte (P115), sonst Vereinssitz (P159) bzw. Ort (P131) |
| Rückfall Koordinaten | Spielort-Karte („Positionskarte“) der Wikipedia-Saisonseite |
| Karte | Leaflet + OpenStreetMap-Kacheln |
| Verbandsgebiete | Bundesländer-Umrisse aus [deutschlandGeoJSON](https://github.com/isellsoap/deutschlandGeoJSON) über jsDelivr |

Reihenfolge beim Laden einer Saison: Browser-Cache (`localStorage`) → Schnappschuss `data/season-JJJJ.json` im Repo → live über die APIs.
„Neu laden“ holt die gewählte Saison immer live. Ein Live-Abruf dauert beim ersten Mal etwa 30 Sekunden, weil Wikidata drosselt.

Schnappschüsse aktualisieren (z. B. nach dem Saisonwechsel im Sommer):

```powershell
node tools/build-snapshots.mjs
```

Optional mit Zeitraum: `node tools/build-snapshots.mjs 2020 2026`.

## Zeitreise

In der Leiste unter der Karte wählst du die letzten X Saisons (höchstens 10) und spielst sie mit ▶ nacheinander ab. Über den Regler oder die Saison-Beschriftungen springst du direkt zu einer Saison.
Vor 2017/18 sind die Wikipedia-Saisonseiten anders aufgebaut, die Teamlisten deshalb teils lückenhaft. Diese Saisons lassen sich einzeln wählen, laufen aber nicht in der Zeitreise mit.
Die Seite lädt zuerst alle Saisons des Zeitraums und spielt dann flüssig ab. Pro Saison wird die Algorithmus-Einteilung neu berechnet.

- Teams, die gegenüber der Vorsaison neu sind, erscheinen mit schwarzem Rand.
- Teams, die nicht mehr dabei sind (Auf- oder Abstieg), bleiben für eine Saison als rot gestrichelter Kreis stehen.
- Die Kästchen „+20 neu“ und „−19 weg“ öffnen die Liste der Zu- und Abgänge; neue Teams sind in den Staffel-Karten fett.

## Aufbau der Oberfläche

Alles ist auf einem Bildschirm sichtbar, ab etwa 1440 × 900 ohne Scrollen:
- **Kopfleiste:** Saison, Ansicht (Algorithmus / Heute), Zahl der Staffeln, Neu laden, Info
- **Karte:** Teams als Punkte, Staffeln als Flächen; Grundkarte OpenStreetMap in Graustufen. Gestrichelt (abschaltbar) die heutigen Verbandsgrenzen der fünf Regionalligen. Sie werden in `js/borders.js` aus Bundesländer-Umrissen ([deutschlandGeoJSON](https://github.com/isellsoap/deutschlandGeoJSON), über jsDelivr) zusammengesetzt.
- **Zeitreise-Leiste** unter der Karte
- **Seitenleiste:** vier Kennzahlen (groß: Algorithmus, klein: heute mit Abweichung) und alle Staffeln mit ihren Teams

Liegt ein Marker falsch (z. B. eine zweite Mannschaft, die nicht im Profistadion spielt), kann man ihn verschieben. Die Korrektur bleibt im Browser gespeichert.

## Algorithmus (`js/algo.js`)

Ziel ist die minimale Summe der Luftlinien-Entfernungen zwischen allen Teams derselben Staffel. Das entspricht den Reisekilometern einer Saison, weil jedes Team einmal zu jedem Gegner fährt.

1. **Start:** k-means++-Zentren, danach k-means mit Kapazitätsgrenze. Die Staffelgrößen unterscheiden sich höchstens um 1.
2. **Verbesserung:** Zwei Teams aus verschiedenen Staffeln werden getauscht, solange das die Gesamtstrecke senkt (lokale Suche).
3. **Viele Durchläufe:** 60 zufällige Starts, der beste gewinnt. Das Ergebnis ist deterministisch (fester Seed).
4. **Namen:** Bei 4 Staffeln werden die Schwerpunkte Nord/Ost/Süd/West zugeordnet (beste Zuordnung über alle Permutationen).

### Erklärvideo

Der Button „So funktioniert's“ öffnet ein animiertes Video von etwa 70 Sekunden, mit Kapiteln und Untertiteln.
Es zeigt mit den Teams der gewählten Saison, was der Algorithmus tatsächlich rechnet. Dafür zeichnet `partition(…, { trace: true })` die Zwischenschritte auf:
Startpunkte, Zuordnung mit Platzgrenze, wandernde Mittelpunkte, jeden einzelnen Tausch mit der Ersparnis, alle 60 Durchläufe und das benannte Ergebnis.

- Leertaste: Play/Pause, Esc: schließen, Klick auf ein Kapitel: dorthin springen
- Direktlink: `…/#video` öffnet das Video, `…/#video=40` springt an Sekunde 40

Mit einer Laufzeit von unter einer Sekunde für rund 90 Teams kann alles live im Browser laufen.

Die Lösung ist ein sehr gutes lokales Optimum. Ein Beweis, dass es das globale Optimum ist, ist das nicht.

## Lokal starten

ES-Module brauchen einen Webserver (`file://` funktioniert nicht):

```powershell
python -m http.server 8000
```

Dann <http://localhost:8000> öffnen.

## Auf GitHub Pages veröffentlichen

Die Seite ist rein statisch: kein Build-Schritt, keine Abhängigkeiten. Alle Pfade sind relativ, sie läuft also auch unter `https://<benutzer>.github.io/<repo>/`.
`.nojekyll` sorgt dafür, dass GitHub die Dateien unverändert ausliefert.

1. Auf GitHub ein neues, **leeres** Repository anlegen, z. B. `regionalliga-kompass` (ohne README, .gitignore oder Lizenz).
2. Im Projektordner hochladen:

   ```powershell
   git remote add origin https://github.com/<benutzer>/regionalliga-kompass.git
   git push -u origin main
   ```

3. Im Repository unter **Settings → Pages** als Quelle **Deploy from a branch** wählen, Branch `main`, Ordner `/ (root)`, speichern.
4. Nach ein bis zwei Minuten ist die Seite unter `https://<benutzer>.github.io/regionalliga-kompass/` erreichbar.

Änderungen später einfach committen und pushen, Pages aktualisiert sich dann von selbst.
Schnappschüsse für eine neue Saison: `node tools/build-snapshots.mjs`, danach `data/` committen und pushen.

Externe Dienste, die die Seite im Browser nutzt: unpkg (Leaflet), OpenStreetMap-Kacheln, jsDelivr (Bundesländer-Umrisse) sowie Wikipedia und Wikidata (nur bei „Neu laden“ oder fehlendem Schnappschuss).
