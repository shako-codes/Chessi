# Chessi 2.0.0

A minimalist chess platform centered on Chessi: the original 5×6 game, its distinctive rules, and server-authoritative online play. Standard chess is also available as an optional local mode.

## Requirements

- Node.js 20 or newer
- npm

## Run locally

```sh
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The development script starts the web app and the Socket.IO server together. Open the URL in two separate browser windows or devices on the same network to test matchmaking; the server must remain running.

## Production build

```sh
npm install
npm run build
npm start
```

The production server serves the built application and Socket.IO from the same origin on port `3000`. Set `PORT` to change the listening port, for example `PORT=8080 npm start`.

## Features

- **Chessi (default locally and online):** a 5×6 board. Each side starts with a king, two rooks, two knights, and five pawns. Pawns move one square forward, capture diagonally, and promote only to rooks or knights. There are no two-square pawn moves, en passant, or castling. Kings cannot move into check or be captured; checkmate wins and stalemate draws. Threefold repetition and the fifty-move rule are also detected.
- **Standard chess (optional local mode):** legal moves, check and mate, castling, en passant, all four promotion choices, stalemate, threefold repetition, fifty-move draws, insufficient-material draws, and move review, powered by `chess.js`.
- **Online Chessi:** guest usernames, queued matchmaking, random color assignment, live 5×6 move updates, server-side validation using the same Chessi rules as local play, resignations, draw offers, and a 30-second reconnect window.
- **Preferences:** responsive board, coordinate labels, saved board orientation, and move history.

## Online game notes

Online games use an in-memory server queue and game store. They are intended for a single running server process; deploying multiple server instances requires shared matchmaking/game storage and a Socket.IO adapter. Games and guest identities are temporary and are not accounts or persistent records. A random reconnect token is stored in the browser's local storage; clearing site data ends the ability to resume that guest game.

## Tests

```sh
npm test
```

The tests cover both chess rule sets and server behavior using two independent Socket.IO clients, including Chessi matchmaking, move synchronization, authorization, cancellation, reconnection, draw agreement, and resignation. They do not replace a manual visual check in desktop and mobile browsers.
