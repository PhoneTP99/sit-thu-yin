import { describe, expect, it } from "vitest";
import type {
  Piece,
  PieceType,
  PlayerColor,
  SetupGameState,
  Square,
} from "../types/game";
import { fromSquare } from "./coordinates";
import { createInitialSetupState } from "./setup";
import {
  confirmPlayerSetup,
  getAvailableSetupPieces,
  placeSetupPiece,
  removeSetupPiece,
  startGame,
  validatePlayerSetup,
  type SetupResult,
} from "./setup";

const EXPECTED_COUNTS: Record<PieceType, number> = {
  king: 1,
  general: 1,
  rook: 2,
  elephant: 2,
  knight: 2,
  pawn: 8,
};

function getPieceAt(state: SetupGameState, square: Square): Piece | null {
  const { row, col } = fromSquare(square);
  return state.board[row][col];
}

function unwrap(result: SetupResult): SetupGameState {
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.state;
}

function completeCurrentSetup(
  initialState: SetupGameState,
  player: PlayerColor,
): SetupGameState {
  const rookSquares: Record<PlayerColor, readonly Square[]> = {
    red: ["a1", "h1"],
    black: ["a8", "h8"],
  };
  const otherSquares: Record<PlayerColor, readonly Square[]> = {
    red: ["a2", "b2", "c2", "d2", "e2", "f2"],
    black: ["a7", "b7", "c7", "d7", "e7", "f7"],
  };
  let rookIndex = 0;
  let otherIndex = 0;
  let state = initialState;

  for (const piece of getAvailableSetupPieces(state, player)) {
    const square =
      piece.type === "rook"
        ? rookSquares[player][rookIndex++]
        : otherSquares[player][otherIndex++];
    state = unwrap(placeSetupPiece(state, player, piece.id, square));
  }

  return state;
}

function createPlayingState(): SetupGameState {
  let state = completeCurrentSetup(createInitialSetupState(), "red");
  state = unwrap(confirmPlayerSetup(state, "red"));
  state = completeCurrentSetup(state, "black");
  return unwrap(confirmPlayerSetup(state, "black"));
}

function expectIndependentSnapshot(
  previous: SetupGameState,
  next: SetupGameState,
): void {
  expect(next.board).not.toBe(previous.board);
  for (let row = 0; row < 8; row += 1) {
    expect(next.board[row]).not.toBe(previous.board[row]);
    for (let col = 0; col < 8; col += 1) {
      const previousPiece = previous.board[row][col];
      const nextPiece = next.board[row][col];
      if (previousPiece !== null && nextPiece !== null) {
        expect(nextPiece).not.toBe(previousPiece);
      }
    }
  }

  expect(next.inventory).not.toBe(previous.inventory);
  for (const player of ["red", "black"] as const) {
    expect(next.inventory[player]).not.toBe(previous.inventory[player]);
    for (let index = 0; index < previous.inventory[player].length; index += 1) {
      expect(next.inventory[player][index]).not.toBe(
        previous.inventory[player][index],
      );
    }
  }

  expect(next.setup).not.toBe(previous.setup);
  expect(next.setup.confirmed).not.toBe(previous.setup.confirmed);
}

describe("initial setup arrangement", () => {
  it("places the fixed pawn formation and leaves other pieces available", () => {
    const state = createInitialSetupState();
    const pawnSquares: Record<PlayerColor, readonly Square[]> = {
      red: ["a3", "b3", "c3", "d3", "e4", "f4", "g4", "h4"],
      black: ["a5", "b5", "c5", "d5", "e6", "f6", "g6", "h6"],
    };

    expect(state.board).toHaveLength(8);
    expect(state.board.every((rank) => rank.length === 8)).toBe(true);
    expect(state.board.flat().filter((piece) => piece !== null)).toHaveLength(
      16,
    );

    for (const player of ["red", "black"] as const) {
      for (const square of pawnSquares[player]) {
        expect(getPieceAt(state, square)).toMatchObject({
          type: "pawn",
          color: player,
        });
      }

      const inventory = state.inventory[player];
      expect(inventory).toHaveLength(16);
      for (const [type, count] of Object.entries(EXPECTED_COUNTS)) {
        expect(inventory.filter((piece) => piece.type === type)).toHaveLength(
          count,
        );
      }
      expect(
        getAvailableSetupPieces(state, player).every(
          (piece) => piece.type !== "pawn",
        ),
      ).toBe(true);
      expect(getAvailableSetupPieces(state, player)).toHaveLength(8);
    }

    const ids = [
      ...state.inventory.red,
      ...state.inventory.black,
    ].map((piece) => piece.id);
    expect(new Set(ids).size).toBe(32);
    expect(
      new Set(
        state.board
          .flat()
          .filter((piece): piece is Piece => piece !== null)
          .map((piece) => piece.id),
      ).size,
    ).toBe(16);
    expect(state.setup.currentPlayer).toBe("red");
    expect(state.setup.confirmed).toEqual({ red: false, black: false });
  });
});

