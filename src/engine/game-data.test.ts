import { describe, expect, it } from "vitest";
import {
  cloneBoard,
  createEmptyBoard,
  placePiece,
  removePiece,
} from "./board";
import { createInitialGameState } from "./game";
import {
  assertValidPieceInventory,
  createPieceInventory,
} from "./pieces";
import type { Board, PieceType, PlayerColor } from "../types/game";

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

  it("generates unique IDs across repeated inventories for the same color", () => {
    const first = createPieceInventory("red");
    const second = createPieceInventory("red");
    const ids = [...first, ...second].map((piece) => piece.id);

    expect(new Set(ids).size).toBe(32);
  });

  it("rejects inventories that do not match their expected color and counts", () => {
    const red = createPieceInventory("red");
    const wrongComposition = [...red];
    wrongComposition[0] = { ...wrongComposition[0], type: "pawn" };
    const duplicateId = [...red];
    duplicateId[0] = red[1];

    expect(() => assertValidPieceInventory(red.slice(1), "red")).toThrow(
      RangeError,
    );
    expect(() =>
      assertValidPieceInventory(wrongComposition, "red"),
    ).toThrow(RangeError);
    expect(() => assertValidPieceInventory(duplicateId, "red")).toThrow(
      TypeError,
    );
    expect(() => assertValidPieceInventory(red, "black")).toThrow(TypeError);
  });
});

describe("board model", () => {
  it("creates an empty 8 by 8 board", () => {
    const board = createEmptyBoard();

    expect(board).toHaveLength(8);
    expect(board.every((rank) => rank.length === 8)).toBe(true);
    expect(board.flat().every((square) => square === null)).toBe(true);
  });

  it("creates independent rows", () => {
    const board = createEmptyBoard();
    const [piece] = createPieceInventory("red");

    expect(board[0]).not.toBe(board[1]);
    board[0][0] = piece;
    expect(board[1][0]).toBeNull();
  });

  it("rejects malformed board shapes in public board operations", () => {
    const malformedBoards: Board[] = [
      null as unknown as Board,
      [],
      Array.from({ length: 8 }, () => Array.from({ length: 7 }, () => null)),
    ];
    const invalidCellBoard = createEmptyBoard();
    const firstRank: unknown[] = invalidCellBoard[0];
    firstRank[0] = undefined;
    malformedBoards.push(invalidCellBoard);

    const [piece] = createPieceInventory("red");

    for (const board of malformedBoards) {
      expect(() => cloneBoard(board)).toThrow(TypeError);
      expect(() => placePiece(board, "a1", piece)).toThrow(TypeError);
      expect(() => removePiece(board, "a1")).toThrow(TypeError);
    }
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

  it("rejects invalid coordinates for placement and removal", () => {
    const board = createEmptyBoard();
    const [piece] = createPieceInventory("red");

    expect(() => placePiece(board, "i9", piece)).toThrow(RangeError);
    expect(() => removePiece(board, "i9")).toThrow(RangeError);
    expect(board.flat().every((square) => square === null)).toBe(true);
  });

  it("removing from an empty square returns an unchanged clone", () => {
    const board = createEmptyBoard();
    const result = removePiece(board, "a1");

    expect(result).not.toBe(board);
    expect(result).toEqual(board);
    expect(result[7]).not.toBe(board[7]);
    expect(board[7][0]).toBeNull();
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
