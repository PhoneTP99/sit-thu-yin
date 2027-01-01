import { describe, expect, it } from "vitest";
import { cloneBoard, createEmptyBoard, placePiece } from "./board";
import {
  getAttackedSquares,
  isKingInCheck,
  isSquareAttacked,
} from "./movement";
import { fromSquare, toSquare } from "./coordinates";
import { isPiece } from "./pieces";
import type {
  Board,
  Piece,
  PieceType,
  PlayerColor,
  Square,
} from "../types/game";

interface PiecePlacement {
  type: PieceType;
  color: PlayerColor;
  square: Square;
}

let nextTestPieceId = 1;

function createTestPiece(type: PieceType, color: PlayerColor): Piece {
  const id = `attack-test-${nextTestPieceId}`;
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

function createBoard(...placements: PiecePlacement[]): Board {
  let board = createEmptyBoard();
  for (const { type, color, square } of placements) {
    board = placePiece(board, square, createTestPiece(type, color));
  }
  return board;
}

function boardWithPieceAt(square: Square, piece: unknown): Board {
  const board = createBoard(
    { type: "king", color: "red", square: "a1" },
    { type: "king", color: "black", square: "h8" },
  );
  const { row, col } = fromSquare(square);
  (board[row] as unknown[])[col] = piece;
  return board;
}

function expectAttackQueriesToReject(board: Board): void {
  expect(() => getAttackedSquares(board, "red")).toThrow(TypeError);
  expect(() => isSquareAttacked(board, "h8", "red")).toThrow(TypeError);
  expect(() => isKingInCheck(board, "black")).toThrow(TypeError);
}

describe("attack generation", () => {
  it("preserves ordinary engine-created pieces in validated board snapshots", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "a1" },
      { type: "king", color: "black", square: "h8" },
      { type: "rook", color: "red", square: "d8" },
    );
    const { row, col } = fromSquare("d8");
    const copiedBoard = cloneBoard(board);
    const copiedPiece = copiedBoard[row][col];
    if (copiedPiece === null) {
      throw new Error("Expected the Red Rook on d8");
    }

    expect(copiedPiece).toEqual(board[row][col]);
    expect(copiedPiece).not.toBe(board[row][col]);
    expect(isPiece(copiedPiece)).toBe(true);
    expect(Object.getPrototypeOf(copiedPiece)).toBe(Object.prototype);
    expect(isSquareAttacked(copiedBoard, "h8", "red")).toBe(true);
    expect(isKingInCheck(copiedBoard, "black")).toBe(true);
  });

  it("rejects changing color and type getters without invoking them", () => {
    let colorGetterCalls = 0;
    const colorGetterPiece = {
      id: "changing-color",
      type: "rook",
      get color() {
        colorGetterCalls += 1;
        return colorGetterCalls === 1 ? "red" : "black";
      },
    };
    let typeGetterCalls = 0;
    const typeGetterPiece = {
      id: "changing-type",
      color: "red",
      get type() {
        typeGetterCalls += 1;
        return typeGetterCalls === 1 ? "rook" : "pawn";
      },
    };

    expectAttackQueriesToReject(boardWithPieceAt("d8", colorGetterPiece));
    expect(colorGetterCalls).toBe(0);
    expectAttackQueriesToReject(boardWithPieceAt("d8", typeGetterPiece));
    expect(typeGetterCalls).toBe(0);
  });

  it("rejects an accessor-backed ID without invoking its getter", () => {
    let getterCalls = 0;
    const piece = {
      type: "rook",
      color: "red",
      get id() {
        getterCalls += 1;
        return "changing-id";
      },
    };

    expectAttackQueriesToReject(boardWithPieceAt("d8", piece));
    expect(getterCalls).toBe(0);
    expect(() =>
      placePiece(createEmptyBoard(), "d8", piece as unknown as Piece),
    ).toThrow(TypeError);
    expect(getterCalls).toBe(0);
  });

  it("rejects inherited piece fields and unexpected prototypes", () => {
    let inheritedGetterCalls = 0;
    const inheritedColorPrototype = Object.create(Object.prototype, {
      color: {
        get() {
          inheritedGetterCalls += 1;
          return "red";
        },
      },
    });
    const inheritedColor = Object.assign(Object.create(inheritedColorPrototype), {
      id: "inherited-color",
      type: "rook",
    });
    const inheritedType = Object.assign(Object.create({ type: "rook" }), {
      id: "inherited-type",
      color: "red",
    });
    const customPrototype = Object.assign(Object.create({ marker: true }), {
      id: "custom-prototype",
      type: "rook",
      color: "red",
    });

    for (const piece of [inheritedColor, inheritedType, customPrototype]) {
      expectAttackQueriesToReject(boardWithPieceAt("d8", piece));
      expect(() => isPiece(piece)).not.toThrow();
      expect(isPiece(piece)).toBe(false);
    }
    expect(inheritedGetterCalls).toBe(0);
  });

  it("rejects missing fields and malformed property descriptors", () => {
    const missingColor = { id: "missing-color", type: "rook" };
    const nonEnumerableColor = { id: "hidden-color", type: "rook" } as {
      id: string;
      type: string;
      color?: string;
    };
    let setterCalls = 0;
    const setterColor = {
      id: "setter-color",
      type: "rook",
    } as {
      id: string;
      type: string;
      color?: string;
    };
    const extraProperty = {
      id: "extra-property",
      type: "rook",
      color: "red",
      extra: true,
    };
    Object.defineProperty(nonEnumerableColor, "color", {
      value: "red",
      enumerable: false,
    });
    Object.defineProperty(setterColor, "color", {
      set() {
        setterCalls += 1;
      },
      enumerable: true,
    });

    expectAttackQueriesToReject(boardWithPieceAt("d8", missingColor));
    expectAttackQueriesToReject(boardWithPieceAt("d8", nonEnumerableColor));
    expectAttackQueriesToReject(boardWithPieceAt("d8", setterColor));
    expectAttackQueriesToReject(boardWithPieceAt("d8", extraProperty));
    expect(setterCalls).toBe(0);
  });

  it("rejects accessor-backed board rows and slots without invoking getters", () => {
    let rowGetterCalls = 0;
    const rowAccessorBoard = createEmptyBoard();
    Object.defineProperty(rowAccessorBoard, "0", {
      get() {
        rowGetterCalls += 1;
        return createEmptyBoard()[0];
      },
      enumerable: true,
      configurable: true,
    });

    let slotGetterCalls = 0;
    const slotAccessorBoard = createEmptyBoard();
    Object.defineProperty(slotAccessorBoard[0], "0", {
      get() {
        slotGetterCalls += 1;
        return null;
      },
      enumerable: true,
      configurable: true,
    });

    expectAttackQueriesToReject(rowAccessorBoard);
    expectAttackQueriesToReject(slotAccessorBoard);
    expect(rowGetterCalls).toBe(0);
    expect(slotGetterCalls).toBe(0);
  });

  it("rejects board and rank Proxy traps that throw", () => {
    const boardTarget = createEmptyBoard();
    const throwingBoard = new Proxy(boardTarget, {
      ownKeys() {
        throw new Error("hostile board ownKeys trap");
      },
    });

    const rankTarget = createEmptyBoard()[0];
    const throwingRank = new Proxy(rankTarget, {
      getOwnPropertyDescriptor(target, key) {
        if (key === "0") {
          throw new Error("hostile rank descriptor trap");
        }
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
    });
    const rankProxyBoard = createEmptyBoard();
    rankProxyBoard[0] = throwingRank;

    expectAttackQueriesToReject(throwingBoard);
    expectAttackQueriesToReject(rankProxyBoard);
    expect(boardTarget.every((rank) => rank.every((square) => square === null)))
      .toBe(true);
    expect(rankTarget.every((square) => square === null)).toBe(true);
  });

  it("keeps attacks inside the board at every edge", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "a1" },
      { type: "pawn", color: "red", square: "a8" },
      { type: "knight", color: "black", square: "h8" },
      { type: "pawn", color: "black", square: "h1" },
    );

    const redAttacks = getAttackedSquares(board, "red");
    const blackAttacks = getAttackedSquares(board, "black");
    expect(redAttacks).toHaveLength(3);
    expect(redAttacks).toEqual(expect.arrayContaining(["a2", "b1", "b2"]));
    expect(blackAttacks).toHaveLength(2);
    expect(blackAttacks).toEqual(expect.arrayContaining(["f7", "g6"]));
  });

  it("generates King and General attacks independent of occupancy", () => {
    const kingBoard = createBoard(
      { type: "king", color: "red", square: "d4" },
      { type: "pawn", color: "red", square: "e4" },
    );
    expect(getAttackedSquares(kingBoard, "red")).toEqual(
      expect.arrayContaining([
        "c3",
        "c4",
        "c5",
        "d3",
        "d5",
        "e3",
        "e4",
        "e5",
      ]),
    );
    expect(isSquareAttacked(kingBoard, "e4", "red")).toBe(true);

    const generalBoard = createBoard({
      type: "general",
      color: "black",
      square: "d4",
    });
    const generalAttacks = getAttackedSquares(generalBoard, "black");
    expect(generalAttacks).toHaveLength(4);
    expect(generalAttacks).toEqual(
      expect.arrayContaining(["c3", "c5", "e3", "e5"]),
    );
    expect(generalAttacks).not.toContain("d4");
    expect(generalAttacks).not.toContain("d5");
  });

  it("includes the first Rook blocker whether friendly or opposing", () => {
    const board = createBoard(
      { type: "rook", color: "red", square: "d4" },
      { type: "pawn", color: "red", square: "d6" },
      { type: "knight", color: "black", square: "f4" },
    );
    const attacks = getAttackedSquares(board, "red");

    expect(attacks).toContain("d5");
    expect(attacks).toContain("d6");
    expect(attacks).not.toContain("d7");
    expect(attacks).toContain("e4");
    expect(attacks).toContain("f4");
    expect(attacks).not.toContain("g4");
    expect(isSquareAttacked(board, "d6", "red")).toBe(true);
    expect(isSquareAttacked(board, "f4", "red")).toBe(true);
  });

  it.each([
    {
      color: "red",
      origin: "d1",
      forward: ["d2", "d3", "d4", "d5", "d6"],
      beyond: "d7",
      diagonals: ["c2", "e2"],
      backward: "d8",
    },
    {
      color: "black",
      origin: "d8",
      forward: ["d7", "d6", "d5", "d4", "d3"],
      beyond: "d2",
      diagonals: ["c7", "e7"],
      backward: "d1",
    },
  ] as const)(
    "uses the $color Elephant direction and five-square attack limit",
    ({ color, origin, forward, beyond, diagonals, backward }) => {
      const board = createBoard({
        type: "elephant",
        color,
        square: origin,
      });
      const attacks = getAttackedSquares(board, color);

      expect(attacks).toEqual(
        expect.arrayContaining([...forward, ...diagonals]),
      );
      expect(attacks).not.toContain(beyond);
      expect(attacks).not.toContain(backward);
    },
  );

  const elephantBlockerCases = (["red", "black"] as const).flatMap(
    (color) =>
      ([1, 4, 5] as const).flatMap((distance) =>
        (["friendly", "opposing"] as const).map((relation) => {
          const origin: Square = color === "red" ? "d1" : "d8";
          const { row, col } = fromSquare(origin);
          const rowOffset = color === "red" ? -1 : 1;
          const squareAtDistance = (steps: number): Square =>
            toSquare(row + rowOffset * steps, col);

          return {
            color,
            origin,
            distance,
            relation,
            blocker: squareAtDistance(distance),
            before: Array.from({ length: distance }, (_, index) =>
              squareAtDistance(index + 1),
            ),
            beyond: Array.from({ length: 6 - distance }, (_, index) =>
              squareAtDistance(distance + index + 1),
            ),
          };
        }),
      ),
  );

  it.each(elephantBlockerCases)(
    "includes the $relation blocker at distance $distance for the $color Elephant, then stops",
    ({ color, origin, relation, blocker, before, beyond }) => {
      const blockerColor =
        relation === "friendly"
          ? color
          : color === "red"
            ? "black"
            : "red";
      const board = createBoard(
        { type: "elephant", color, square: origin },
        { type: "pawn", color: blockerColor, square: blocker },
      );
      const attacks = getAttackedSquares(board, color);

      for (const square of before) {
        expect(attacks).toContain(square);
      }
      expect(attacks).toContain(blocker);
      for (const square of beyond) {
        expect(attacks).not.toContain(square);
      }
    },
  );

  it("generates all Knight jumps regardless of intervening pieces", () => {
    const board = createBoard(
      { type: "knight", color: "red", square: "d4" },
      { type: "pawn", color: "red", square: "d5" },
      { type: "pawn", color: "black", square: "e4" },
    );
    const attacks = getAttackedSquares(board, "red");

    expect(attacks).toHaveLength(8);
    expect(attacks).toEqual(
      expect.arrayContaining([
        "b3",
        "b5",
        "c2",
        "c6",
        "e2",
        "e6",
        "f3",
        "f5",
      ]),
    );
  });

  it("generates diagonal Pawn attacks on empty and friendly-occupied squares only", () => {
    const redBoard = createBoard(
      { type: "pawn", color: "red", square: "d4" },
      { type: "pawn", color: "red", square: "c5" },
    );
    expect(getAttackedSquares(redBoard, "red")).toEqual([
      "b6",
      "d6",
      "c5",
      "e5",
    ]);
    expect(isSquareAttacked(redBoard, "e5", "red")).toBe(true);
    expect(isSquareAttacked(redBoard, "d5", "red")).toBe(false);

    const blackBoard = createBoard({
      type: "pawn",
      color: "black",
      square: "d4",
    });
    expect(getAttackedSquares(blackBoard, "black")).toEqual(["c3", "e3"]);
    expect(isSquareAttacked(blackBoard, "d3", "black")).toBe(false);
  });

  it("combines multiple attackers without duplicates and preserves the board", () => {
    const board = createBoard(
      { type: "pawn", color: "red", square: "c4" },
      { type: "pawn", color: "red", square: "e4" },
    );
    const original = JSON.stringify(board);
    const attacks = getAttackedSquares(board, "red");

    expect(attacks.filter((square) => square === "d5")).toHaveLength(1);
    expect(new Set(attacks).size).toBe(attacks.length);
    expect(JSON.stringify(board)).toBe(original);
    attacks.push("a1");
    expect(getAttackedSquares(board, "red")).not.toContain("a1");
  });

  it("counts attacks from a piece pinned against its own King", () => {
    const board = createBoard(
      { type: "king", color: "black", square: "d8" },
      { type: "rook", color: "black", square: "d4" },
      { type: "rook", color: "red", square: "d1" },
    );

    expect(getAttackedSquares(board, "black")).toContain("e4");
  });
});

