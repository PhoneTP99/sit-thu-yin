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

Milestone 4.3 adds attack queries (`getAttackedSquares`,
`isSquareAttacked`, and `isKingInCheck`) alongside the pseudo-legal movement
API. Attacks follow Sit Thu Yin movement: Pawn attacks are diagonal even onto
empty or friendly-occupied squares, and Rooks and Elephants include the first
occupied square before stopping. Elephant forward attacks are limited to five
squares and follow the piece's colour direction.

`applyMove` reuses pseudo-legal movement validation, simulates each candidate
on a separate board, and rejects moves that leave the moving player's King in
check. This prevents exposed-King moves, handles discovered attacks, and
requires a player in check to resolve it. The attack calculation does not
recursively invoke move validation. Kings cannot move onto attacked squares or
adjacent to the opposing King; capturing an opposing King remains prohibited.

The move number counts completed Red/Black turns: it starts at 1, remains 1
after Red moves, and increments after Black moves. Gameplay captures preserve
the captured piece's original identity.

Movement generation by itself remains pseudo-legal; `applyMove` adds King
safety but does not implement checkmate, stalemate, promotion, draw detection,
castling, en passant, AI, or gameplay UI.

Board ranks, squares, and piece inventories are validated from own data
property descriptors before the engine uses a snapshot. JavaScript Proxy
reflection can execute user traps; the engine converts inspection exceptions
into validation failures, but cannot prevent trap side effects or guarantee
that every Proxy is detected.

The Elephant moves one adjoining diagonal square or advances one to five
squares forward along its file. Forward movement stops at the first occupied
square; it may capture that square only when occupied by an opponent. The
direction is based on the established Red-perspective coordinates. This rule
follows the Maung Maung Lwin rulebook used as the project's rules baseline.
