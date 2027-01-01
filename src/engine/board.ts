import { BOARD_SIZE, type Board, type Piece, type Square } from "../types/game";
import { fromSquare, toSquare } from "./coordinates";
import { copyDenseArray } from "./containers";
import { copyPiece } from "./pieces";

function copyBoard(board: unknown): Board {
  const ranks = copyDenseArray(
    board,
    BOARD_SIZE,
    BOARD_SIZE,
    `Board must contain exactly ${BOARD_SIZE} ranks`,
  );
  const pieceIds = new Set<string>();
  const copiedBoard: Board = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const squares = copyDenseArray(
      ranks[row],
      BOARD_SIZE,
      BOARD_SIZE,
      `Board rank ${row} must contain exactly ${BOARD_SIZE} squares`,
    );

    const copiedRank: Board[number] = [];
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = squares[col];
      if (piece === null) {
        copiedRank.push(null);
        continue;
      }
      const copiedPiece = copyPiece(piece);
      if (copiedPiece === null) {
        throw new TypeError(`Invalid piece at ${toSquare(row, col)}`);
      }
      if (pieceIds.has(copiedPiece.id)) {
        throw new TypeError(
          `Board contains duplicate piece ID ${copiedPiece.id}`,
        );
      }
      pieceIds.add(copiedPiece.id);
      copiedRank.push(copiedPiece);
    }
    copiedBoard.push(copiedRank);
  }
  return copiedBoard;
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
  return copyBoard(board);
}

export function placePiece(board: Board, square: Square, piece: Piece): Board {
  const nextBoard = copyBoard(board);
  const copiedPiece = copyPiece(piece);
  if (copiedPiece === null) {
    throw new TypeError("Cannot place an invalid piece");
  }

  const { row, col } = fromSquare(square);

  if (nextBoard[row][col] !== null) {
    throw new Error(`Square ${square} is occupied`);
  }

  if (
    nextBoard.some((rank) =>
      rank.some((placed) => placed?.id === copiedPiece.id),
    )
  ) {
    throw new Error(`Piece ${copiedPiece.id} is already on the board`);
  }

  nextBoard[row][col] = copiedPiece;
  return nextBoard;
}

export function removePiece(board: Board, square: Square): Board {
  const nextBoard = copyBoard(board);
  const { row, col } = fromSquare(square);
  nextBoard[row][col] = null;
  return nextBoard;
}