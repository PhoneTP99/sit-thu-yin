import { describe, expect, it } from "vitest";
import { fromSquare, isInsideBoard, toSquare } from "./coordinates";
import { createEmptyBoard, listSquares } from "./board";

describe("board coordinates", () => {
  it("maps the corners using Red-side algebraic orientation", () => {
    expect(toSquare(7, 0)).toBe("a1");
    expect(toSquare(7, 7)).toBe("h1");
    expect(toSquare(0, 0)).toBe("a8");
    expect(toSquare(0, 7)).toBe("h8");
  });

  it("converts algebraic coordinates back to array positions", () => {
    expect(fromSquare("a1")).toEqual({ row: 7, col: 0 });
    expect(fromSquare("h8")).toEqual({ row: 0, col: 7 });
  });

  it("rejects coordinates outside the board", () => {
    expect(isInsideBoard(-1, 0)).toBe(false);
    expect(isInsideBoard(0, 8)).toBe(false);
    expect(() => fromSquare("i9")).toThrow(RangeError);
  });
});

describe("board model", () => {
  it("creates 64 empty squares", () => {
    const board = createEmptyBoard();
    expect(board).toHaveLength(8);
    expect(board.every((rank) => rank.length === 8)).toBe(true);
    expect(board.flat().every((square) => square === null)).toBe(true);
  });

  it("lists all 64 unique algebraic squares", () => {
    const squares = listSquares();
    expect(squares).toHaveLength(64);
    expect(new Set(squares).size).toBe(64);
    expect(squares).toContain("d4");
  });
});