import {
  type Board,
  type Piece,
  type PlayerColor,
  type Square,
} from "../types/game";
import { cloneBoard } from "./board";
import { fromSquare, isInsideBoard, toSquare } from "./coordinates";
import { isPiece } from "./pieces";

type Offset = readonly [row: number, col: number];

interface MovementContext {
  board: Board;
  piece: Piece;
  origin: { row: number; col: number };
}

const KING_OFFSETS: readonly Offset[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const DIAGONAL_OFFSETS: readonly Offset[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ROOK_OFFSETS: readonly Offset[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const KNIGHT_OFFSETS: readonly Offset[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const ELEPHANT_MAX_FORWARD_DISTANCE = 5;

function prepareMovement(
  board: Board,
  piece: Piece,
  originSquare: Square,
  destinationSquare?: Square,
): MovementContext | null {
  const boardSnapshot = cloneBoard(board);
  if (!isPiece(piece)) {
    throw new TypeError("Cannot generate moves for an invalid piece");
  }

  const origin = fromSquare(originSquare);
  if (destinationSquare !== undefined) {
    fromSquare(destinationSquare);
  }

  const boardPiece = boardSnapshot[origin.row][origin.col];
  if (
    boardPiece === null ||
    boardPiece.id !== piece.id ||
    boardPiece.type !== piece.type ||
    boardPiece.color !== piece.color
  ) {
    return null;
  }

  return { board: boardSnapshot, piece: boardPiece, origin };
}

function canLandOn(
  board: Board,
  piece: Piece,
  row: number,
  col: number,
): boolean {
  if (!isInsideBoard(row, col)) {
    return false;
  }

  const destinationPiece = board[row][col];
  return destinationPiece === null || destinationPiece.color !== piece.color;
}

function appendStepMoves(
  board: Board,
  piece: Piece,
  origin: { row: number; col: number },
  offsets: readonly Offset[],
  destinations: Square[],
): void {
  for (const [rowOffset, colOffset] of offsets) {
    const row = origin.row + rowOffset;
    const col = origin.col + colOffset;
    if (canLandOn(board, piece, row, col)) {
      destinations.push(toSquare(row, col));
    }
  }
}

function appendRookMoves(
  board: Board,
  piece: Piece,
  origin: { row: number; col: number },
  destinations: Square[],
): void {
  for (const [rowOffset, colOffset] of ROOK_OFFSETS) {
    let row = origin.row + rowOffset;
    let col = origin.col + colOffset;

    while (isInsideBoard(row, col)) {
      const destinationPiece = board[row][col];
      if (destinationPiece === null) {
        destinations.push(toSquare(row, col));
      } else {
        if (destinationPiece.color !== piece.color) {
          destinations.push(toSquare(row, col));
        }
        break;
      }

      row += rowOffset;
      col += colOffset;
    }
  }
}

function appendElephantForwardMoves(
  board: Board,
  piece: Piece,
  origin: { row: number; col: number },
  destinations: Square[],
): void {
  const rowOffset = getForwardRowOffset(piece.color);

  for (
    let distance = 1;
    distance <= ELEPHANT_MAX_FORWARD_DISTANCE;
    distance += 1
  ) {
    const row = origin.row + rowOffset * distance;
    const col = origin.col;
    if (!isInsideBoard(row, col)) {
      break;
    }

    const destinationPiece = board[row][col];
    if (destinationPiece === null) {
      destinations.push(toSquare(row, col));
      continue;
    }

    if (destinationPiece.color !== piece.color) {
      destinations.push(toSquare(row, col));
    }
    break;
  }
}

function getForwardRowOffset(color: PlayerColor): number {
  return color === "red" ? -1 : 1;
}

function appendPawnMoves(
  board: Board,
  piece: Piece,
  origin: { row: number; col: number },
  destinations: Square[],
): void {
  const forwardRow = origin.row + getForwardRowOffset(piece.color);
  if (
    isInsideBoard(forwardRow, origin.col) &&
    board[forwardRow][origin.col] === null
  ) {
    destinations.push(toSquare(forwardRow, origin.col));
  }

  for (const colOffset of [-1, 1]) {
    const row = forwardRow;
    const col = origin.col + colOffset;
    if (!isInsideBoard(row, col)) {
      continue;
    }
    const destinationPiece = board[row][col];
    if (destinationPiece !== null && destinationPiece.color !== piece.color) {
      destinations.push(toSquare(row, col));
    }
  }
}

function generateFromContext(context: MovementContext): Square[] {
  const { board, piece, origin } = context;
  const destinations: Square[] = [];

  switch (piece.type) {
    case "king":
      appendStepMoves(board, piece, origin, KING_OFFSETS, destinations);
      break;
    case "general":
      appendStepMoves(board, piece, origin, DIAGONAL_OFFSETS, destinations);
      break;
    case "rook":
      appendRookMoves(board, piece, origin, destinations);
      break;
    case "elephant":
      appendStepMoves(board, piece, origin, DIAGONAL_OFFSETS, destinations);
      appendElephantForwardMoves(board, piece, origin, destinations);
      break;
    case "knight":
      appendStepMoves(board, piece, origin, KNIGHT_OFFSETS, destinations);
      break;
    case "pawn":
      appendPawnMoves(board, piece, origin, destinations);
      break;
  }

  return destinations;
}

/**
 * Returns fresh pseudo-legal destinations for the matching piece on `originSquare`.
 * Invalid boards or pieces throw TypeError; invalid coordinates throw RangeError.
 * An empty or mismatched source square returns an empty list.
 */
export function getPseudoLegalMoves(
  board: Board,
  piece: Piece,
  originSquare: Square,
): Square[] {
  const context = prepareMovement(board, piece, originSquare);
  return context ? generateFromContext(context) : [];
}

/**
 * Checks geometric movement and occupancy only; it does not apply the move
 * or test turn order, check, or king safety.
 */
export function canMovePiece(
  board: Board,
  piece: Piece,
  originSquare: Square,
  destinationSquare: Square,
): boolean {
  const context = prepareMovement(
    board,
    piece,
    originSquare,
    destinationSquare,
  );
  return (
    context !== null &&
    generateFromContext(context).includes(destinationSquare)
  );
}
