# AGENTS.md

## Architektur: zwei strikt getrennte Schichten

Der Code darf niemals zwischen diesen Schichten vermischt werden:

- **`pipeline/`** — Node.js/TypeScript RSS-Fetcher & Gemini-Clustering. Läuft via GitHub Actions und schreibt ausschließlich validierte `data/feed.json` und `data/audit.json`.
- **`app/` + `src/`** — Expo / React Native Android-App im dunklen Ground-News-Stil mit lokalem AsyncStorage-Cache.

## 100 % Nachvollziehbarkeit

- Politische Einordnung (`biasScore` von -2 bis +2), Besitzerstruktur und Faktentreue kommen ausschließlich aus `config/sources.json`.
- Prozentwerte (`leftPercent`, `centerPercent`, `rightPercent`) und `blindspotType` werden deterministisch in TypeScript berechnet — niemals von der KI geschätzt.

## Validierung

- Strenge Zod-Validierung vor jedem Schreibvorgang.
- `data/feed.json` darf bei ungültigen Daten niemals überschrieben werden.

## Dateiformat

- Alle Dateien strikt als UTF-8 ohne BOM und mit LF (`\n`) speichern.

## Vor Abschluss jeder Aufgabe

- Zwingend `npx tsc --noEmit` ausführen und alle Fehler beheben.
