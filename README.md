# Sit Thu Yin

A bilingual website for Myanmar Traditional Chess (Sit Thu Yin).

## Requirements

- Node.js LTS
- npm
- VS Code (recommended)

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Test and build

```bash
npm test
npm run build
```

## Project principles

- Implement Sit Thu Yin rules directly; do not substitute standard chess rules.
- Keep the rules engine independent from React.
- Treat the uploaded Maung Maung Lwin rulebook as the rules baseline.
- Do not encode the fixed pawn setup until its diagram has been transcribed and verified.
- Keep Myanmar and English interface strings separate from game logic.

## Current milestone

Milestone 4.2 adds `createGameplayState` and `applyMove` to execute turns from
a setup-engine-validated playing state. `GameplayState` is distinct from
`SetupGameState`: it contains the board, active player, phase, move number, and
captured pieces grouped by their original color, without carrying setup
inventory into gameplay.

The move number counts completed Red/Black turns. It starts at 1, remains 1
after Red moves, and increments after Black moves. Move validation reuses the
pseudo-legal movement engine, switches turns, and records captured pieces with
their original IDs, types, and colors. It rejects King captures.

Movement remains pseudo-legal: check detection, king safety, checkmate,
stalemate, promotion, and draws are not implemented. Moves that expose the
moving player's King are not filtered.

The Elephant moves one adjoining diagonal square or advances one to five
squares forward along its file. Forward movement stops at the first occupied
square; it may capture that square only when occupied by an opponent. The
direction is based on the established Red-perspective coordinates. This rule
follows the Maung Maung Lwin rulebook used as the project's rules baseline.
