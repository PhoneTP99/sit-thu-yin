import type { Piece as GamePiece, PieceType } from "../types/game";
import { PieceArtwork } from "./pieces/PieceArtwork";

const PIECE_NAMES: Record<PieceType, string> = {
  king: "King",
  general: "General",
  rook: "Rook",
  elephant: "Elephant",
  knight: "Knight",
  pawn: "Pawn",
};

export function pieceName(type: PieceType): string {
  return PIECE_NAMES[type];
}

interface PieceProps {
  piece: GamePiece;
  compact?: boolean;
}

export function Piece({ piece, compact = false }: PieceProps) {
  const colorName = piece.color === "red" ? "Red" : "Black";

  return (
    <span
      className={`piece-token piece-token--${piece.color}${compact ? " piece-token--compact" : ""}`}
      role="img"
      aria-label={`${pieceName(piece.type)} · ${colorName} piece`}
      title={`${colorName} ${pieceName(piece.type)}`}
      data-piece-id={piece.id}
    >
      <PieceArtwork type={piece.type} />
    </span>
  );
}
