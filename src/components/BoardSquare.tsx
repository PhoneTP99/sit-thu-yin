import type { Piece as GamePiece, Square } from "../types/game";
import { Piece } from "./Piece";

interface BoardSquareProps {
  square: Square;
  piece: GamePiece | null;
  isLight: boolean;
  isSelected: boolean;
  isDestination: boolean;
  onClick: (square: Square) => void;
}

export function BoardSquare({
  square,
  piece,
  isLight,
  isSelected,
  isDestination,
  onClick,
}: BoardSquareProps) {
  const description = piece
    ? `${piece.color === "red" ? "Red" : "Black"} ${piece.type}`
    : "empty square";
  const classes = [
    "board-square",
    isLight ? "board-square--light" : "board-square--dark",
    piece ? "board-square--occupied" : "",
    isSelected ? "board-square--selected" : "",
    isDestination ? "board-square--destination" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      className={classes}
      type="button"
      data-square={square}
      aria-label={`${square}, ${description}`}
      aria-pressed={isSelected}
      onClick={() => onClick(square)}
    >
      {piece ? <Piece piece={piece} compact /> : null}
    </button>
  );
}
