import { describe, expect, it } from "vitest";
import {
  cloneBoard,
  createEmptyBoard,
  placePiece,
  removePiece,
} from "./board";
import { createInitialGameState } from "./game";
import { createPieceInventory } from "./pieces";
import type { PieceType, PlayerColor } from "../types/game";

const expectedCounts: Record<PieceType, number> = {
  king: 1,
  general: 1,
  rook: 2,
  elephant: 2,
  knight: 2,
  pawn: 8,
};

describe("piece inventory", () => {
  it.each(["red", "black"] as const)(
    "creates the correct inventory for %s",
    (color: PlayerColor) => {
      const inventory = createPieceInventory(color);

      expect(inventory).toHaveLength(16);
      expect(inventory.every((piece) => piece.color === color)).toBe(true);
      expect(new Set(inventory.map((piece) => piece.id)).size).toBe(16);

      for (const [type, count] of Object.entries(expectedCounts)) {
        expect(inventory.filter((piece) => piece.type === type)).toHaveLength(
          count,
        );
      }
    },
  );

  it("generates unique IDs across both player inventories", () => {
    const red = createPieceInventory("red");
    const black = createPieceInventory("black");
    const ids = [...red, ...black].map((piece) => piece.id);

    expect(new Set(ids).size).toBe(32);
  });
});

describe("board model", () => {
  it("creates an empty 8 by 8 board", () => {
    const board = createEmptyBoard();

    expect(board).toHaveLength(8);
    expect(board.every((rank) => rank.length === 8)).toBe(true);
    expect(board.flat().every((square) => square === null)).toBe(true);
  });

  it("places and removes a piece without changing the source board", () => {
    const board = createEmptyBoard();
    const [piece] = createPieceInventory("red");
    const placedBoard = placePiece(board, "a1", piece);
    const removedBoard = removePiece(placedBoard, "a1");

    expect(board[7][0]).toBeNull();
    expect(placedBoard[7][0]).toEqual(piece);
    expect(removedBoard[7][0]).toBeNull();
    expect(placedBoard[7][0]).toEqual(piece);
  });

  it("rejects placement on an occupied square and duplicate piece IDs", () => {
    const board = createEmptyBoard();
    const [piece] = createPieceInventory("red");
    const placedBoard = placePiece(board, "a1", piece);

    expect(() => placePiece(placedBoard, "a1", piece)).toThrow(/occupied/);
    expect(() => placePiece(placedBoard, "b1", piece)).toThrow(/already on the board/);
  });

  it("clones board rows and pieces independently", () => {
    const [piece] = createPieceInventory("black");
    const board = placePiece(createEmptyBoard(), "h8", piece);
    const clone = cloneBoard(board);

    expect(clone).not.toBe(board);
    expect(clone[0]).not.toBe(board[0]);
    expect(clone[0][7]).not.toBe(board[0][7]);
    clone[0][7] = null;
    expect(board[0][7]).toEqual(piece);
  });
});

describe("initial game state", () => {
  it("starts in setup with an empty board and both inventories", () => {
    const state = createInitialGameState();

    expect(state.board.flat().every((square) => square === null)).toBe(true);
    expect(state.activePlayer).toBe("red");
    expect(state.phase).toBe("setup");
    expect(state.moveNumber).toBe(1);
    expect(state.inventory.red).toHaveLength(16);
    expect(state.inventory.black).toHaveLength(16);
  });
});
