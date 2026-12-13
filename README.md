# Poll App

## Lokale Einrichtung

Verwende eine Node.js-Version aus `engines` in der `package.json`. Getestet mit Node.js 22.24.0 und npm 10.9.2.

1. Installiere die Abhängigkeiten mit `npm ci`.
2. Kopiere `src/environments/environment.example.ts` nach `src/environments/environment.ts`.
3. Öffne im Supabase-Projekt **Connect**. Trage die Project URL als `supabaseUrl` und den Publishable Key als `supabasePublishableKey` in die Kopie ein.
4. Prüfe den Lesezugriff mit `npm run check:supabase`. Der Test fragt pro Tabelle höchstens eine ID ab. Leere Tabellen sind gültig.
5. Starte die App mit `npm start`.

Git ignoriert `environment.ts`. Die Konfiguration ist im Browser einsehbar, sobald der Client in der App verwendet wird. Verwende ausschließlich den öffentlichen Schlüssel mit dem Präfix `sb_publishable_`. Private Schlüssel und Passwörter gehören niemals ins Frontend.

Für ein neues, leeres Supabase-Projekt führe vor dem Verbindungstest [supabase/schema.sql](supabase/schema.sql) einmal vollständig im SQL Editor aus. Bei einem bereits eingerichteten Projekt entfällt dieser Schritt.

## Tests und Build

- `npm test -- --watch=false` führt die lokalen Tests ohne Supabase-Zugriff aus.
- `npm run check:supabase` prüft `surveys` und `questions` im konfigurierten Projekt über den Angular-Service.
- `npm run build` erstellt den Produktionsbuild.
