# Ladenschluss

Ein Verfolgungsspiel für zwei Handys: Einer spielt den Dieb, der andere den Kaufhausdetektiv.
Eigenes Spiel mit eigenen Regeln, Figuren, Karten und Tönen.

- `public/core.js`: Spielregeln und Karten, laufen gleich auf Handy und Server
- `public/ai.js`: Computergegner zum Üben
- `public/draw.js`, `sound.js`, `app.js`: Grafik, Ton, Bedienung und Online-Verbindung
- `src/worker.js`: Cloudflare Worker, ein Durable Object pro Raum

## Befehle

    npm install
    npm test             # Regeln, Karten, Balance
    npm run dev          # lokal spielen auf http://localhost:8787
    npm run test:online  # ganze Partie über den lokalen Server
    npm run deploy       # veröffentlichen (macht sonst Cloudflare nach jedem Push)