describe("setup placement", () => {
  it("allows Red to place a piece immutably", () => {
    const state = createInitialSetupState();
    const general = getAvailableSetupPieces(state, "red").find(
      (piece) => piece.type === "general",
    )!;
    const result = placeSetupPiece(state, "red", general.id, "a2");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(getPieceAt(result.state, "a2")).toEqual(general);
      expect(getPieceAt(state, "a2")).toBeNull();
      expect(result.state.board).not.toBe(state.board);
      expect(result.state.inventory).not.toBe(state.inventory);
      expect(result.state.inventory.red).not.toBe(state.inventory.red);
      expect(
        getAvailableSetupPieces(result.state, "red").some(
          (piece) => piece.id === general.id,
        ),
      ).toBe(false);
      result.state.inventory.red.pop();
      expect(state.inventory.red).toHaveLength(16);
    }
  });

  it("allows Black to place pieces after Red confirms", () => {
    let state = completeCurrentSetup(createInitialSetupState(), "red");
    state = unwrap(confirmPlayerSetup(state, "red"));
    const general = getAvailableSetupPieces(state, "black").find(
      (piece) => piece.type === "general",
    )!;

    const result = placeSetupPiece(state, "black", general.id, "a7");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(getPieceAt(result.state, "a7")).toEqual(general);
      expect(getPieceAt(state, "a7")).toBeNull();
    }
  });

  it("allows each player's Rooks on their own back rank", () => {
    const redState = createInitialSetupState();
    const redRook = getAvailableSetupPieces(redState, "red").find(
      (piece) => piece.type === "rook",
    )!;
    expect(placeSetupPiece(redState, "red", redRook.id, "a1").ok).toBe(true);

    let blackState = completeCurrentSetup(redState, "red");
    blackState = unwrap(confirmPlayerSetup(blackState, "red"));
    const blackRook = getAvailableSetupPieces(blackState, "black").find(
      (piece) => piece.type === "rook",
    )!;
    expect(placeSetupPiece(blackState, "black", blackRook.id, "a8").ok).toBe(
      true,
    );
  });

  it("rejects a Rook away from its back rank", () => {
    const state = createInitialSetupState();
    const rook = getAvailableSetupPieces(state, "red").find(
      (piece) => piece.type === "rook",
    )!;

    expect(placeSetupPiece(state, "red", rook.id, "a2")).toMatchObject({
      ok: false,
      error: { code: "rook-back-rank" },
    });
  });

  it("rejects opponent-side placement", () => {
    const state = createInitialSetupState();
    const general = getAvailableSetupPieces(state, "red").find(
      (piece) => piece.type === "general",
    )!;

    expect(placeSetupPiece(state, "red", general.id, "a5")).toMatchObject({
      ok: false,
      error: { code: "outside-setup-area" },
    });
  });

  it("rejects occupied squares and duplicate placement", () => {
    const state = createInitialSetupState();
    const pieces = getAvailableSetupPieces(state, "red");
    const general = pieces.find((piece) => piece.type === "general")!;
    const king = pieces.find((piece) => piece.type === "king")!;
    const occupied = unwrap(placeSetupPiece(state, "red", king.id, "a2"));

    expect(
      placeSetupPiece(occupied, "red", general.id, "a2"),
    ).toMatchObject({
      ok: false,
      error: { code: "occupied-square" },
    });
    const placed = unwrap(placeSetupPiece(state, "red", general.id, "a2"));
    expect(
      placeSetupPiece(placed, "red", general.id, "b2"),
    ).toMatchObject({
      ok: false,
      error: { code: "piece-already-placed" },
    });
  });

  it("rejects opponent pieces and unavailable IDs", () => {
    const state = createInitialSetupState();
    const opponentPiece = getAvailableSetupPieces(state, "black")[0];

    expect(
      placeSetupPiece(state, "red", opponentPiece.id, "a2"),
    ).toMatchObject({
      ok: false,
      error: { code: "opponent-piece" },
    });
    expect(placeSetupPiece(state, "red", "unknown-piece", "a2")).toMatchObject(
      {
        ok: false,
        error: { code: "piece-not-in-inventory" },
      },
    );
  });

  it("rejects fixed-pawn placement and invalid coordinates", () => {
    const state = createInitialSetupState();
    const pawn = state.inventory.red.find((piece) => piece.type === "pawn")!;
    const general = getAvailableSetupPieces(state, "red").find(
      (piece) => piece.type === "general",
    )!;

    expect(placeSetupPiece(state, "red", pawn.id, "a2")).toMatchObject({
      ok: false,
      error: { code: "fixed-pawn" },
    });
    expect(placeSetupPiece(state, "red", general.id, "i2")).toMatchObject({
      ok: false,
      error: { code: "invalid-coordinate" },
    });
  });
});

