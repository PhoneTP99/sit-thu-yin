import { describe, expect, it } from "vitest";
import {
  cloneBoard,
  createEmptyBoard,
  placePiece,
} from "./board";
import { fromSquare } from "./coordinates";
import {
  canMovePiece,
  getPseudoLegalMoves,
} from "./movement";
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

interface Position {
  board: Board;
  pieces: Array<{ piece: Piece; square: Square }>;
}

let nextTestPieceId = 1;

function createTestPiece(type: PieceType, color: PlayerColor): Piece {
  const id = `movement-test-${nextTestPieceId}`;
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

function createPosition(...placements: PiecePlacement[]): Position {
  let board = createEmptyBoard();
  const pieces: Position["pieces"] = [];

  for (const placement of placements) {
    const piece = createTestPiece(placement.type, placement.color);
    board = placePiece(board, placement.square, piece);
    pieces.push({ piece, square: placement.square });
  }

  return { board, pieces };
}

function findPiece(
  pieces: Position["pieces"],
  type: PieceType,
  color: PlayerColor,
  index = 0,
): Piece {
  return pieces.filter(
    ({ piece }) => piece.type === type && piece.color === color,
  )[index].piece;
}

function expectMoves(
  board: Board,
  piece: Piece,
  origin: Square,
  expected: readonly Square[],
): void {
  const actual = getPseudoLegalMoves(board, piece, origin);
  expect(actual).toHaveLength(expected.length);
  expect([...actual].sort()).toEqual([...expected].sort());
}

describe("King movement", () => {
  it("generates all eight adjacent destinations and rejects longer offsets", () => {
    const { board, pieces } = createPosition({
      type: "king",
      color: "red",
      square: "d4",
    });
    const king = findPiece(pieces, "king", "red");

    expectMoves(board, king, "d4", [
      "c3",
      "c4",
      "c5",
      "d3",
      "d5",
      "e3",
      "e4",
      "e5",
    ]);
    expect(canMovePiece(board, king, "d4", "f4")).toBe(false);
  });

  it("keeps destinations in bounds at a corner", () => {
    const { board, pieces } = createPosition({
      type: "king",
      color: "red",
      square: "a1",
    });

    expectMoves(board, findPiece(pieces, "king", "red"), "a1", [
      "a2",
      "b1",
      "b2",
    ]);
  });

  it("rejects friendly destinations and includes opposing destinations", () => {
    const { board, pieces } = createPosition(
      { type: "king", color: "red", square: "d4" },
      { type: "rook", color: "red", square: "e4" },
      { type: "pawn", color: "black", square: "c4" },
    );
    const king = findPiece(pieces, "king", "red");
    const moves = getPseudoLegalMoves(board, king, "d4");

    expect(moves).not.toContain("e4");
    expect(moves).toContain("c4");
    expect(canMovePiece(board, king, "d4", "c4")).toBe(true);
  });
});

describe("General movement", () => {
  it("moves one square on each diagonal and rejects orthogonal movement", () => {
    const { board, pieces } = createPosition({
      type: "general",
      color: "black",
      square: "d4",
    });
    const general = findPiece(pieces, "general", "black");

    expectMoves(board, general, "d4", ["c3", "c5", "e3", "e5"]);
    expect(canMovePiece(board, general, "d4", "d5")).toBe(false);
    expect(canMovePiece(board, general, "d4", "e4")).toBe(false);
    expect(canMovePiece(board, general, "d4", "f6")).toBe(false);
  });

  it("has only the inward diagonal from a corner", () => {
    const { board, pieces } = createPosition({
      type: "general",
      color: "red",
      square: "a1",
    });

    expectMoves(board, findPiece(pieces, "general", "red"), "a1", ["b2"]);
  });

  it("cannot land on a friendly piece and may capture an opponent", () => {
    const { board, pieces } = createPosition(
      { type: "general", color: "red", square: "d4" },
      { type: "pawn", color: "red", square: "c5" },
      { type: "pawn", color: "black", square: "e5" },
    );
    const general = findPiece(pieces, "general", "red");
    const moves = getPseudoLegalMoves(board, general, "d4");

    expect(moves).not.toContain("c5");
    expect(moves).toContain("e5");
  });
});

describe("Rook movement", () => {
  it("slides horizontally and vertically but not diagonally", () => {
    const { board, pieces } = createPosition({
      type: "rook",
      color: "red",
      square: "d4",
    });
    const rook = findPiece(pieces, "rook", "red");

    expectMoves(board, rook, "d4", [
      "a4",
      "b4",
      "c4",
      "d1",
      "d2",
      "d3",
      "d5",
      "d6",
      "d7",
      "d8",
      "e4",
      "f4",
      "g4",
      "h4",
    ]);
    expect(canMovePiece(board, rook, "d4", "e5")).toBe(false);
  });

  it("stops at friendly blockers and may capture only the first opposing blocker", () => {
    const { board, pieces } = createPosition(
      { type: "rook", color: "red", square: "d4" },
      { type: "pawn", color: "red", square: "d6" },
      { type: "knight", color: "black", square: "f4" },
    );
    const rook = findPiece(pieces, "rook", "red");
    const moves = getPseudoLegalMoves(board, rook, "d4");

    expect(moves).toContain("d5");
    expect(moves).not.toContain("d6");
    expect(moves).not.toContain("d7");
    expect(moves).toContain("f4");
    expect(moves).not.toContain("g4");
    expect(moves).not.toContain("h4");
    expect(canMovePiece(board, rook, "d4", "f4")).toBe(true);
    expect(canMovePiece(board, rook, "d4", "g4")).toBe(false);
  });

  it("reaches all four edges from the middle and stays in bounds from a corner", () => {
    const middle = createPosition({
      type: "rook",
      color: "red",
      square: "d4",
    });
    const rook = findPiece(middle.pieces, "rook", "red");

    for (const edge of ["a4", "h4", "d1", "d8"] as const) {
      expect(canMovePiece(middle.board, rook, "d4", edge)).toBe(true);
    }

    const corner = createPosition({
      type: "rook",
      color: "black",
      square: "a1",
    });
    expectMoves(
      corner.board,
      findPiece(corner.pieces, "rook", "black"),
      "a1",
      [
        "a2",
        "a3",
        "a4",
        "a5",
        "a6",
        "a7",
        "a8",
        "b1",
        "c1",
        "d1",
        "e1",
        "f1",
        "g1",
        "h1",
      ],
    );
  });
});

describe("Elephant movement", () => {
  it("moves one square diagonally and one to five squares forward for Red", () => {
    const red = createPosition({
      type: "elephant",
      color: "red",
      square: "d3",
    });
    const elephant = findPiece(red.pieces, "elephant", "red");

    expectMoves(red.board, elephant, "d3", [
      "c2",
      "c4",
      "d4",
      "d5",
      "d6",
      "d7",
      "d8",
      "e2",
      "e4",
    ]);
    expect(canMovePiece(red.board, elephant, "d3", "d8")).toBe(true);
  });

  it("moves one to five squares forward for Black", () => {
    const black = createPosition({
      type: "elephant",
      color: "black",
      square: "d6",
    });
    const elephant = findPiece(black.pieces, "elephant", "black");

    for (const destination of ["d5", "d4", "d3", "d2", "d1"] as const) {
      expect(canMovePiece(black.board, elephant, "d6", destination)).toBe(true);
    }
  });

  it("rejects forward distance six and movement backward for both colours", () => {
    const red = createPosition({
      type: "elephant",
      color: "red",
      square: "d2",
    });
    const black = createPosition({
      type: "elephant",
      color: "black",
      square: "d7",
    });

    expect(
      canMovePiece(
        red.board,
        findPiece(red.pieces, "elephant", "red"),
        "d2",
        "d8",
      ),
    ).toBe(false);
    expect(
      canMovePiece(
        black.board,
        findPiece(black.pieces, "elephant", "black"),
        "d7",
        "d1",
      ),
    ).toBe(false);

    const redFromMiddle = createPosition({
      type: "elephant",
      color: "red",
      square: "d4",
    });
    const blackFromMiddle = createPosition({
      type: "elephant",
      color: "black",
      square: "d4",
    });
    expect(
      canMovePiece(
        redFromMiddle.board,
        findPiece(redFromMiddle.pieces, "elephant", "red"),
        "d4",
        "d3",
      ),
    ).toBe(false);
    expect(
      canMovePiece(
        blackFromMiddle.board,
        findPiece(blackFromMiddle.pieces, "elephant", "black"),
        "d4",
        "d5",
      ),
    ).toBe(false);
  });

  it("stops at friendly blockers and captures only the first opposing blocker", () => {
    const friendlyBlocker = createPosition(
      { type: "elephant", color: "red", square: "d3" },
      { type: "knight", color: "red", square: "d6" },
    );
    const friendlyMoves = getPseudoLegalMoves(
      friendlyBlocker.board,
      findPiece(friendlyBlocker.pieces, "elephant", "red"),
      "d3",
    );
    expect(friendlyMoves).toContain("d4");
    expect(friendlyMoves).toContain("d5");
    expect(friendlyMoves).not.toContain("d6");
    expect(friendlyMoves).not.toContain("d7");
    expect(friendlyMoves).not.toContain("d8");

    const opposingBlocker = createPosition(
      { type: "elephant", color: "black", square: "d6" },
      { type: "rook", color: "red", square: "d4" },
    );
    const opposingMoves = getPseudoLegalMoves(
      opposingBlocker.board,
      findPiece(opposingBlocker.pieces, "elephant", "black"),
      "d6",
    );
    expect(opposingMoves).toContain("d5");
    expect(opposingMoves).toContain("d4");
    expect(opposingMoves).not.toContain("d3");
    expect(opposingMoves).not.toContain("d2");
    expect(
      canMovePiece(
        opposingBlocker.board,
        findPiece(opposingBlocker.pieces, "elephant", "black"),
        "d6",
        "d4",
      ),
    ).toBe(true);
  });

  it.each(
    (["red", "black"] as const).flatMap((color) =>
      ([1, 4, 5] as const).flatMap((distance) =>
        (["friendly", "opposing"] as const).map((blockerType) => ({
          color,
          distance,
          blockerType,
        })),
      ),
    ),
  )(
    "$color Elephant handles a $blockerType blocker at distance $distance",
    ({ color, distance, blockerType }) => {
      const forwardPaths = {
        red: {
          origin: "d2",
          squares: ["d3", "d4", "d5", "d6", "d7", "d8"],
        },
        black: {
          origin: "d7",
          squares: ["d6", "d5", "d4", "d3", "d2", "d1"],
        },
      } as const;
      const { origin, squares } = forwardPaths[color];
      const blockerColor =
        blockerType === "friendly"
          ? color
          : color === "red"
            ? "black"
            : "red";
      const blockerSquare = squares[distance - 1];
      const { board, pieces } = createPosition(
        { type: "elephant", color, square: origin },
        { type: "rook", color: blockerColor, square: blockerSquare },
      );
      const moves = getPseudoLegalMoves(
        board,
        findPiece(pieces, "elephant", color),
        origin,
      );

      for (const square of squares.slice(0, distance - 1)) {
        expect(moves).toContain(square);
      }

      if (blockerType === "friendly") {
        expect(moves).not.toContain(blockerSquare);
      } else {
        expect(moves).toContain(blockerSquare);
      }

      for (const square of squares.slice(distance)) {
        expect(moves).not.toContain(square);
      }
    },
  );

  it("limits forward destinations at the board edge", () => {
    const red = createPosition({
      type: "elephant",
      color: "red",
      square: "d4",
    });
    const black = createPosition({
      type: "elephant",
      color: "black",
      square: "d5",
    });

    expectMoves(
      red.board,
      findPiece(red.pieces, "elephant", "red"),
      "d4",
      [
        "c3",
        "c5",
        "d5",
        "d6",
        "d7",
        "d8",
        "e3",
        "e5",
      ],
    );
    expectMoves(
      black.board,
      findPiece(black.pieces, "elephant", "black"),
      "d5",
      [
        "c4",
        "c6",
        "d1",
        "d2",
        "d3",
        "d4",
        "e4",
        "e6",
      ],
    );
  });

  it("keeps forward movement and diagonals in bounds at corners", () => {
    const red = createPosition({
      type: "elephant",
      color: "red",
      square: "a8",
    });
    const black = createPosition({
      type: "elephant",
      color: "black",
      square: "h1",
    });

    expectMoves(
      red.board,
      findPiece(red.pieces, "elephant", "red"),
      "a8",
      ["b7"],
    );
    expectMoves(
      black.board,
      findPiece(black.pieces, "elephant", "black"),
      "h1",
      ["g2"],
    );
  });

  it("does not mutate the board while generating forward destinations", () => {
    const { board, pieces } = createPosition({
      type: "elephant",
      color: "red",
      square: "d3",
    });
    const elephant = findPiece(pieces, "elephant", "red");
    const boardBefore = cloneBoard(board);

    expect(getPseudoLegalMoves(board, elephant, "d3")).toContain("d8");
    expect(board).toEqual(boardBefore);
  });
});

describe("Knight movement", () => {
  it("generates every 2+1 destination and rejects other offsets", () => {
    const { board, pieces } = createPosition({
      type: "knight",
      color: "red",
      square: "d4",
    });
    const knight = findPiece(pieces, "knight", "red");

    expectMoves(board, knight, "d4", [
      "b3",
      "b5",
      "c2",
      "c6",
      "e2",
      "e6",
      "f3",
      "f5",
    ]);
    expect(canMovePiece(board, knight, "d4", "e5")).toBe(false);
    expect(canMovePiece(board, knight, "d4", "f4")).toBe(false);
  });

  it("has only two destinations from a corner", () => {
    const { board, pieces } = createPosition({
      type: "knight",
      color: "black",
      square: "a1",
    });

    expectMoves(board, findPiece(pieces, "knight", "black"), "a1", [
      "b3",
      "c2",
    ]);
  });

  it("jumps over either colour but cannot land on a friendly piece", () => {
    const { board, pieces } = createPosition(
      { type: "knight", color: "red", square: "d4" },
      { type: "pawn", color: "red", square: "e4" },
      { type: "pawn", color: "black", square: "d5" },
      { type: "rook", color: "red", square: "f5" },
      { type: "rook", color: "black", square: "b5" },
    );
    const knight = findPiece(pieces, "knight", "red");
    const moves = getPseudoLegalMoves(board, knight, "d4");

    expect(moves).toContain("e6");
    expect(moves).not.toContain("f5");
    expect(moves).toContain("b5");
  });
});

describe("Pawn movement", () => {
  it("moves one square forward in the correct direction for each colour", () => {
    const red = createPosition({
      type: "pawn",
      color: "red",
      square: "d4",
    });
    const black = createPosition({
      type: "pawn",
      color: "black",
      square: "d4",
    });

    expectMoves(red.board, findPiece(red.pieces, "pawn", "red"), "d4", [
      "d5",
    ]);
    expectMoves(
      black.board,
      findPiece(black.pieces, "pawn", "black"),
      "d4",
      ["d3"],
    );
  });

  it("cannot advance when either colour occupies the forward square", () => {
    for (const blockerColor of ["red", "black"] as const) {
      const { board, pieces } = createPosition(
        { type: "pawn", color: "red", square: "d4" },
        { type: "rook", color: blockerColor, square: "d5" },
      );
      const pawn = findPiece(pieces, "pawn", "red");
      expect(canMovePiece(board, pawn, "d4", "d5")).toBe(false);
    }
  });

  it("captures opposing pieces diagonally forward only", () => {
    const red = createPosition(
      { type: "pawn", color: "red", square: "d4" },
      { type: "knight", color: "black", square: "c5" },
      { type: "rook", color: "red", square: "e5" },
    );
    const black = createPosition(
      { type: "pawn", color: "black", square: "d4" },
      { type: "knight", color: "black", square: "c3" },
      { type: "rook", color: "red", square: "e3" },
    );

    const redMoves = getPseudoLegalMoves(
      red.board,
      findPiece(red.pieces, "pawn", "red"),
      "d4",
    );
    const blackMoves = getPseudoLegalMoves(
      black.board,
      findPiece(black.pieces, "pawn", "black"),
      "d4",
    );

    expect(redMoves).toContain("c5");
    expect(redMoves).not.toContain("e5");
    expect(blackMoves).toContain("e3");
    expect(blackMoves).not.toContain("c3");
  });

  it("does not move diagonally into an empty square or backward", () => {
    const { board, pieces } = createPosition({
      type: "pawn",
      color: "red",
      square: "d4",
    });
    const pawn = findPiece(pieces, "pawn", "red");

    expect(canMovePiece(board, pawn, "d4", "c5")).toBe(false);
    expect(canMovePiece(board, pawn, "d4", "d3")).toBe(false);
  });

  it("rejects friendly diagonal captures and initial two-square moves", () => {
    const red = createPosition(
      { type: "pawn", color: "red", square: "d2" },
      { type: "rook", color: "red", square: "c3" },
    );
    const black = createPosition({
      type: "pawn",
      color: "black",
      square: "d7",
    });

    expect(
      canMovePiece(red.board, findPiece(red.pieces, "pawn", "red"), "d2", "c3"),
    ).toBe(false);
    expect(
      canMovePiece(red.board, findPiece(red.pieces, "pawn", "red"), "d2", "d4"),
    ).toBe(false);
    expect(
      canMovePiece(
        black.board,
        findPiece(black.pieces, "pawn", "black"),
        "d7",
        "d5",
      ),
    ).toBe(false);
  });

  it("does not move beyond the board edges", () => {
    const red = createPosition({
      type: "pawn",
      color: "red",
      square: "a8",
    });
    const black = createPosition({
      type: "pawn",
      color: "black",
      square: "h1",
    });

    expectMoves(red.board, findPiece(red.pieces, "pawn", "red"), "a8", []);
    expectMoves(
      black.board,
      findPiece(black.pieces, "pawn", "black"),
      "h1",
      [],
    );
  });
});

describe("movement API validation and purity", () => {
  it("returns no moves for an empty or nonmatching source square", () => {
    const board = createEmptyBoard();
    const outsider = createTestPiece("king", "red");
    expect(getPseudoLegalMoves(board, outsider, "a1")).toEqual([]);
    expect(canMovePiece(board, outsider, "a1", "a2")).toBe(false);

    const position = createPosition({
      type: "king",
      color: "red",
      square: "d4",
    });
    const otherKing = createTestPiece("king", "red");
    expect(getPseudoLegalMoves(position.board, otherKing, "d4")).toEqual([]);
    expect(canMovePiece(position.board, otherKing, "d4", "d5")).toBe(false);
  });

  it("rejects invalid coordinates and malformed board or piece inputs", () => {
    const king = createTestPiece("king", "red");
    const board = createEmptyBoard();

    expect(() => getPseudoLegalMoves(board, king, "i4")).toThrow(RangeError);
    expect(() => canMovePiece(board, king, "a1", "z9")).toThrow(RangeError);
    expect(() =>
      getPseudoLegalMoves(null as unknown as Board, king, "a1"),
    ).toThrow(TypeError);

    const malformedBoard = createEmptyBoard();
    (malformedBoard[0] as unknown[])[0] = undefined;
    expect(() =>
      getPseudoLegalMoves(malformedBoard, king, "a1"),
    ).toThrow(TypeError);

    expect(() =>
      getPseudoLegalMoves(board, null as unknown as Piece, "a1"),
    ).toThrow(TypeError);
  });

  it("rejects descriptor-backed malformed containers during movement preparation", () => {
    const king = createTestPiece("king", "red");
    const board = createEmptyBoard();
    Object.defineProperty(board[0], "0", {
      get() {
        throw new Error("slot getter must not run");
      },
      enumerable: true,
      configurable: true,
    });

    expect(() => getPseudoLegalMoves(board, king, "a1")).toThrow(TypeError);
    expect(() => canMovePiece(board, king, "a1", "a2")).toThrow(TypeError);
  });

  it("does not mutate the board and returns independent deterministic arrays", () => {
    const { board, pieces } = createPosition({
      type: "rook",
      color: "black",
      square: "d4",
    });
    const rook = findPiece(pieces, "rook", "black");
    const originalBoard = cloneBoard(board);
    const originalPiece = board[fromSquare("d4").row][fromSquare("d4").col];
    const firstResult = getPseudoLegalMoves(board, rook, "d4");

    firstResult.push("a8");
    const nextResult = getPseudoLegalMoves(board, rook, "d4");

    expect(nextResult).not.toContain("a8");
    expect(nextResult).toEqual(getPseudoLegalMoves(board, rook, "d4"));
    expect(board).toEqual(originalBoard);
    expect(board[fromSquare("d4").row][fromSquare("d4").col]).toBe(
      originalPiece,
    );
  });

  it("does not accept a piece with mismatching board identity fields", () => {
    const { board, pieces } = createPosition({
      type: "rook",
      color: "red",
      square: "d4",
    });
    const rook = findPiece(pieces, "rook", "red");
    const mismatched = { ...rook, color: "black" } as Piece;

    expect(getPseudoLegalMoves(board, mismatched, "d4")).toEqual([]);
    expect(canMovePiece(board, mismatched, "d4", "d5")).toBe(false);
  });
});
