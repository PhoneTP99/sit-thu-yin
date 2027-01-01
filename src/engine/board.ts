import { BOARD_SIZE, type Board, type Piece, type Square } from "../types/game";
import { fromSquare, toSquare } from "./coordinates";

export function createEmptyBoard(): Board {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );
}

export function listSquares(): string[] {
  const squares: Square[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      squares.push(toSquare(row, col));
    }
  }
  return squares;
}

export function cloneBoard(board: Board): Board {
  return board.map((rank) =>
    rank.map((piece) => (piece === null ? null : { ...piece })),
  );
}

export function placePiece(board: Board, square: Square, piece: Piece): Board {
  const { row, col } = fromSquare(square);

  if (board[row][col] !== null) {
    throw new Error(`Square ${square} is occupied`);
  }

  if (board.some((rank) => rank.some((placed) => placed?.id === piece.id))) {
    throw new Error(`Piece ${piece.id} is already on the board`);
  }

  const nextBoard = cloneBoard(board);
  nextBoard[row][col] = { ...piece };
  return nextBoard;
}

export function removePiece(board: Board, square: Square): Board {
  const { row, col } = fromSquare(square);
  const nextBoard = cloneBoard(board);
  nextBoard[row][col] = null;
  return nextBoard;
}