import { describe, expect, it } from "vitest";
import { cloneBoard } from "./board";
import { fromSquare } from "./coordinates";
import {
  applyMove,
  createGameplayState,
  type GameplayResult,
} from "./moves";
import { canMovePiece } from "./movement";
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
): SetupGameState {
  let rookIndex = 0;
  let otherPieceIndex = 0;
  let state = initialState;

  for (const piece of getAvailableSetupPieces(state, player)) {
    const square =
      piece.type === "rook"
        ? ROOK_SQUARES[player][rookIndex++]
        : OTHER_PIECE_SQUARES[player][otherPieceIndex++];
    state = unwrapSetup(placeSetupPiece(state, player, piece.id, square));
  }

  return state;
}

function createStartedSetupState(): SetupGameState {
  let state = completePlayerSetup(createInitialSetupState(), "red");
  state = unwrapSetup(confirmPlayerSetup(state, "red"));
  state = completePlayerSetup(state, "black");
  return unwrapSetup(confirmPlayerSetup(state, "black"));
}

function createPlayingState(): GameplayState {
  return unwrapGameplay(createGameplayState(createStartedSetupState()));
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

  it("rejects a pseudo-legal King capture without changing the state", () => {
    let state = createPlayingState();
    state = move(state, "a2", "b1");
    state = move(state, "a7", "b8");
    state = move(state, "a3", "a4");
    state = move(state, "b8", "a7");
    state = move(state, "a4", "b5");
    state = move(state, "e6", "e5");
    state = move(state, "a1", "a5");
    state = move(state, "e7", "g8");
    const stateSnapshot = JSON.stringify(state);

    const result = applyMove(state, "a5", "a7");

    expect(result).toMatchObject({
      ok: false,
      error: { code: "king-capture" },
    });
    expect(state.activePlayer).toBe("red");
    expect(state.moveNumber).toBe(5);
    expect(JSON.stringify(state)).toBe(stateSnapshot);
  });

  it("allows a pseudo-legal move that leaves the moving player's King exposed", () => {
    let state = createPlayingState();
    state = move(state, "a3", "a4");
    state = move(state, "a7", "b8");
    state = move(state, "a4", "b5");
    state = move(state, "a5", "a4");
    state = move(state, "d2", "e3");
    state = move(state, "a4", "a3");
    state = move(state, "b2", "a3");
    state = move(state, "e7", "g8");

    const next = move(state, "a3", "b2");
    const blackRook = pieceAt(next, "a8");
    if (blackRook === null) {
      throw new Error("Expected the Black Rook on a8");
    }

    expect(canMovePiece(next.board, blackRook, "a8", "a2")).toBe(true);
    expect(pieceAt(next, "a2")).toMatchObject({
      type: "king",
      color: "red",
    });
  });
});

describe("invalid moves and state integrity", () => {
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
