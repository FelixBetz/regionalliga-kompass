[Start](../../README.md) › [Runbooks](../../README.md#runbooks) › Arbeitsplatz

# Arbeitsplatz einrichten

## Wann nutzen

Nach dem Klonen auf einem neuen Rechner, oder wenn `check.ps1` ein Werkzeug nicht findet.

## Voraussetzungen

- Windows mit PowerShell und Git.
- Zugriff auf `https://github.com/FelixBetz/regionalliga-kompass`.

## Schritte

1. Node 22 (LTS) installieren und prüfen:

   ```powershell
   winget install OpenJS.NodeJS.LTS
   ```

   ```powershell
   node --version
   ```

2. Python 3 für den lokalen Webserver (falls nicht vorhanden):

   ```powershell
   winget install Python.Python.3.12
   ```

3. Klonen unter `C:\Daten_Felix\zzzz_private`, damit Git die private Identität nimmt:

   ```powershell
   git clone https://github.com/FelixBetz/regionalliga-kompass.git C:\Daten_Felix\zzzz_private\regionalliga-kompass
   ```

4. Im Projektordner die Hooks einschalten:

   ```powershell
   git config core.hooksPath .githooks
   ```

5. In VS Code die Erweiterung „EditorConfig for VS Code“ installieren.
6. Seite lokal starten und <http://localhost:8000> öffnen:

   ```powershell
   python -m http.server 8000
   ```

## Prüfung

- `git config user.email` zeigt die private Adresse.
- `powershell -NoProfile -ExecutionPolicy Bypass -File dev_scripts/check.ps1` endet mit `check passed`.
- Die Seite zeigt unter <http://localhost:8000> Karte und Staffeln der aktuellen Saison.

## Rückweg

- Seite bleibt leer: über `file://` geöffnet statt über den Webserver; Schritt 6.
- Hooks stören einmalig: `git commit --no-verify`; dauerhaft ausschalten mit `git config --unset core.hooksPath`.

## Siehe auch

ADRs: [0001](../adr/0001-statische-seite-auf-github-pages.md) · [Plan](../plan.md)
