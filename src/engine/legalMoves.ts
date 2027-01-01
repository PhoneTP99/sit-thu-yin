import type {
  Board,
  GameStatus,
  PlayerColor,
  Square,
} from "../types/game";
import { cloneBoard } from "./board";
import { fromSquare, toSquare } from "./coordinates";
import {
  getPseudoLegalMoves,
  isKingInCheck,
} from "./movement";

export interface LegalMove {
  from: Square;
  to: Square;
}

function assertPlayerColor(color: unknown): asserts color is PlayerColor {
  if (color !== "red" && color !== "black") {
    throw new TypeError("Player color must be red or black");
  }
}

function getOpponent(color: PlayerColor): PlayerColor {
  return color === "red" ? "black" : "red";
}

function* enumerateLegalMoves(
  board: Board,
  color: PlayerColor,
): Generator<LegalMove> {
  isKingInCheck(board, color);
  isKingInCheck(board, getOpponent(color));

  for (let row = 0; row < board.length; row += 1) {
    for (let col = 0; col < board[row].length; col += 1) {
      const piece = board[row][col];
      if (piece === null || piece.color !== color) {
        continue;
      }

      const from = toSquare(row, col);
      for (const to of getPseudoLegalMoves(board, piece, from)) {
        const destination = fromSquare(to);
        if (board[destination.row][destination.col]?.type === "king") {
          continue;
        }

        const candidateBoard = cloneBoard(board);
        const movingPiece = candidateBoard[row][col];
        if (movingPiece === null) {
          continue;
        }
        candidateBoard[row][col] = null;
        candidateBoard[destination.row][destination.col] = movingPiece;

        if (!isKingInCheck(candidateBoard, color)) {
          yield { from, to };
        }
      }
    }
  }
}

function getLegalMoveIterator(
  board: Board,
  color: PlayerColor,
): Generator<LegalMove> {
  assertPlayerColor(color);
  return enumerateLegalMoves(cloneBoard(board), color);
}

/**
 * Returns fresh legal moves after filtering Myanmar pseudo-legal moves through
 * the resulting-board King-safety check.
 */
export function getLegalMoves(
  board: Board,
  color: PlayerColor,
): LegalMove[] {
  return Array.from(getLegalMoveIterator(board, color));
}

export function hasAnyLegalMove(
  board: Board,
  color: PlayerColor,
): boolean {
  return !getLegalMoveIterator(board, color).next().done;
}

/**
 * Classifies the position for the active player. Check is distinct from
 * checkmate; stalemate has no winner.
 */
export function getGameStatus(
  board: Board,
  activePlayer: PlayerColor,
): GameStatus {
  assertPlayerColor(activePlayer);
  const snapshot = cloneBoard(board);
  const inCheck = isKingInCheck(snapshot, activePlayer);
  const hasLegalMove = !enumerateLegalMoves(snapshot, activePlayer).next().done;

  if (hasLegalMove) {
    return { status: inCheck ? "check" : "playing" };
  }
  if (inCheck) {
    return { status: "checkmate", winner: getOpponent(activePlayer) };
  }
  return { status: "stalemate", winner: null };
}
