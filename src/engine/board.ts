import { BOARD_SIZE, type Board, type Piece, type Square } from "../types/game";
import { fromSquare, toSquare } from "./coordinates";
import { isPiece } from "./pieces";

function assertValidBoard(board: unknown): asserts board is Board {
  if (!Array.isArray(board) || board.length !== BOARD_SIZE) {
    throw new TypeError(`Board must contain exactly ${BOARD_SIZE} ranks`);
  }

  const pieceIds = new Set<string>();

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const rank: unknown = board[row];
    if (!Array.isArray(rank) || rank.length !== BOARD_SIZE) {
      throw new TypeError(
        `Board rank ${row} must contain exactly ${BOARD_SIZE} squares`,
      );
    }

    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece: unknown = rank[col];
      if (piece === null) {
        continue;
      }
      if (!isPiece(piece)) {
        throw new TypeError(`Invalid piece at ${toSquare(row, col)}`);
      }
      if (pieceIds.has(piece.id)) {
        throw new TypeError(`Board contains duplicate piece ID ${piece.id}`);
      }
      pieceIds.add(piece.id);
    }
  }
}

function copyBoard(board: Board): Board {
  return board.map((rank) =>
    rank.map((piece) => (piece === null ? null : { ...piece })),
  );
}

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
  assertValidBoard(board);
  return copyBoard(board);
}

export function placePiece(board: Board, square: Square, piece: Piece): Board {
  assertValidBoard(board);
  if (!isPiece(piece)) {
    throw new TypeError("Cannot place an invalid piece");
  }

  const { row, col } = fromSquare(square);

  if (board[row][col] !== null) {
    throw new Error(`Square ${square} is occupied`);
  }

  if (board.some((rank) => rank.some((placed) => placed?.id === piece.id))) {
    throw new Error(`Piece ${piece.id} is already on the board`);
  }

  const nextBoard = copyBoard(board);
  nextBoard[row][col] = { ...piece };
  return nextBoard;
}

export function removePiece(board: Board, square: Square): Board {
  assertValidBoard(board);
  const { row, col } = fromSquare(square);
  const nextBoard = copyBoard(board);
  nextBoard[row][col] = null;
  return nextBoard;
}