describe("setup removal", () => {
  it("removes a movable piece without changing previous states", () => {
    const initial = createInitialSetupState();
    const general = getAvailableSetupPieces(initial, "red").find(
      (piece) => piece.type === "general",
    )!;
    const placed = unwrap(placeSetupPiece(initial, "red", general.id, "a2"));
    const removed = removeSetupPiece(placed, "red", "a2");

    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(getPieceAt(removed.state, "a2")).toBeNull();
      expect(getPieceAt(placed, "a2")).toEqual(general);
      expect(getPieceAt(initial, "a2")).toBeNull();
      expect(removed.state.inventory.red).not.toBe(placed.inventory.red);
      removed.state.inventory.red.pop();
      expect(placed.inventory.red).toHaveLength(16);
    }
  });

  it("prevents removing fixed pawns", () => {
    const state = createInitialSetupState();

    expect(removeSetupPiece(state, "red", "a3")).toMatchObject({
      ok: false,
      error: { code: "fixed-pawn" },
    });
  });

  it("rejects invalid and empty removal coordinates", () => {
    const state = createInitialSetupState();

    expect(removeSetupPiece(state, "red", "i3")).toMatchObject({
      ok: false,
      error: { code: "invalid-coordinate" },
    });
    expect(removeSetupPiece(state, "red", "a2")).toMatchObject({
      ok: false,
      error: { code: "empty-square" },
    });
  });
});

