import { describe, expect, it } from "vitest";
import { createEmptyBoard, placePiece } from "./board";
import { getLegalMoves, getGameStatus, hasAnyLegalMove } from "./legalMoves";
import {
  getPseudoLegalMoves,
  isKingInCheck,
} from "./movement";
import type {
  Board,
  Piece,
  PieceType,
  PlayerColor,
  Square,
} from "../types/game";

interface Placement {
  type: PieceType;
  color: PlayerColor;
  square: Square;
}

let nextTestPieceId = 1;

function createPiece(type: PieceType, color: PlayerColor): Piece {
  const id = `legal-test-${nextTestPieceId}`;
  nextTestPieceId += 1;

  switch (type) {
    case "king":
      return { id, type, color };
    case "general":
      return { id, type, color };
    case "rook":
      return { id, type, color };
    case "elephant":
      return { id, type, color };
    case "knight":
      return { id, type, color };
    case "pawn":
      return { id, type, color };
  }
}

function createBoard(...placements: Placement[]): Board {
  let board = createEmptyBoard();
  for (const placement of placements) {
    board = placePiece(
      board,
      placement.square,
      createPiece(placement.type, placement.color),
    );
  }
  return board;
}

function hasMove(
  moves: readonly { from: Square; to: Square }[],
  from: Square,
  to: Square,
): boolean {
  return moves.some((move) => move.from === from && move.to === to);
}

