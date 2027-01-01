
import { createEmptyBoard } from "./engine/board";
import { toSquare } from "./engine/coordinates";
import { PIECE_INVENTORY } from "./types/game";

export default function App() {
  const board = createEmptyBoard();

  return (
    <main className="app-shell">
      <header className="site-header">
        <p className="eyebrow">မြန်မာ့ရိုးရာစစ်တုရင်</p>
        <h1>Sit Thu Yin</h1>
        <p className="subtitle">Myanmar Traditional Chess</p>
      </header>

      <section className="intro-panel">
        <h2>Project foundation</h2>
        <p>
          The game model is being built first. The board contains 64 squares;
          piece setup and legal movement will be added in later milestones.
        </p>
        <div className="status-row">
          <span>Board: {board.length} × {board.length}</span>
          <span>Pieces per side: {PIECE_INVENTORY.length}</span>
          <span>Milestone: 1</span>
        </div>
      </section>

      <section className="board-preview" aria-label="Empty 8 by 8 board preview">
        {board.flatMap((rank, row) =>
          rank.map((_, col) => {
            const square = toSquare(row, col);

            return (
              <div
                className={`square ${(row + col) % 2 === 0 ? "light" : "dark"}`}
                key={square}
                aria-label={square}
              />
            );
          }),
        )}
        <div className="diagonal diagonal-a" />
        <div className="diagonal diagonal-b" />
      </section>

      <p className="footer-note">
        Foundation only — the diagonal lines are visual board markings, not
        movement rules for every piece.
      </p>
    </main>
  );
}
