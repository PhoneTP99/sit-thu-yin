import {
  type Board,
  type Piece,
  type PlayerColor,
  type Square,
} from "../types/game";
import { cloneBoard } from "./board";
import { fromSquare, isInsideBoard, toSquare } from "./coordinates";
import { copyPiece } from "./pieces";

type Offset = readonly [row: number, col: number];

interface MovementContext {
  board: Board;
  piece: Piece;
  origin: { row: number; col: number };
}

interface BoardPosition {
  row: number;
  col: number;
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
  const pieceSnapshot = copyPiece(piece);
  if (pieceSnapshot === null) {
    throw new TypeError("Cannot generate moves for an invalid piece");
  }

  const origin = fromSquare(originSquare);
  if (destinationSquare !== undefined) {
    fromSquare(destinationSquare);
  }

  const boardPiece = boardSnapshot[origin.row][origin.col];
  if (
    boardPiece === null ||
    boardPiece.id !== pieceSnapshot.id ||
    boardPiece.type !== pieceSnapshot.type ||
    boardPiece.color !== pieceSnapshot.color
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
  origin: BoardPosition,
  offsets: readonly Offset[],
  destinations: Square[],
): void {
  for (const position of getStepPositions(origin, offsets)) {
    if (canLandOn(board, piece, position.row, position.col)) {
      destinations.push(toSquare(position.row, position.col));
    }
  }
}

function getStepPositions(
  origin: BoardPosition,
  offsets: readonly Offset[],
): BoardPosition[] {
  const positions: BoardPosition[] = [];
  for (const [rowOffset, colOffset] of offsets) {
    const row = origin.row + rowOffset;
    const col = origin.col + colOffset;
    if (isInsideBoard(row, col)) {
      positions.push({ row, col });
    }
  }
  return positions;
}

function getRookRayPositions(
  board: Board,
  origin: BoardPosition,
): BoardPosition[] {
  const positions: BoardPosition[] = [];
  for (const [rowOffset, colOffset] of ROOK_OFFSETS) {
    let row = origin.row + rowOffset;
    let col = origin.col + colOffset;

    while (isInsideBoard(row, col)) {
      positions.push({ row, col });
      if (board[row][col] !== null) {
        break;
      }

      row += rowOffset;
      col += colOffset;
    }
  }
  return positions;
}

function appendRookMoves(
  board: Board,
  piece: Piece,
  origin: BoardPosition,
  destinations: Square[],
): void {
  for (const position of getRookRayPositions(board, origin)) {
    if (canLandOn(board, piece, position.row, position.col)) {
      destinations.push(toSquare(position.row, position.col));
    }
  }
}

function getElephantForwardPositions(
  board: Board,
  piece: Piece,
  origin: BoardPosition,
): BoardPosition[] {
  const positions: BoardPosition[] = [];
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

    positions.push({ row, col });
    if (board[row][col] !== null) {
      break;
    }
  }
  return positions;
}

function appendElephantForwardMoves(
  board: Board,
  piece: Piece,
  origin: BoardPosition,
  destinations: Square[],
): void {
  for (const position of getElephantForwardPositions(board, piece, origin)) {
    if (canLandOn(board, piece, position.row, position.col)) {
      destinations.push(toSquare(position.row, position.col));
    }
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

function appendPawnAttackSquares(
  piece: Piece,
  origin: BoardPosition,
  destinations: Square[],
): void {
  const row = origin.row + getForwardRowOffset(piece.color);
  for (const colOffset of [-1, 1]) {
    const col = origin.col + colOffset;
    if (isInsideBoard(row, col)) {
      destinations.push(toSquare(row, col));
    }
  }
}

function appendAttacksFromPiece(
  board: Board,
  piece: Piece,
  origin: BoardPosition,
  destinations: Square[],
): void {
  switch (piece.type) {
    case "king":
      for (const position of getStepPositions(origin, KING_OFFSETS)) {
        destinations.push(toSquare(position.row, position.col));
      }
      break;
    case "general":
      for (const position of getStepPositions(origin, DIAGONAL_OFFSETS)) {
        destinations.push(toSquare(position.row, position.col));
      }
      break;
    case "rook":
      for (const position of getRookRayPositions(board, origin)) {
        destinations.push(toSquare(position.row, position.col));
      }
      break;
    case "elephant":
      for (const position of getStepPositions(origin, DIAGONAL_OFFSETS)) {
        destinations.push(toSquare(position.row, position.col));
      }
      for (const position of getElephantForwardPositions(board, piece, origin)) {
        destinations.push(toSquare(position.row, position.col));
      }
      break;
    case "knight":
      for (const position of getStepPositions(origin, KNIGHT_OFFSETS)) {
        destinations.push(toSquare(position.row, position.col));
      }
      break;
    case "pawn":
      appendPawnAttackSquares(piece, origin, destinations);
      break;
  }
}

function assertPlayerColor(color: unknown): asserts color is PlayerColor {
  if (color !== "red" && color !== "black") {
    throw new TypeError("Attacking color must be red or black");
  }
}

function getAttackedSquaresFromSnapshot(
  board: Board,
  attackingColor: PlayerColor,
): Square[] {
  const attackedSquares = new Set<Square>();
  for (let row = 0; row < board.length; row += 1) {
    for (let col = 0; col < board[row].length; col += 1) {
      const piece = board[row][col];
      if (piece === null || piece.color !== attackingColor) {
        continue;
      }

      const pieceAttacks: Square[] = [];
      appendAttacksFromPiece(board, piece, { row, col }, pieceAttacks);
      for (const square of pieceAttacks) {
        attackedSquares.add(square);
      }
    }
  }
  return [...attackedSquares];
}

/**
 * Returns the unique squares geometrically attacked by a colour.
 * Friendly occupied destinations are included; invalid boards or colours throw.
 */
export function getAttackedSquares(
  board: Board,
  attackingColor: PlayerColor,
): Square[] {
  assertPlayerColor(attackingColor);
  return getAttackedSquaresFromSnapshot(cloneBoard(board), attackingColor);
}

/**
 * Checks attacks regardless of destination occupancy. Invalid coordinates throw
 * RangeError; invalid boards or colours throw TypeError.
 */
export function isSquareAttacked(
  board: Board,
  square: Square,
  attackingColor: PlayerColor,
): boolean {
  const { row, col } = fromSquare(square);
  assertPlayerColor(attackingColor);
  const snapshot = cloneBoard(board);
  return getAttackedSquaresFromSnapshot(snapshot, attackingColor).includes(
    toSquare(row, col),
  );
}

/**
 * Returns whether the specified colour's sole King is attacked.
 * Invalid boards, colours, missing Kings, or duplicate Kings throw TypeError.
 */
export function isKingInCheck(board: Board, color: PlayerColor): boolean {
  assertPlayerColor(color);
  const snapshot = cloneBoard(board);
  let kingSquare: Square | null = null;

  for (let row = 0; row < snapshot.length; row += 1) {
    for (let col = 0; col < snapshot[row].length; col += 1) {
      const piece = snapshot[row][col];
      if (piece?.type !== "king" || piece.color !== color) {
        continue;
      }
      if (kingSquare !== null) {
        throw new TypeError(`Board contains multiple ${color} Kings`);
      }
      kingSquare = toSquare(row, col);
    }
  }

  if (kingSquare === null) {
    throw new TypeError(`Board does not contain a ${color} King`);
  }

  const opponent = color === "red" ? "black" : "red";
  return getAttackedSquaresFromSnapshot(snapshot, opponent).includes(kingSquare);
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