describe("check detection", () => {
  it("detects Red and Black Kings in check from opposing Rooks", () => {
    const redInCheck = createBoard(
      { type: "king", color: "red", square: "d4" },
      { type: "rook", color: "black", square: "d8" },
      { type: "king", color: "black", square: "h8" },
    );
    expect(isKingInCheck(redInCheck, "red")).toBe(true);

    const blackInCheck = createBoard(
      { type: "king", color: "black", square: "d5" },
      { type: "rook", color: "red", square: "d1" },
      { type: "king", color: "red", square: "h1" },
    );
    expect(isKingInCheck(blackInCheck, "black")).toBe(true);
  });

  it("detects Pawn checks by diagonal attack, not forward movement", () => {
    const checked = createBoard(
      { type: "king", color: "red", square: "e4" },
      { type: "pawn", color: "black", square: "d5" },
    );
    const safe = createBoard(
      { type: "king", color: "red", square: "d4" },
      { type: "pawn", color: "black", square: "d5" },
    );

    expect(isKingInCheck(checked, "red")).toBe(true);
    expect(isKingInCheck(safe, "red")).toBe(false);
  });

  it("rejects a missing or duplicate King and malformed boards", () => {
    expect(() => isKingInCheck(createEmptyBoard(), "red")).toThrow(TypeError);

    const duplicateKings = createBoard(
      { type: "king", color: "red", square: "a1" },
      { type: "king", color: "red", square: "h1" },
    );
    expect(() => isKingInCheck(duplicateKings, "red")).toThrow(TypeError);

    const malformedBoard = createEmptyBoard();
    (malformedBoard[0] as unknown[])[0] = undefined;
    expect(() => isKingInCheck(malformedBoard, "red")).toThrow(TypeError);
  });

  it("does not mutate the board while detecting check", () => {
    const board = createBoard(
      { type: "king", color: "red", square: "d4" },
      { type: "rook", color: "black", square: "d8" },
    );
    const original = JSON.stringify(board);

    expect(isKingInCheck(board, "red")).toBe(true);
    expect(JSON.stringify(board)).toBe(original);
  });
});
