# Einkommensverlauf

Persönliche Offline-App: Brutto, Netto und Fixkosten im Zeitverlauf, mit Analyse (Kaufkraft, Stundenlohn, Wachstum, Gehaltsziel).

**Deine Einträge liegen nur auf deinem Gerät.** Dieses Repository enthält ausschließlich den Programmcode.

## Installieren (Android)

1. In Chrome öffnen: <https://timokriest.github.io/Einkommes-App/>
2. Menü ⋮ → **App installieren**.
3. Die App startet danach mit eigenem Symbol, ohne Browserleiste und auch ohne Internet.

## Updates – die Daten bleiben erhalten

- Die Einträge liegen im Speicher dieser Adresse auf dem Handy. Ein Update tauscht nur die App-Dateien aus.
- **Repository nicht umbenennen.** Sonst ändert sich die Adresse, und die App müsste neu installiert werden. Die Daten bleiben zwar erhalten, weil sie an `timokriest.github.io` hängen. Vorher trotzdem eine Sicherung speichern.
- Neue Version veröffentlichen: Dateien ändern, dann `VERSION` in **`sw.js` und `app.js`** erhöhen (z. B. `1.0.0` → `1.0.1`). Beim nächsten Öffnen mit Internet zeigt die App „Neue Version verfügbar“.
- Ändert sich das Datenformat, `SCHEMA` in `app.js` erhöhen und in `migrate()` einen Schritt ergänzen. Alte Daten und alte Sicherungen werden dann beim Laden umgewandelt.

## Datensicherung

Einstellungen → **Sicherung speichern** legt eine JSON-Datei in *Downloads* ab, **Sicherung teilen** schickt sie z. B. nach Google Drive. **Sicherung laden** spielt sie wieder ein, auch auf einem neuen Handy. Gleiche Einträge werden dabei überschrieben, Dubletten entstehen nicht.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html`, `app.css`, `app.js` | die App |
| `sw.js` | Offline-Speicher der App-Dateien und Updates |
| `manifest.webmanifest`, `icons/` | Name und Symbol für die Installation |
| `fonts/` | Schrift Sora (SIL Open Font License) |

Inflationsdaten: Verbraucherpreisindex, Destatis (2020 = 100), Stand Oktober 2026.
