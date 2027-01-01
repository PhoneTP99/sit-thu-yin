import type { Piece as GamePiece, PlayerColor, GamePhase } from "../types/game";
import {
  isRemovableSetupPiece,
  type SetupFeedback,
} from "../ui/setupController";
import { PieceInventory } from "./PieceInventory";

interface SetupPanelProps {
  activePlayer: PlayerColor | null;
  phase: GamePhase;
  availablePieces: readonly GamePiece[];
  arrangeablePieceCount: number;
  selectedPieceId: string | null;
  selectedSquarePiece: GamePiece | null;
  canConfirm: boolean;
  validationMessage: string | null;
  feedback: SetupFeedback;
  onSelectPiece: (pieceId: string) => void;
  onRemoveSelected: () => void;
  onConfirm: () => void;
  onReset: () => void;
}

export function SetupPanel({
  activePlayer,
  phase,
  availablePieces,
  arrangeablePieceCount,
  selectedPieceId,
  selectedSquarePiece,
  canConfirm,
  validationMessage,
  feedback,
  onSelectPiece,
  onRemoveSelected,
  onConfirm,
  onReset,
}: SetupPanelProps) {
  const arrangedCount = arrangeablePieceCount - availablePieces.length;
  const arrangementPercent =
    arrangeablePieceCount > 0
      ? (arrangedCount / arrangeablePieceCount) * 100
      : 0;
  const playerName =
    activePlayer === "red" ? "Red" : activePlayer === "black" ? "Black" : null;
  const canRemove = isRemovableSetupPiece(
    selectedSquarePiece,
    activePlayer,
    phase,
  );

  return (
    <section className="setup-card" aria-labelledby="setup-title">
      <div className="card-heading">
        <div>
          <p className="section-kicker">Your side of the table</p>
          <h2 id="setup-title">
            {phase === "playing"
              ? "Setup complete"
              : playerName
                ? `${playerName} arranges`
                : "Setup"}
          </h2>
        </div>
        {phase === "setup" && playerName ? (
          <span className={`player-chip player-chip--${activePlayer}`}>
            {playerName}'s turn
          </span>
        ) : null}
      </div>

      {phase === "setup" ? (
        <>
          <div className="arrangement-summary">
            <div className="arrangement-track" aria-hidden="true">
              <span style={{ width: `${arrangementPercent}%` }} />
            </div>
            <p>
              <strong>
                {arrangedCount} of {arrangeablePieceCount}
              </strong>{" "}
              movable pieces arranged
              <span>{availablePieces.length} left to place</span>
            </p>
          </div>

          <div className="inventory-heading">
            <h3>Available pieces</h3>
            <span>{availablePieces.length}</span>
          </div>
          <PieceInventory
            pieces={availablePieces}
            selectedPieceId={selectedPieceId}
            disabled={activePlayer === null}
            onSelect={onSelectPiece}
          />

          <div className="piece-actions">
            <button
              className="button button--quiet"
              type="button"
              disabled={!canRemove}
              onClick={onRemoveSelected}
            >
              Remove selected piece
            </button>
            {selectedSquarePiece?.type === "pawn" ? (
              <p className="fixed-pawn-note">
                Fixed pawns stay in their opening formation.
              </p>
            ) : null}
          </div>

          <div className="validation-panel" aria-live="polite">
            {canConfirm ? (
              <p className="validation-ready">All required pieces are placed.</p>
            ) : (
              <p>{validationMessage ?? "Complete the setup to confirm."}</p>
            )}
          </div>

          <button
            className="button button--primary"
            type="button"
            disabled={!canConfirm}
            onClick={onConfirm}
          >
            Confirm {playerName ?? "player"} setup
          </button>
        </>
      ) : (
        <div className="completed-panel">
          <span className="completed-mark" aria-hidden="true">
            ✓
          </span>
          <p>Both players have confirmed their arrangements.</p>
          <p className="completed-subtitle">
            Red is first to move when play begins.
          </p>
        </div>
      )}

      <p
        className={`feedback-message feedback-message--${feedback.kind}`}
        role={feedback.kind === "error" ? "alert" : "status"}
        aria-live={feedback.kind === "error" ? "assertive" : "polite"}
      >
        {feedback.text}
      </p>

      <button className="button button--reset" type="button" onClick={onReset}>
        Start a new setup
      </button>
    </section>
  );
}
