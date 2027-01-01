import { useState } from "react";
import { fromSquare } from "./engine/coordinates";
import {
  createInitialSetupState,
  getAvailableSetupPieces,
  validatePlayerSetup,
} from "./engine/setup";
import type { Piece, PlayerColor, SetupGameState } from "./types/game";
import { Board } from "./components/Board";
import { SetupPanel } from "./components/SetupPanel";
import { SetupProgress } from "./components/SetupProgress";
import {
  createInitialSetupUiState,
  reduceSetupInteraction,
  type SetupInteractionAction,
  type SetupUiState,
} from "./ui/setupController";

export default function App() {
  const [gameState, setGameState] = useState<SetupGameState>(
    createInitialSetupState,
  );
  const [uiState, setUiState] = useState<SetupUiState>(
    createInitialSetupUiState,
  );
  const currentPlayer: PlayerColor | null =
    gameState.phase === "setup" ? gameState.setup.currentPlayer : null;
  const availablePieces = currentPlayer
    ? getAvailableSetupPieces(gameState, currentPlayer)
    : [];
  const validationError = currentPlayer
    ? validatePlayerSetup(gameState, currentPlayer)
    : null;
  const selectedSquarePiece: Piece | null = uiState.selectedSquare
    ? (() => {
        const { row, col } = fromSquare(uiState.selectedSquare);
        return gameState.board[row][col];
      })()
    : null;

  function dispatch(action: SetupInteractionAction) {
    const next = reduceSetupInteraction(gameState, uiState, action);
    setGameState(next.gameState);
    setUiState(next.uiState);
  }

  return (
    <main className="app-shell">
      <header className="site-header">
        <div className="brand-seal" aria-hidden="true">
          <span>SY</span>
        </div>
        <p className="eyebrow">မြန်မာ့ရိုးရာစစ်တုရင်</p>
        <h1>Sit Thu Yin</h1>
        <p className="subtitle">Myanmar Traditional Chess</p>
        <p className="header-note">
          A quiet table for arranging the pieces before play.
        </p>
      </header>

      <div className="game-layout">
        <section className="board-card" aria-label="Game board">
          <div className="board-card-heading">
            <div>
              <p className="section-kicker">The board</p>
              <h2>Arrange the field</h2>
            </div>
            <span className="phase-badge">
              {gameState.phase === "setup" ? "Setup" : "Ready to play"}
            </span>
          </div>
          <Board
            board={gameState.board}
            selectedSquare={uiState.selectedSquare}
            hasSelectedInventoryPiece={uiState.selectedPieceId !== null}
            onSquareClick={(square) =>
              dispatch({ type: "select-square", square })
            }
          />
          <p className="board-guidance">
            Pawns are already in their fixed formation. Choose a piece, then
            choose an empty square; highlighted squares are candidates, and
            the setup rules are checked by the game engine.
          </p>
        </section>

        <aside className="setup-column" aria-label="Setup controls">
          <SetupProgress
            activePlayer={currentPlayer}
            confirmed={gameState.setup.confirmed}
          />
          <SetupPanel
            activePlayer={currentPlayer}
            phase={gameState.phase}
            availablePieces={availablePieces}
            arrangeablePieceCount={
              currentPlayer
                ? gameState.inventory[currentPlayer].filter(
                    (piece) => piece.type !== "pawn",
                  ).length
                : 0
            }
            selectedPieceId={uiState.selectedPieceId}
            selectedSquarePiece={selectedSquarePiece}
            canConfirm={validationError === null && currentPlayer !== null}
            validationMessage={validationError?.message ?? null}
            feedback={uiState.feedback}
            onSelectPiece={(pieceId) =>
              dispatch({ type: "select-inventory-piece", pieceId })
            }
            onRemoveSelected={() => dispatch({ type: "remove-selected" })}
            onConfirm={() => dispatch({ type: "confirm" })}
            onReset={() => dispatch({ type: "reset" })}
          />
        </aside>
      </div>

      <footer className="footer-note">
        <span>Original stylized artwork — not a historical reference.</span>
        <span>Local setup only · No moves are made in this milestone.</span>
      </footer>
    </main>
  );
}
