import type { Piece as GamePiece } from "../types/game";
import { Piece, pieceName } from "./Piece";

interface PieceInventoryProps {
  pieces: readonly GamePiece[];
  selectedPieceId: string | null;
  disabled?: boolean;
  onSelect: (pieceId: string) => void;
}

export function PieceInventory({
  pieces,
  selectedPieceId,
  disabled = false,
  onSelect,
}: PieceInventoryProps) {
  if (pieces.length === 0) {
    return (
      <p className="inventory-empty">
        All movable pieces are arranged. Confirm when the setup is ready.
      </p>
    );
  }

  return (
    <ul className="piece-inventory">
      {pieces.map((piece) => (
        <li key={piece.id}>
          <button
            type="button"
            className={`piece-choice${selectedPieceId === piece.id ? " piece-choice--selected" : ""}`}
            aria-label={`Select ${piece.color} ${pieceName(piece.type)}`}
            aria-pressed={selectedPieceId === piece.id}
            disabled={disabled}
            onClick={() => onSelect(piece.id)}
          >
            <Piece piece={piece} />
            <span className="piece-choice-name">{pieceName(piece.type)}</span>
            <span className="piece-choice-color">
              {piece.color === "red" ? "Red" : "Black"}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
