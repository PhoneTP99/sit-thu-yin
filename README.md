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

Milestone 4.1 adds pure pseudo-legal destination generation for all six
Myanmar chess piece types. It checks board bounds, occupancy, and sliding paths
without applying moves or implementing turn management, capture transitions,
check, or king safety.

The Elephant moves one adjoining diagonal square or advances one to five
squares forward along its file. Forward movement stops at the first occupied
square; it may capture that square only when occupied by an opponent. The
direction is based on the established Red-perspective coordinates. This rule
follows the Maung Maung Lwin rulebook used as the project's rules baseline.
