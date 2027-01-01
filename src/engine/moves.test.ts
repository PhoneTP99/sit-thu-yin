import { describe, expect, it, vi } from "vitest";
import { cloneBoard } from "./board";
import { fromSquare } from "./coordinates";
import * as legalMoveEngine from "./legalMoves";
import {
  applyMove,
  createGameplayState,
  type GameplayResult,
} from "./moves";
import {
  getAttackedSquares,
  isKingInCheck,
  isSquareAttacked,
} from "./movement";
import {
  confirmPlayerSetup,
  createInitialSetupState,
  getAvailableSetupPieces,
  placeSetupPiece,
  type SetupResult,
} from "./setup";
import type {
  GameplayState,
  Piece,
  PlayerColor,
  SetupGameState,
  Square,
} from "../types/game";

const ROOK_SQUARES: Record<PlayerColor, readonly Square[]> = {
  red: ["a1", "h1"],
  black: ["a8", "h8"],
};

const OTHER_PIECE_SQUARES: Record<PlayerColor, readonly Square[]> = {
  red: ["a2", "b2", "c2", "d2", "e2", "f2"],
  black: ["a7", "b7", "c7", "d7", "e7", "f7"],
};

interface SetupOverrides {
  kingSquare?: Square;
  generalSquare?: Square;
  rookSquares?: readonly Square[];
  elephantSquares?: readonly Square[];
  knightSquares?: readonly Square[];
}

function unwrapSetup(result: SetupResult): SetupGameState {
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.state;
}

function unwrapGameplay(result: GameplayResult): GameplayState {
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.state;
}

function completePlayerSetup(
  initialState: SetupGameState,
  player: PlayerColor,
  overrides: SetupOverrides = {},
): SetupGameState {
  let rookIndex = 0;
  let otherPieceIndex = 0;
  let elephantIndex = 0;
  let knightIndex = 0;
  let state = initialState;

  for (const piece of getAvailableSetupPieces(state, player)) {
    let square: Square;
    if (piece.type === "rook") {
      square =
        overrides.rookSquares?.[rookIndex] ?? ROOK_SQUARES[player][rookIndex];
      rookIndex += 1;
    } else {
      const defaultSquare = OTHER_PIECE_SQUARES[player][otherPieceIndex++];
      square =
        piece.type === "king"
          ? overrides.kingSquare ?? defaultSquare
          : piece.type === "general"
            ? overrides.generalSquare ?? defaultSquare
            : piece.type === "elephant"
              ? overrides.elephantSquares?.[elephantIndex++] ?? defaultSquare
              : piece.type === "knight"
                ? overrides.knightSquares?.[knightIndex++] ?? defaultSquare
                : defaultSquare;
    }
    state = unwrapSetup(placeSetupPiece(state, player, piece.id, square));
  }

  return state;
}

function createStartedSetupState(
  overrides: Partial<Record<PlayerColor, SetupOverrides>> = {},
): SetupGameState {
  let state = completePlayerSetup(
    createInitialSetupState(),
    "red",
    overrides.red,
  );
  state = unwrapSetup(confirmPlayerSetup(state, "red"));
  state = completePlayerSetup(state, "black", overrides.black);
  return unwrapSetup(confirmPlayerSetup(state, "black"));
}

function createPlayingState(
  overrides: Partial<Record<PlayerColor, SetupOverrides>> = {},
): GameplayState {
  return unwrapGameplay(
    createGameplayState(createStartedSetupState(overrides)),
  );
}

function createRookKnightMateState(): GameplayState {
  return createPlayingState({
    red: {
      kingSquare: "b1",
      generalSquare: "c1",
      rookSquares: ["a1", "h1"],
      elephantSquares: ["d1", "e1"],
      knightSquares: ["g2", "f1"],
    },
    black: {
      kingSquare: "h8",
      generalSquare: "g7",
      rookSquares: ["a8", "g8"],
      elephantSquares: ["h7", "e8"],
      knightSquares: ["b7", "c7"],
    },
  });
}

function pieceAt(
  state: SetupGameState | GameplayState,
  square: Square,
): Piece | null {
  const { row, col } = fromSquare(square);
  return state.board[row][col];
}

function move(
  state: GameplayState,
  from: Square,
  to: Square,
): GameplayState {
  return unwrapGameplay(applyMove(state, from, to));
}

