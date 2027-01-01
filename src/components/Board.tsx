import { toSquare } from "../engine/coordinates";
import type { Board as GameBoard, Square } from "../types/game";
import { BoardSquare } from "./BoardSquare";

interface BoardProps {
  board: GameBoard;
  selectedSquare: Square | null;
  hasSelectedInventoryPiece: boolean;
  onSquareClick: (square: Square) => void;
}

export function Board({
  board,
  selectedSquare,
  hasSelectedInventoryPiece,
  onSquareClick,
}: BoardProps) {
  return (
    <div className="board-coordinate-frame">
      <div className="rank-coordinates" aria-hidden="true">
        {board.map((_, row) => (
          <span key={8 - row}>{8 - row}</span>
        ))}
      </div>
      <div
        className="board-grid"
        role="group"
        aria-label="Sit Thu Yin board; Black at the top, Red at the bottom"
      >
        {board.flatMap((rank, row) =>
          rank.map((piece, col) => {
            const square = toSquare(row, col);
            return (
              <BoardSquare
                key={square}
                square={square}
                piece={piece}
                isLight={(row + col) % 2 === 0}
                isSelected={selectedSquare === square}
                isDestination={hasSelectedInventoryPiece && piece === null}
                onClick={onSquareClick}
              />
            );
          }),
        )}
      </div>
      <div className="file-coordinates" aria-hidden="true">
        {"abcdefgh".split("").map((file) => (
          <span key={file}>{file}</span>
        ))}
      </div>
    </div>
  );
}