describe("setup confirmation sequence", () => {
  it("does not allow Black to arrange or confirm before Red", () => {
    const state = createInitialSetupState();
    const blackPiece = getAvailableSetupPieces(state, "black")[0];

    expect(
      placeSetupPiece(state, "black", blackPiece.id, "a7"),
    ).toMatchObject({
      ok: false,
      error: { code: "wrong-player" },
    });
    expect(confirmPlayerSetup(state, "black")).toMatchObject({
      ok: false,
      error: { code: "wrong-player" },
    });
  });

  it("does not allow Red to confirm an incomplete setup", () => {
    const state = createInitialSetupState();

    expect(validatePlayerSetup(state, "red")?.code).toBe("setup-incomplete");
    expect(confirmPlayerSetup(state, "red")).toMatchObject({
      ok: false,
      error: { code: "setup-incomplete" },
    });
  });

  it("transfers setup control to Black after Red confirms", () => {
    const completeRed = completeCurrentSetup(createInitialSetupState(), "red");
    const result = confirmPlayerSetup(completeRed, "red");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.phase).toBe("setup");
      expect(result.state.setup.currentPlayer).toBe("black");
      expect(result.state.setup.confirmed).toEqual({
        red: true,
        black: false,
      });
      expect(result.state.activePlayer).toBe("red");
      expect(result.state.inventory.red).not.toBe(completeRed.inventory.red);
      result.state.inventory.red.pop();
      expect(completeRed.inventory.red).toHaveLength(16);
    }
  });

  it("does not allow Black to confirm an incomplete setup", () => {
    let state = completeCurrentSetup(createInitialSetupState(), "red");
    state = unwrap(confirmPlayerSetup(state, "red"));

    expect(confirmPlayerSetup(state, "black")).toMatchObject({
      ok: false,
      error: { code: "setup-incomplete" },
    });
  });

  it("starts only after both complete setups are confirmed", () => {
    const initial = createInitialSetupState();
    expect(startGame(initial)).toMatchObject({
      ok: false,
      error: { code: "players-not-confirmed" },
    });

    const falselyConfirmed: SetupGameState = {
      ...initial,
      setup: { currentPlayer: "black", confirmed: { red: true, black: false } },
    };
    expect(startGame(falselyConfirmed)).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });

    const state = createPlayingState();
    expect(state.phase).toBe("playing");
    expect(state.setup.confirmed).toEqual({ red: true, black: true });
    expect(state.setup.currentPlayer).toBeNull();
    expect(state.activePlayer).toBe("red");
    expect(state.moveNumber).toBe(1);

    const boardPieces = state.board
      .flat()
      .filter((piece): piece is Piece => piece !== null);
    expect(boardPieces).toHaveLength(32);
    expect(boardPieces.filter((piece) => piece.color === "red")).toHaveLength(
      16,
    );
    expect(boardPieces.filter((piece) => piece.color === "black")).toHaveLength(
      16,
    );
    expect(startGame(state)).toMatchObject({
      ok: false,
      error: { code: "setup-closed" },
    });
  });

  it("rejects forged confirmation and setup-turn metadata", () => {
    const initial = createInitialSetupState();
    const blackPiece = getAvailableSetupPieces(initial, "black")[0];
    const forgedRedConfirmation: SetupGameState = {
      ...initial,
      setup: {
        currentPlayer: "black",
        confirmed: { red: true, black: false },
      },
    };
    const forgedBlackTurn: SetupGameState = {
      ...initial,
      setup: {
        currentPlayer: "black",
        confirmed: { red: false, black: false },
      },
    };

    expect(
      placeSetupPiece(
        forgedRedConfirmation,
        "black",
        blackPiece.id,
        "a7",
      ),
    ).toMatchObject({ ok: false, error: { code: "invalid-state" } });
    expect(
      placeSetupPiece(forgedBlackTurn, "black", blackPiece.id, "a7"),
    ).toMatchObject({ ok: false, error: { code: "invalid-state" } });
  });

  it("rejects forged confirmation metadata for an incomplete Black setup", () => {
    const completeRed = completeCurrentSetup(createInitialSetupState(), "red");
    const blackTurn = unwrap(confirmPlayerSetup(completeRed, "red"));
    const forgedBlackConfirmation: SetupGameState = {
      ...blackTurn,
      setup: {
        currentPlayer: null,
        confirmed: { red: true, black: true },
      },
    };

    expect(startGame(forgedBlackConfirmation)).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
  });

  it("copies inventory arrays when Black confirms and the game starts", () => {
    let blackTurn = completeCurrentSetup(createInitialSetupState(), "red");
    blackTurn = unwrap(confirmPlayerSetup(blackTurn, "red"));
    blackTurn = completeCurrentSetup(blackTurn, "black");

    const result = confirmPlayerSetup(blackTurn, "black");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.inventory).not.toBe(blackTurn.inventory);
      expect(result.state.inventory.red).not.toBe(blackTurn.inventory.red);
      expect(result.state.inventory.black).not.toBe(blackTurn.inventory.black);
      result.state.inventory.black.pop();
      expect(blackTurn.inventory.black).toHaveLength(16);
    }
  });

  it("prevents editing either player's setup after confirmation", () => {
    let state = completeCurrentSetup(createInitialSetupState(), "red");
    state = unwrap(confirmPlayerSetup(state, "red"));
    const redRook = state.inventory.red.find((piece) => piece.type === "rook")!;

    expect(placeSetupPiece(state, "red", redRook.id, "b1")).toMatchObject({
      ok: false,
      error: { code: "setup-confirmed" },
    });
    expect(removeSetupPiece(state, "red", "a1")).toMatchObject({
      ok: false,
      error: { code: "setup-confirmed" },
    });

    const playing = createPlayingState();
    const blackRook = playing.inventory.black.find(
      (piece) => piece.type === "rook",
    )!;
    expect(placeSetupPiece(playing, "black", blackRook.id, "b8")).toMatchObject(
      {
        ok: false,
        error: { code: "setup-closed" },
      },
    );
    expect(removeSetupPiece(playing, "black", "a8")).toMatchObject({
      ok: false,
      error: { code: "setup-closed" },
    });
  });

  it("rejects malformed setup states with a predictable result", () => {
    const state = createInitialSetupState();
    const malformed = {
      ...state,
      board: [],
    } as unknown as SetupGameState;
    const general = getAvailableSetupPieces(state, "red").find(
      (piece) => piece.type === "general",
    )!;

    expect(
      placeSetupPiece(malformed, "red", general.id, "a2"),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
  });
});