function createRedRookCheckState(): GameplayState {
  let state = createPlayingState();
  state = move(state, "b3", "b4");
  state = move(state, "a5", "b4");
  state = move(state, "a3", "b4");
  return move(state, "a7", "b8");
}

function createRedKingCaptureCheckState(): GameplayState {
  let state = createPlayingState();
  state = move(state, "a3", "a4");
  state = move(state, "a7", "b8");
  state = move(state, "a4", "b5");
  state = move(state, "a5", "a4");
  state = move(state, "d2", "e3");
  state = move(state, "a4", "a3");
  state = move(state, "b2", "a3");
  return move(state, "a8", "a3");
}

function createBlackRookCheckState(): GameplayState {
  let state = createPlayingState({
    black: {
      kingSquare: "h8",
      generalSquare: "g8",
      rookSquares: ["a8", "b8"],
    },
  });
  state = move(state, "h4", "h5");
  state = move(state, "a5", "a4");
  state = move(state, "h5", "g6");
  state = move(state, "e6", "e5");
  return move(state, "h1", "h6");
}

function expectBoardDimensions(board: GameplayState["board"]): void {
  expect(board).toHaveLength(8);
  expect(board.every((row) => row.length === 8)).toBe(true);
}

describe("gameplay state creation", () => {
  it("creates a separate gameplay snapshot only from a completed setup state", () => {
    const setupState = createStartedSetupState();
    const setupBoardSnapshot = cloneBoard(setupState.board);
    const setupJson = JSON.stringify(setupState);
    const state = unwrapGameplay(createGameplayState(setupState));

    expect(state.phase).toBe("playing");
    expect(state.result).toBeNull();
    expect(state.activePlayer).toBe("red");
    expect(state.moveNumber).toBe(1);
    expect(state.capturedPieces).toEqual({ red: [], black: [] });
    expect(state.board).not.toBe(setupState.board);
    expect(state.board).toEqual(setupBoardSnapshot);
    for (let row = 0; row < 8; row += 1) {
      expect(state.board[row]).not.toBe(setupState.board[row]);
      for (let col = 0; col < 8; col += 1) {
        if (state.board[row][col] !== null) {
          expect(state.board[row][col]).not.toBe(setupState.board[row][col]);
        }
      }
    }
    expect(JSON.stringify(setupState)).toBe(setupJson);
  });

  it("rejects setup that has not started and rejects cloned setup states", () => {
    const incomplete = createInitialSetupState();
    expect(createGameplayState(incomplete)).toMatchObject({
      ok: false,
      error: { code: "game-not-started" },
    });

    const started = createStartedSetupState();
    expect(
      createGameplayState({ ...started } as SetupGameState),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
  });

  it("rejects setup mutation during gameplay snapshot capture", () => {
    const setupState = createStartedSetupState();
    let ownKeysCalls = 0;
    setupState.board = new Proxy(setupState.board, {
      ownKeys(target) {
        ownKeysCalls += 1;
        if (ownKeysCalls === 1) {
          setupState.activePlayer = "black";
        }
        return Reflect.ownKeys(target);
      },
    });

    const result = createGameplayState(setupState);

    expect(ownKeysCalls).toBeGreaterThanOrEqual(1);
    expect(setupState.activePlayer).toBe("black");
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(result.ok).toBe(false);
  });

});

describe("move execution", () => {
  it.each([
    { type: "king", from: "a2", to: "b1" },
    { type: "general", from: "b2", to: "c1" },
    { type: "rook", from: "a1", to: "b1" },
    { type: "elephant", from: "d2", to: "e3" },
    { type: "knight", from: "e2", to: "g3" },
    { type: "pawn", from: "a3", to: "a4" },
  ] as const)(
    "executes a $type move without changing piece identity",
    ({ from, to }) => {
      const setupState = createStartedSetupState();
      const state = unwrapGameplay(createGameplayState(setupState));
      const movingPiece = pieceAt(state, from);
      if (movingPiece === null) {
        throw new Error(`Expected a piece on ${from}`);
      }
      const stateSnapshot = JSON.stringify(state);
      const setupSnapshot = JSON.stringify(setupState);

      const next = unwrapGameplay(applyMove(state, from, to));

      expect(pieceAt(next, from)).toBeNull();
      expect(pieceAt(next, to)).toEqual({
        id: movingPiece.id,
        type: movingPiece.type,
        color: movingPiece.color,
      });
      expect(pieceAt(next, to)).not.toBe(movingPiece);
      expectBoardDimensions(next.board);
      expect(next.activePlayer).toBe("black");
      expect(next.moveNumber).toBe(1);
      expect(next.capturedPieces).toEqual({ red: [], black: [] });
      expect(JSON.stringify(state)).toBe(stateSnapshot);
      expect(JSON.stringify(setupState)).toBe(setupSnapshot);
    },
  );

  it("keeps Red first, switches players, and counts completed Red/Black turns", () => {
    const initial = createPlayingState();
    expect(initial.activePlayer).toBe("red");
    expect(initial.phase).toBe("playing");
    expect(initial.result).toBeNull();
    expect(initial.moveNumber).toBe(1);

    const afterRed = move(initial, "a3", "a4");
    expect(afterRed.activePlayer).toBe("black");
    expect(afterRed.moveNumber).toBe(1);

    const afterBlack = move(afterRed, "e7", "g8");
    expect(afterBlack.activePlayer).toBe("red");
    expect(afterBlack.moveNumber).toBe(2);
  });

  it("records captures by original color and preserves both piece identities", () => {
    const setupState = createStartedSetupState();
    const initial = unwrapGameplay(createGameplayState(setupState));
    const movingPiece = pieceAt(initial, "e4");
    const capturedPiece = pieceAt(initial, "d5");
    if (movingPiece === null || capturedPiece === null) {
      throw new Error("Expected the Red and Black pawns to be on the board");
    }
    const initialSnapshot = JSON.stringify(initial);
    const setupSnapshot = JSON.stringify(setupState);

    const next = unwrapGameplay(applyMove(initial, "e4", "d5"));

    expect(pieceAt(next, "e4")).toBeNull();
    expect(pieceAt(next, "d5")).toEqual({
      id: movingPiece.id,
      type: movingPiece.type,
      color: movingPiece.color,
    });
    expect(next.capturedPieces.black).toEqual([capturedPiece]);
    expect(next.capturedPieces.black[0]).not.toBe(capturedPiece);
    expect(next.capturedPieces.red).toEqual([]);
    expect(
      next.board.flat().some((piece) => piece?.id === capturedPiece.id),
    ).toBe(false);
    expect(setupState.inventory.black.some((piece) => piece.id === capturedPiece.id))
      .toBe(true);
    expect(JSON.stringify(initial)).toBe(initialSnapshot);
    expect(JSON.stringify(setupState)).toBe(setupSnapshot);
  });

  it("records a capture on the board edge", () => {
    let state = createPlayingState();
    state = move(state, "e4", "d5");
    state = move(state, "b5", "b4");
    state = move(state, "a2", "b1");
    const capturedRedPawn = pieceAt(state, "a3");
    if (capturedRedPawn === null) {
      throw new Error("Expected the Red pawn on a3");
    }

    const next = move(state, "b4", "a3");

    expect(pieceAt(next, "b4")).toBeNull();
    expect(pieceAt(next, "a3")).toMatchObject({
      type: "pawn",
      color: "black",
    });
    expect(next.capturedPieces.red).toEqual([capturedRedPawn]);
    expect(next.board.flat().some((piece) => piece?.id === capturedRedPawn.id))
      .toBe(false);
  });

  it("rejects a move that ignores a Rook check without changing the state", () => {
    let state = createPlayingState();
    state = move(state, "a2", "b1");
    state = move(state, "a7", "b8");
    state = move(state, "a3", "a4");
    state = move(state, "b8", "a7");
    state = move(state, "a4", "b5");
    state = move(state, "e6", "e5");
    state = move(state, "a1", "a5");
    const stateSnapshot = JSON.stringify(state);

    const result = applyMove(state, "e7", "g8");

    expect(result).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(state.activePlayer).toBe("black");
    expect(state.moveNumber).toBe(4);
    expect(JSON.stringify(state)).toBe(stateSnapshot);
  });

  it("rejects a Red move that exposes its King through a discovered Rook attack", () => {
    let state = createPlayingState();
    state = move(state, "a3", "a4");
    state = move(state, "a7", "b8");
    state = move(state, "a4", "b5");
    state = move(state, "a5", "a4");
    state = move(state, "d2", "e3");
    state = move(state, "a4", "a3");
    state = move(state, "b2", "a3");
    state = move(state, "e7", "g8");
    const snapshot = JSON.stringify(state);

    const result = applyMove(state, "a3", "b2");

    expect(result).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("rejects a Black capture that exposes its King to a Rook", () => {
    let state = createPlayingState({
      black: {
        kingSquare: "h8",
        generalSquare: "g8",
        rookSquares: ["a8", "b8"],
      },
    });
    state = move(state, "h4", "h5");
    state = move(state, "a5", "a4");
    state = move(state, "h5", "g6");
    state = move(state, "f7", "e5");
    state = move(state, "g4", "g5");
    const snapshot = JSON.stringify(state);

    expect(applyMove(state, "h6", "g5")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("rejects discovered check through Red and Black Elephant forward rays", () => {
    let redState = createPlayingState({
      red: { kingSquare: "e2", knightSquares: ["g2", "h2"] },
      black: {
        elephantSquares: ["e8", "d7"],
        knightSquares: ["g7", "f7"],
      },
    });
    redState = move(redState, "e2", "e3");
    redState = move(redState, "a5", "a4");
    redState = move(redState, "c3", "c4");
    redState = move(redState, "b5", "b4");
    redState = move(redState, "c4", "d5");
    redState = move(redState, "e6", "d5");
    redState = move(redState, "e4", "e5");
    redState = move(redState, "h6", "h5");

    // Black's Elephant on e8 is five squares from the Red King on e3.
    // The pawn on e5 still blocks its ray until Red attempts e5xf6.
    expect(redState.activePlayer).toBe("red");
    expect(pieceAt(redState, "e3")).toMatchObject({
      type: "king",
      color: "red",
    });
    expect(pieceAt(redState, "e5")).toMatchObject({
      type: "pawn",
      color: "red",
    });
    expect(pieceAt(redState, "f6")).toMatchObject({
      type: "pawn",
      color: "black",
    });
    expect(isKingInCheck(redState.board, "red")).toBe(false);
    expect(getAttackedSquares(redState.board, "black")).not.toContain("e3");
    expect(pieceAt(redState, "e8")).toMatchObject({
      type: "elephant",
      color: "black",
    });
    const redSnapshot = JSON.stringify(redState);
    expect(applyMove(redState, "e5", "f6")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(redState)).toBe(redSnapshot);

    let blackState = createPlayingState({
      red: {
        elephantSquares: ["e2", "d2"],
        knightSquares: ["g2", "h2"],
      },
      black: {
        kingSquare: "e7",
        knightSquares: ["g7", "f7"],
      },
    });
    blackState = move(blackState, "a3", "a4");
    blackState = move(blackState, "g7", "f5");
    blackState = move(blackState, "e4", "f5");

    // Red's Elephant on e2 reaches the Black King on e7 in five squares.
    // Black's pawn on e6 blocks the ray until it captures the Red pawn on f5.
    expect(blackState.activePlayer).toBe("black");
    expect(pieceAt(blackState, "e6")).toMatchObject({
      type: "pawn",
      color: "black",
    });
    expect(pieceAt(blackState, "f5")).toMatchObject({
      type: "pawn",
      color: "red",
    });
    expect(isKingInCheck(blackState.board, "black")).toBe(false);
    expect(getAttackedSquares(blackState.board, "red")).toContain("e6");
    expect(getAttackedSquares(blackState.board, "red")).not.toContain("e7");
    expect(pieceAt(blackState, "e2")).toMatchObject({
      type: "elephant",
      color: "red",
    });
    const blackSnapshot = JSON.stringify(blackState);
    expect(applyMove(blackState, "e6", "f5")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(blackState)).toBe(blackSnapshot);
  });

  it("evaluates both attacks in a double-check position", () => {
    let state = createPlayingState({
      red: { kingSquare: "e2", knightSquares: ["g2", "h2"] },
      black: {
        rookSquares: ["a8", "e8"],
        knightSquares: ["g7", "f7"],
      },
    });
    state = move(state, "e4", "d5");
    state = move(state, "a5", "a4");
    state = move(state, "e2", "e3");
    state = move(state, "b5", "b4");
    state = move(state, "e3", "e4");
    state = move(state, "h6", "h5");
    state = move(state, "f4", "f5");
    state = move(state, "a7", "a6");
    state = move(state, "c3", "c4");
    state = move(state, "e6", "d5");

    // The Rook on e8 attacks down the cleared e-file; the Black pawn on d5
    // attacks e4 diagonally. Each attacker independently reaches the King.
    expect(state.activePlayer).toBe("red");
    expect(pieceAt(state, "e4")).toMatchObject({ type: "king", color: "red" });
    expect(pieceAt(state, "e8")).toMatchObject({ type: "rook", color: "black" });
    expect(pieceAt(state, "d5")).toMatchObject({ type: "pawn", color: "black" });
    expect(isKingInCheck(state.board, "red")).toBe(true);
    expect(getAttackedSquares(state.board, "black")).toContain("e4");

    const rookOnlyBoard = cloneBoard(state.board);
    for (let row = 0; row < rookOnlyBoard.length; row += 1) {
      for (let col = 0; col < rookOnlyBoard[row].length; col += 1) {
        const piece = rookOnlyBoard[row][col];
        if (piece?.color === "black" && (row !== 0 || col !== 4)) {
          rookOnlyBoard[row][col] = null;
        }
      }
    }
    expect(getAttackedSquares(rookOnlyBoard, "black")).toContain("e4");

    const pawnOnlyBoard = cloneBoard(state.board);
    for (let row = 0; row < pawnOnlyBoard.length; row += 1) {
      for (let col = 0; col < pawnOnlyBoard[row].length; col += 1) {
        const piece = pawnOnlyBoard[row][col];
        if (piece?.color === "black" && (row !== 3 || col !== 3)) {
          pawnOnlyBoard[row][col] = null;
        }
      }
    }
    expect(getAttackedSquares(pawnOnlyBoard, "black")).toContain("e4");

    const snapshot = JSON.stringify(state);
    // e4-e5 leaves the King on the Rook's e-file after escaping the pawn attack.
    expect(pieceAt(state, "e5")).toBeNull();
    expect(applyMove(state, "e4", "e5")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(isSquareAttacked(state.board, "e5", "black")).toBe(true);
    expect(isSquareAttacked(state.board, "f4", "black")).toBe(false);

    const safe = move(state, "e4", "f4");
    expect(pieceAt(safe, "f4")).toMatchObject({ type: "king", color: "red" });
    expect(getAttackedSquares(safe.board, "black")).not.toContain("f4");
    expect(isKingInCheck(safe.board, "red")).toBe(false);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("rejects a King move attacked by an enemy Knight pinned to its King", () => {
    let state = createPlayingState({
      red: {
        kingSquare: "g2",
        rookSquares: ["e1", "h1"],
        knightSquares: ["a2", "f2"],
      },
      black: {
        kingSquare: "e7",
        knightSquares: ["d8", "f7"],
      },
    });
    state = move(state, "e4", "d5");
    state = move(state, "f7", "e5");
    state = move(state, "g4", "g5");
    state = move(state, "e6", "d5");
    state = move(state, "g2", "g3");
    state = move(state, "a5", "a4");

    // The Rook on e1 pins the Black Knight on e5 against the Black King on e7.
    // Despite that pin, the Knight attacks g4, which the Red King tries to enter.
    expect(pieceAt(state, "e1")).toMatchObject({ type: "rook", color: "red" });
    expect(pieceAt(state, "e5")).toMatchObject({
      type: "knight",
      color: "black",
    });
    expect(pieceAt(state, "e7")).toMatchObject({ type: "king", color: "black" });
    expect(
      ["e2", "e3", "e4", "e6"].every((square) => pieceAt(state, square) === null),
    ).toBe(true);
    expect(state.activePlayer).toBe("red");
    expect(isKingInCheck(state.board, "red")).toBe(false);
    expect(isSquareAttacked(state.board, "g4", "black")).toBe(true);

    const snapshot = JSON.stringify(state);
    expect(applyMove(state, "g3", "g4")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("requires a Red response to check and permits blocking the Rook line", () => {
    const state = createRedRookCheckState();
    expect(isKingInCheck(state.board, "red")).toBe(true);
    expect(state.phase).toBe("playing");
    expect(state.result).toBeNull();
    const snapshot = JSON.stringify(state);

    expect(applyMove(state, "e2", "g3")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(applyMove(state, "a2", "a3")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);

    const next = move(state, "b2", "a3");
    expect(isKingInCheck(next.board, "red")).toBe(false);
  });

  it("allows a King to capture an undefended checking Rook", () => {
    const state = createRedKingCaptureCheckState();
    const rook = pieceAt(state, "a3");
    if (rook === null) {
      throw new Error("Expected the Black Rook checking the Red King");
    }
    expect(isKingInCheck(state.board, "red")).toBe(true);

    const next = move(state, "a2", "a3");

    expect(pieceAt(next, "a2")).toBeNull();
    expect(pieceAt(next, "a3")).toMatchObject({
      type: "king",
      color: "red",
    });
    expect(next.capturedPieces.black).toContainEqual(rook);
    expect(isKingInCheck(next.board, "red")).toBe(false);
  });

  it("rejects a King capture when the destination is defended", () => {
    let state = createPlayingState();
    state = move(state, "b3", "b4");
    state = move(state, "a5", "b4");
    state = move(state, "a3", "a4");
    state = move(state, "a7", "b8");
    state = move(state, "a4", "a5");
    state = move(state, "a8", "a5");
    state = move(state, "b2", "a3");
    state = move(state, "a5", "a3");
    const snapshot = JSON.stringify(state);

    expect(isKingInCheck(state.board, "red")).toBe(true);
    expect(applyMove(state, "a2", "a3")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("requires a Black response to check and permits blocking with the General", () => {
    const state = createBlackRookCheckState();
    expect(isKingInCheck(state.board, "black")).toBe(true);
    const snapshot = JSON.stringify(state);

    expect(applyMove(state, "e5", "f4")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(applyMove(state, "h8", "h7")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);

    const blocked = move(state, "g8", "h7");
    expect(isKingInCheck(blocked.board, "black")).toBe(false);

    const escaped = move(state, "h8", "g7");
    expect(isKingInCheck(escaped.board, "black")).toBe(false);
  });

  it("prevents a King from moving adjacent to the opposing King", () => {
    let state = createPlayingState({
      red: { kingSquare: "b2", generalSquare: "a2" },
      black: { generalSquare: "c8" },
    });
    state = move(state, "e4", "e5");
    state = move(state, "a7", "b8");
    state = move(state, "e2", "g3");
    state = move(state, "b8", "b7");
    state = move(state, "d2", "e1");
    state = move(state, "b7", "c6");
    state = move(state, "c3", "c4");
    state = move(state, "d5", "c4");
    state = move(state, "a3", "a4");
    state = move(state, "c6", "d5");
    state = move(state, "b3", "b4");
    state = move(state, "d5", "d4");
    const snapshot = JSON.stringify(state);

    expect(isKingInCheck(state.board, "red")).toBe(false);
    expect(applyMove(state, "b2", "c3")).toMatchObject({
      ok: false,
      error: { code: "king-in-check" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("records checkmate after a legal move and rejects all further moves", () => {
    let state = createRookKnightMateState();
    state = move(state, "h4", "h5");
    state = move(state, "a5", "a4");
    state = move(state, "g4", "g5");
    state = move(state, "h6", "g5");
    state = move(state, "g2", "e3");
    state = move(state, "b5", "b4");
    state = move(state, "e3", "d5");
    state = move(state, "e6", "e5");
    state = move(state, "d5", "f6");
    state = move(state, "c5", "c4");
    state = move(state, "h5", "g6");
    state = move(state, "a4", "b3");
    state = move(state, "h1", "h4");
    state = move(state, "e5", "f4");
    const originalSnapshot = JSON.stringify(state);

    expect(state.activePlayer).toBe("red");
    expect(isKingInCheck(state.board, "black")).toBe(false);
    const result = applyMove(state, "h4", "h7");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error(`Expected the mating Rook move, got ${result.error.code}`);
    }
    const finished = result.state;
    expect(finished.phase).toBe("finished");
    expect(finished.result).toEqual({ status: "checkmate", winner: "red" });
    expect(finished.activePlayer).toBe("black");
    expect(isKingInCheck(finished.board, "black")).toBe(true);
    expect(JSON.stringify(state)).toBe(originalSnapshot);

    const finishedSnapshot = JSON.stringify(finished);
    expect(applyMove(finished, "h8", "h7")).toMatchObject({
      ok: false,
      error: { code: "game-finished" },
    });
    expect(JSON.stringify(finished)).toBe(finishedSnapshot);
  });

  it("records a stalemate result and rejects subsequent moves", () => {
    const state = createPlayingState();
    const statusSpy = vi
      .spyOn(legalMoveEngine, "getGameStatus")
      .mockReturnValue({ status: "stalemate", winner: null });
    const originalSnapshot = JSON.stringify(state);

    try {
      const result = applyMove(state, "a3", "a4");

      expect(result.ok).toBe(true);
      if (!result.ok) {
        throw new Error(
          `Expected the move to end in stalemate, got ${result.error.code}`,
        );
      }
      const statusCall = statusSpy.mock.calls[0];
      if (!statusCall) {
        throw new Error("Expected the resulting position to be evaluated");
      }
      const [resultingBoard, nextPlayer] = statusCall;
      expect(nextPlayer).toBe("black");
      expect(resultingBoard[fromSquare("a3").row][fromSquare("a3").col]).toBeNull();
      expect(
        resultingBoard[fromSquare("a4").row][fromSquare("a4").col],
      ).toMatchObject({ type: "pawn", color: "red" });
      const finished = result.state;
      expect(finished.phase).toBe("finished");
      expect(finished.result).toEqual({ status: "stalemate", winner: null });
      expect(applyMove(finished, "e7", "g8")).toMatchObject({
        ok: false,
        error: { code: "game-finished" },
      });
      expect(JSON.stringify(state)).toBe(originalSnapshot);
    } finally {
      statusSpy.mockRestore();
    }
  });
});

describe("invalid moves and state integrity", () => {
  it("rejects a state whose phase changes during nested Proxy inspection", () => {
    const state = createPlayingState();
    let trapCalled = false;
    state.board = new Proxy(state.board, {
      ownKeys(target) {
        if (!trapCalled) {
          trapCalled = true;
          state.phase = "finished";
        }
        return Reflect.ownKeys(target);
      },
    });

    const result = applyMove(state, "a3", "a4");

    expect(trapCalled).toBe(true);
    expect(state.phase).toBe("finished");
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(result.ok).toBe(false);
    expect(pieceAt(state, "a3")).toMatchObject({
      type: "pawn",
      color: "red",
    });
  });

  it("rejects result metadata changed during nested Proxy inspection", () => {
    const state = createPlayingState();
    let trapCalled = false;
    state.board = new Proxy(state.board, {
      ownKeys(target) {
        if (!trapCalled) {
          trapCalled = true;
          state.result = { status: "checkmate", winner: "black" };
        }
        return Reflect.ownKeys(target);
      },
    });

    const result = applyMove(state, "a3", "a4");

    expect(trapCalled).toBe(true);
    expect(state.result).toEqual({ status: "checkmate", winner: "black" });
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(result.ok).toBe(false);
  });

  it("rejects board data changed after part of the snapshot was captured", () => {
    const state = createPlayingState();
    const originalA8Id = state.board[0][0]?.id;
    const originalH8Id = state.board[0][7]?.id;
    let trapCalled = false;
    state.board[1] = new Proxy(state.board[1], {
      ownKeys(target) {
        if (!trapCalled) {
          trapCalled = true;
          const a8Piece = state.board[0][0];
          const h8Piece = state.board[0][7];
          state.board[0][0] = h8Piece;
          state.board[0][7] = a8Piece;
        }
        return Reflect.ownKeys(target);
      },
    });

    const result = applyMove(state, "a3", "a4");

    expect(trapCalled).toBe(true);
    expect(state.board[0][0]?.id).toBe(originalH8Id);
    expect(state.board[0][7]?.id).toBe(originalA8Id);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(result.ok).toBe(false);
  });

  it("rejects captured-piece data changed during nested Proxy inspection", () => {
    const state = move(createPlayingState(), "e4", "d5");
    const capturedPiece = state.capturedPieces.black[0];
    if (!capturedPiece) {
      throw new Error("Expected the captured Black Pawn");
    }
    let trapCalled = false;
    state.capturedPieces.black[0] = new Proxy(capturedPiece, {
      ownKeys(target) {
        if (!trapCalled) {
          trapCalled = true;
          state.capturedPieces.black[0] = {
            ...target,
            id: "reentrant-capture-change",
          };
        }
        return Reflect.ownKeys(target);
      },
    });

    const result = applyMove(state, "a7", "a6");

    expect(trapCalled).toBe(true);
    expect(state.capturedPieces.black[0]?.id).toBe(
      "reentrant-capture-change",
    );
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(result.ok).toBe(false);
  });

  it("still accepts normal moves from an unchanged registered state", () => {
    const state = createPlayingState();

    expect(applyMove(state, "a3", "a4")).toMatchObject({ ok: true });
  });

  it.each([
    { name: "empty source", from: "a4", to: "a5", code: "empty-source" },
    { name: "inactive player", from: "a7", to: "b8", code: "wrong-player" },
    {
      name: "friendly destination",
      from: "a2",
      to: "b2",
      code: "friendly-destination",
    },
    { name: "illegal geometry", from: "b2", to: "b4", code: "illegal-move" },
    { name: "blocked Rook", from: "a1", to: "a4", code: "illegal-move" },
    {
      name: "blocked Elephant",
      from: "d2",
      to: "d5",
      code: "illegal-move",
    },
  ] as const)(
    "rejects $name without changing state or turn metadata",
    ({ from, to, code }) => {
      const state = createPlayingState();
      const snapshot = JSON.stringify(state);
      const result = applyMove(state, from, to);

      expect(result).toMatchObject({ ok: false, error: { code } });
      expect(state.activePlayer).toBe("red");
      expect(state.moveNumber).toBe(1);
      expect(JSON.stringify(state)).toBe(snapshot);
    },
  );

  it.each([
    { from: "i4", to: "a1" },
    { from: "a2", to: "z9" },
  ])("rejects invalid coordinate pair $from to $to", ({ from, to }) => {
    const state = createPlayingState();
    const snapshot = JSON.stringify(state);

    expect(applyMove(state, from, to)).toMatchObject({
      ok: false,
      error: { code: "invalid-coordinate" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("rejects non-string runtime coordinates without throwing", () => {
    const state = createPlayingState();

    expect(
      Reflect.apply(applyMove, undefined, [
        state,
        Symbol("invalid-coordinate"),
        "a4",
      ]),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid-coordinate" },
    });
  });

  it("rejects cloned, tampered, and accessor-based gameplay states", () => {
    const state = createPlayingState();
    expect(applyMove({ ...state }, "a3", "a4")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });

    const tampered = createPlayingState();
    tampered.moveNumber += 1;
    expect(applyMove(tampered, "a3", "a4")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });

    const accessorState = createPlayingState();
    let getterCalls = 0;
    Object.defineProperty(accessorState, "activePlayer", {
      configurable: true,
      get() {
        getterCalls += 1;
        return "red";
      },
    });
    expect(applyMove(accessorState, "a3", "a4")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(getterCalls).toBe(0);

    const nestedAccessorState = createPlayingState();
    let pieceGetterCalls = 0;
    const piece = nestedAccessorState.board[0][0];
    if (piece === null) {
      throw new Error("Expected a piece on a8");
    }
    Object.defineProperty(piece, "id", {
      configurable: true,
      get() {
        pieceGetterCalls += 1;
        return "forged-piece-id";
      },
    });
    expect(applyMove(nestedAccessorState, "a3", "a4")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(pieceGetterCalls).toBe(0);
  });

  it("rejects a state marked finished and never applies a move", () => {
    const state = createPlayingState();
    state.phase = "finished";
    const snapshot = JSON.stringify(state);

    expect(applyMove(state, "a3", "a4")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});

describe("gameplay snapshots", () => {
  it("creates independent transitions without sharing board rows or pieces", () => {
    const initial = createPlayingState();
    const first = move(initial, "a3", "a4");
    const second = move(initial, "a3", "a4");

    expect(first).not.toBe(second);
    expect(first.board).not.toBe(second.board);
    expect(first.capturedPieces.red).not.toBe(second.capturedPieces.red);
    expect(first.capturedPieces.black).not.toBe(second.capturedPieces.black);
    for (let row = 0; row < 8; row += 1) {
      expect(first.board[row]).not.toBe(second.board[row]);
      for (let col = 0; col < 8; col += 1) {
        if (first.board[row][col] !== null && second.board[row][col] !== null) {
          expect(first.board[row][col]).not.toBe(second.board[row][col]);
        }
      }
    }

    const initialJson = JSON.stringify(initial);
    first.board[0][0] = null;
    expect(second.board[0][0]).not.toBeNull();
    expect(JSON.stringify(initial)).toBe(initialJson);
  });

  it("isolates captured records across successive transitions", () => {
    const initial = createPlayingState();
    const captured = move(initial, "e4", "d5");
    const capturedPiece = captured.capturedPieces.black[0];
    const capturedJson = JSON.stringify(captured);
    const next = move(captured, "e7", "g8");

    expect(next.capturedPieces.black).not.toBe(captured.capturedPieces.black);
    expect(next.capturedPieces.black[0]).not.toBe(capturedPiece);
    Object.assign(next.capturedPieces.black[0], { id: "mutated-capture" });
    expect(captured.capturedPieces.black[0].id).toBe(capturedPiece.id);
    expect(JSON.stringify(captured)).toBe(capturedJson);
  });
});
