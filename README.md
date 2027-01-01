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

Milestone 1 establishes the TypeScript domain model, 8x8 board representation,
Red-side algebraic coordinates, and initial unit tests. Piece movement,
starting arrangements, and complete game rules are not implemented yet.