describe("legal move generation", () => {
  it("returns fresh legal moves for both colors without mutating the board", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "a1" },
      { type: "king", color: "black", square: "h8" },
      { type: "pawn", color: "red", square: "d4" },
      { type: "pawn", color: "black", square: "e5" },
      { type: "rook", color: "red", square: "b2" },
    );
    const snapshot = JSON.stringify(board);
    const redMoves = getLegalMoves(board, "red");
    const blackMoves = getLegalMoves(board, "black");

    expect(redMoves.length).toBeGreaterThan(2);
    expect(hasMove(redMoves, "d4", "d5")).toBe(true);
    expect(hasMove(redMoves, "d4", "e5")).toBe(true);
    expect(hasMove(redMoves, "d4", "d6")).toBe(false);
    expect(hasMove(blackMoves, "e5", "e4")).toBe(true);
    expect(hasMove(blackMoves, "e5", "d4")).toBe(true);
    expect(hasAnyLegalMove(board, "red")).toBe(true);
    expect(getGameStatus(board, "red")).toEqual({ status: "playing" });
    expect(getGameStatus(board, "black")).toEqual({ status: "playing" });

    redMoves[0].from = "h8";
    redMoves.push({ from: "h8", to: "h7" });
    expect(getLegalMoves(board, "red")).not.toEqual(redMoves);
    expect(JSON.stringify(board)).toBe(snapshot);
  });

  it("filters pinned-piece moves that expose the moving player's King", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "e1" },
      { type: "rook", color: "red", square: "e2" },
      { type: "rook", color: "black", square: "e8" },
      { type: "king", color: "black", square: "h8" },
    );
    const redRook = board[6][4];
    if (redRook === null) {
      throw new Error("Expected the pinned Red Rook on e2");
    }

    expect(getPseudoLegalMoves(board, redRook, "e2")).toContain("d2");
    expect(hasMove(getLegalMoves(board, "red"), "e2", "d2")).toBe(false);
    expect(hasAnyLegalMove(board, "red")).toBe(true);
  });

  it("does not allow a King to move onto an attacked square", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "a1" },
      { type: "king", color: "black", square: "h8" },
      { type: "rook", color: "black", square: "c2" },
    );
    const redKing = board[7][0];
    if (redKing === null) {
      throw new Error("Expected the Red King on a1");
    }

    expect(getPseudoLegalMoves(board, redKing, "a1")).toContain("a2");
    expect(hasMove(getLegalMoves(board, "red"), "a1", "a2")).toBe(false);
    expect(hasMove(getLegalMoves(board, "red"), "a1", "b1")).toBe(true);
  });

  it("requires a checked player to resolve check and reports check distinctly", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "e1" },
      { type: "rook", color: "red", square: "a1" },
      { type: "rook", color: "black", square: "e8" },
      { type: "king", color: "black", square: "h8" },
    );
    const redRook = board[7][0];
    if (redRook === null) {
      throw new Error("Expected the Red Rook on a1");
    }

    expect(isKingInCheck(board, "red")).toBe(true);
    expect(getPseudoLegalMoves(board, redRook, "a1")).toContain("a2");
    expect(hasMove(getLegalMoves(board, "red"), "a1", "a2")).toBe(false);
    expect(hasMove(getLegalMoves(board, "red"), "e1", "d1")).toBe(true);
    expect(getGameStatus(board, "red")).toEqual({ status: "check" });
  });

  it("includes captures and blocks that resolve check", () => {
    const captureBoard = createBoard(
      { type: "king", color: "black", square: "a8" },
      { type: "rook", color: "black", square: "b1" },
      { type: "rook", color: "red", square: "a1" },
      { type: "king", color: "red", square: "h4" },
    );
    const blockBoard = createBoard(
      { type: "king", color: "black", square: "a8" },
      { type: "rook", color: "black", square: "b4" },
      { type: "rook", color: "red", square: "a1" },
      { type: "king", color: "red", square: "h7" },
    );

    expect(getGameStatus(captureBoard, "black")).toEqual({
      status: "check",
    });
    expect(hasMove(getLegalMoves(captureBoard, "black"), "b1", "a1")).toBe(
      true,
    );
    expect(getGameStatus(blockBoard, "black")).toEqual({ status: "check" });
    expect(hasMove(getLegalMoves(blockBoard, "black"), "b4", "a4")).toBe(
      true,
    );
  });

  it("detects checkmate but not when the King can escape", () => {
    const checkmate = createBoard(
      { type: "king", color: "black", square: "a8" },
      { type: "king", color: "red", square: "c7" },
      { type: "general", color: "red", square: "b6" },
      { type: "rook", color: "red", square: "a1" },
      { type: "rook", color: "red", square: "b1" },
    );
    const escape = createBoard(
      { type: "king", color: "black", square: "a8" },
      { type: "king", color: "red", square: "h1" },
      { type: "rook", color: "red", square: "a1" },
    );

    expect(isKingInCheck(checkmate, "black")).toBe(true);
    expect(getLegalMoves(checkmate, "black")).toEqual([]);
    expect(getGameStatus(checkmate, "black")).toEqual({
      status: "checkmate",
      winner: "red",
    });
    expect(getGameStatus(escape, "black")).toEqual({ status: "check" });
    expect(hasMove(getLegalMoves(escape, "black"), "a8", "b8")).toBe(true);
  });

  it("detects stalemate and does not report it when any legal move exists", () => {
    const stalemate = createBoard(
      { type: "king", color: "black", square: "a8" },
      { type: "king", color: "red", square: "c7" },
      { type: "general", color: "red", square: "b6" },
      { type: "rook", color: "red", square: "b1" },
    );
    const hasMoveBoard = createBoard(
      { type: "king", color: "black", square: "a8" },
      { type: "king", color: "red", square: "h1" },
      { type: "rook", color: "red", square: "a1" },
    );

    expect(isKingInCheck(stalemate, "black")).toBe(false);
    expect(getLegalMoves(stalemate, "black")).toEqual([]);
    expect(hasAnyLegalMove(stalemate, "black")).toBe(false);
    expect(getGameStatus(stalemate, "black")).toEqual({
      status: "stalemate",
      winner: null,
    });
    expect(hasAnyLegalMove(hasMoveBoard, "black")).toBe(true);
    expect(getGameStatus(hasMoveBoard, "black")).toEqual({ status: "check" });
  });

  it("rejects malformed boards and invalid players through the safe boundary", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "a1" },
      { type: "king", color: "black", square: "h8" },
    );
    const malformed = createEmptyBoard();
    (malformed[0] as unknown[])[0] = undefined;

    expect(() => getLegalMoves(malformed, "red")).toThrow(TypeError);
    expect(() => hasAnyLegalMove(board, "blue" as PlayerColor)).toThrow(
      TypeError,
    );
    expect(() => getGameStatus(board, "red")).not.toThrow();
  });
});