describe("setup state provenance and snapshot integrity", () => {
  it("rejects setup arrays outside the shared container boundary", () => {
    const mutations: Array<{
      label: string;
      alter: (state: SetupGameState) => () => void;
    }> = [
      {
        label: "board prototype",
        alter: (state) => {
          const board = state.board;
          const prototype = Object.getPrototypeOf(board);
          Object.setPrototypeOf(board, Object.create(Array.prototype));
          return () => Object.setPrototypeOf(board, prototype);
        },
      },
      {
        label: "rank prototype",
        alter: (state) => {
          const rank = state.board[0];
          const prototype = Object.getPrototypeOf(rank);
          Object.setPrototypeOf(rank, Object.create(Array.prototype));
          return () => Object.setPrototypeOf(rank, prototype);
        },
      },
      {
        label: "inventory prototype",
        alter: (state) => {
          const inventory = state.inventory.red;
          const prototype = Object.getPrototypeOf(inventory);
          Object.setPrototypeOf(inventory, Object.create(Array.prototype));
          return () => Object.setPrototypeOf(inventory, prototype);
        },
      },
      {
        label: "non-enumerable board square",
        alter: (state) => {
          const rank = state.board[0];
          const descriptor = Object.getOwnPropertyDescriptor(rank, "0");
          if (!descriptor) {
            throw new Error("Expected an own board square");
          }
          Object.defineProperty(rank, "0", {
            ...descriptor,
            enumerable: false,
          });
          return () => Object.defineProperty(rank, "0", descriptor);
        },
      },
      {
        label: "non-enumerable inventory entry",
        alter: (state) => {
          const inventory = state.inventory.red;
          const descriptor = Object.getOwnPropertyDescriptor(inventory, "0");
          if (!descriptor) {
            throw new Error("Expected an own inventory entry");
          }
          Object.defineProperty(inventory, "0", {
            ...descriptor,
            enumerable: false,
          });
          return () => Object.defineProperty(inventory, "0", descriptor);
        },
      },
    ];

    for (const { label, alter } of mutations) {
      const state = createInitialSetupState();
      const general = state.inventory.red.find(
        (piece) => piece.type === "general",
      )!;
      const restore = alter(state);
      const before = JSON.stringify(state);

      expect(
        placeSetupPiece(state, "red", general.id, "a2"),
        label,
      ).toMatchObject({
        ok: false,
        error: { code: "invalid-state" },
      });
      expect(JSON.stringify(state), label).toBe(before);

      restore();
      expect(getAvailableSetupPieces(state, "red"), label).toHaveLength(8);
    }
  });

  it("rejects a changing currentPlayer getter without executing it", () => {
    const state = createInitialSetupState();
    const blackPiece = state.inventory.black.find(
      (piece) => piece.type === "general",
    )!;
    let getterCalls = 0;
    Object.defineProperty(state.setup, "currentPlayer", {
      configurable: true,
      enumerable: true,
      get: () => {
        getterCalls += 1;
        return getterCalls % 2 === 1 ? "red" : "black";
      },
      set: () => {
        getterCalls += 1;
      },
    });

    expect(
      placeSetupPiece(state, "black", blackPiece.id, "a7"),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(getterCalls).toBe(0);
  });

  it("rejects accessors across all semantically relevant state objects", () => {
    type GetterCounter = { calls: number };
    type AccessorInjector = {
      label: string;
      inject: (state: SetupGameState, counter: GetterCounter) => void;
    };
    const defineAccessor = (
      target: object,
      key: string,
      value: () => unknown,
      counter: GetterCounter,
    ): void => {
      Object.defineProperty(target, key, {
        configurable: true,
        enumerable: true,
        get: () => {
          counter.calls += 1;
          return value();
        },
        set: () => {
          counter.calls += 1;
        },
      });
    };
    const accessors: AccessorInjector[] = [
      {
        label: "state fields",
        inject: (state, counter) =>
          defineAccessor(state, "activePlayer", () => "red", counter),
      },
      {
        label: "board field",
        inject: (state, counter) =>
          defineAccessor(state, "board", () => [], counter),
      },
      {
        label: "board row",
        inject: (state, counter) =>
          defineAccessor(state.board[0], "0", () => null, counter),
      },
      {
        label: "board piece",
        inject: (state, counter) =>
          defineAccessor(state.board[5][0]!, "id", () => "fake-id", counter),
      },
      {
        label: "inventory field",
        inject: (state, counter) =>
          defineAccessor(state, "inventory", () => ({}), counter),
      },
      {
        label: "inventory color",
        inject: (state, counter) =>
          defineAccessor(state.inventory, "red", () => [], counter),
      },
      {
        label: "inventory array",
        inject: (state, counter) =>
          defineAccessor(state.inventory.red, "0", () => null, counter),
      },
      {
        label: "inventory piece",
        inject: (state, counter) =>
          defineAccessor(state.inventory.red[0], "color", () => "red", counter),
      },
      {
        label: "setup field",
        inject: (state, counter) =>
          defineAccessor(state, "setup", () => ({}), counter),
      },
      {
        label: "setup current player",
        inject: (state, counter) =>
          defineAccessor(state.setup, "currentPlayer", () => "red", counter),
      },
      {
        label: "confirmation metadata",
        inject: (state, counter) =>
          defineAccessor(state.setup.confirmed, "red", () => false, counter),
      },
      {
        label: "extra confirmation metadata",
        inject: (state, counter) =>
          defineAccessor(state.setup.confirmed, "extra", () => false, counter),
      },
      {
        label: "extra nested piece property",
        inject: (state, counter) =>
          defineAccessor(state.inventory.red[0], "extra", () => "ignored", counter),
      },
    ];

    for (const accessor of accessors) {
      const state = createInitialSetupState();
      const piece = state.inventory.red.find(
        (candidate) => candidate.type === "general",
      )!;
      const counter = { calls: 0 };
      accessor.inject(state, counter);

      expect(
        placeSetupPiece(state, "red", piece.id, "a2"),
        accessor.label,
      ).toMatchObject({
        ok: false,
        error: { code: "invalid-state" },
      });
      expect(counter.calls, accessor.label).toBe(0);
    }

    const setterOnlyState = createInitialSetupState();
    const setterOnlyPiece = setterOnlyState.inventory.red.find(
      (piece) => piece.type === "general",
    )!;
    let setterCalls = 0;
    Object.defineProperty(setterOnlyState, "moveNumber", {
      configurable: true,
      set: () => {
        setterCalls += 1;
      },
    });
    expect(
      placeSetupPiece(setterOnlyState, "red", setterOnlyPiece.id, "a2"),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(setterCalls).toBe(0);
  });

  it("rejects a complete Red arrangement with forged confirmation metadata", () => {
    const completeRed = completeCurrentSetup(createInitialSetupState(), "red");
    const forged: SetupGameState = {
      ...completeRed,
      setup: {
        currentPlayer: "black",
        confirmed: { red: true, black: false },
      },
    };
    const blackPiece = forged.inventory.black.find(
      (piece) => piece.type !== "pawn",
    )!;

    expect(placeSetupPiece(forged, "black", blackPiece.id, "a7")).toMatchObject(
      {
        ok: false,
        error: { code: "invalid-state" },
      },
    );

    const modifiedEngineState = completeCurrentSetup(
      createInitialSetupState(),
      "red",
    );
    modifiedEngineState.setup = forged.setup;
    expect(
      placeSetupPiece(
        modifiedEngineState,
        "black",
        blackPiece.id,
        "a7",
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
  });

  it("rejects a manually constructed state with both setups confirmed", () => {
    const playing = createPlayingState();
    const forged: SetupGameState = {
      ...playing,
      phase: "setup",
      setup: {
        currentPlayer: null,
        confirmed: { red: true, black: true },
      },
    };

    expect(startGame(forged)).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
  });

  it("rejects object-spread clones at every state-taking public boundary", () => {
    const initial = createInitialSetupState();
    const clone = { ...initial };
    const restored = JSON.parse(JSON.stringify(initial)) as SetupGameState;
    const piece = clone.inventory.red.find(
      (candidate) => candidate.type === "general",
    )!;

    expect(placeSetupPiece(clone, "red", piece.id, "a2")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(removeSetupPiece(clone, "red", "a3")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(confirmPlayerSetup(clone, "red")).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(startGame(clone)).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(validatePlayerSetup(clone, "red")?.code).toBe("invalid-state");
    expect(validatePlayerSetup(restored, "red")?.code).toBe("invalid-state");

    let thrown: unknown;
    try {
      getAvailableSetupPieces(clone, "red");
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({ code: "invalid-state" });
  });

  it("accepts legitimate states through successive setup transitions", () => {
    const initial = createInitialSetupState();
    const general = getAvailableSetupPieces(initial, "red").find(
      (piece) => piece.type === "general",
    )!;
    const placed = unwrap(placeSetupPiece(initial, "red", general.id, "a2"));
    expect(getAvailableSetupPieces(placed, "red")).toHaveLength(7);

    const removed = unwrap(removeSetupPiece(placed, "red", "a2"));
    expect(getAvailableSetupPieces(removed, "red")).toHaveLength(8);

    const completeRed = completeCurrentSetup(removed, "red");
    const blackTurn = unwrap(confirmPlayerSetup(completeRed, "red"));
    expect(getAvailableSetupPieces(blackTurn, "black")).toHaveLength(8);

    const completeBlack = completeCurrentSetup(blackTurn, "black");
    const playing = unwrap(confirmPlayerSetup(completeBlack, "black"));
    expect(validatePlayerSetup(playing, "red")).toBeNull();
    expect(startGame(playing)).toMatchObject({
      ok: false,
      error: { code: "setup-closed" },
    });

    expectIndependentSnapshot(initial, placed);
    expectIndependentSnapshot(placed, removed);
    expectIndependentSnapshot(completeRed, blackTurn);
    expectIndependentSnapshot(completeBlack, playing);
  });

  it("rejects setup transitions when metadata changes during Proxy inspection", () => {
    const state = createInitialSetupState();
    const general = getAvailableSetupPieces(state, "red").find(
      (piece) => piece.type === "general",
    )!;
    let trapCalled = false;
    state.board = new Proxy(state.board, {
      ownKeys(target) {
        if (!trapCalled) {
          trapCalled = true;
          state.activePlayer = "black";
        }
        return Reflect.ownKeys(target);
      },
    });

    const result = placeSetupPiece(state, "red", general.id, "a2");

    expect(trapCalled).toBe(true);
    expect(state.activePlayer).toBe("black");
    expect(result).toMatchObject({
      ok: false,
      error: { code: "invalid-state" },
    });
    expect(getPieceAt(state, "a2")).toBeNull();
  });

  it("isolates setup, board, and nested piece mutations between snapshots", () => {
    const initial = createInitialSetupState();
    const general = getAvailableSetupPieces(initial, "red").find(
      (piece) => piece.type === "general",
    )!;
    const later = unwrap(placeSetupPiece(initial, "red", general.id, "a2"));

    const originalPawn = getPieceAt(initial, "a3")!;
    const laterPawn = getPieceAt(later, "a3")!;
    expect(laterPawn).not.toBe(originalPawn);
    Object.assign(laterPawn, { id: "mutated-board-piece" });
    expect(getPieceAt(initial, "a3")?.id).toBe(originalPawn.id);

    const originalInventoryPiece = initial.inventory.red[0];
    Object.assign(later.inventory.red[0], { id: "mutated-inventory-piece" });
    expect(initial.inventory.red[0].id).toBe(originalInventoryPiece.id);

    later.setup.currentPlayer = null;
    expect(initial.setup.currentPlayer).toBe("red");
    later.board[0][0] = originalPawn;
    expect(initial.board[0][0]).toBeNull();
  });

  it("leaves the original state unchanged after failed operations", () => {
    const initial = createInitialSetupState();
    const snapshot = JSON.stringify(initial);
    const blackPiece = getAvailableSetupPieces(initial, "black")[0];

    expect(
      placeSetupPiece(initial, "black", blackPiece.id, "a7"),
    ).toMatchObject({ ok: false });
    expect(removeSetupPiece(initial, "red", "i3")).toMatchObject({
      ok: false,
    });
    expect(confirmPlayerSetup(initial, "red")).toMatchObject({
      ok: false,
    });
    expect(startGame(initial)).toMatchObject({ ok: false });

    expect(JSON.stringify(initial)).toBe(snapshot);
    expect(getAvailableSetupPieces(initial, "red")).toHaveLength(8);
  });
});
