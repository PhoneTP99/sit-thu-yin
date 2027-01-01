import {
  BOARD_SIZE,
  type Piece,
  type PlayerColor,
  type PieceInventory,
  type SetupGameState,
  type SetupProgress,
  type Square,
} from "../types/game";
import { cloneBoard, placePiece, removePiece } from "./board";
import {
  captureObjectGraph,
  copyDenseArray,
  matchesCapturedObjectGraph,
  sameCapturedProperties,
  type CapturedObjectGraph,
} from "./containers";
import { fromSquare, toSquare } from "./coordinates";
import { assertValidPieceInventory, isPiece } from "./pieces";
import { createInitialGameState } from "./game";

export type SetupErrorCode =
  | "invalid-state"
  | "setup-closed"
  | "setup-confirmed"
  | "wrong-player"
  | "opponent-piece"
  | "piece-not-in-inventory"
  | "fixed-pawn"
  | "invalid-coordinate"
  | "outside-setup-area"
  | "rook-back-rank"
  | "occupied-square"
  | "piece-already-placed"
  | "empty-square"
  | "setup-incomplete"
  | "players-not-confirmed";

export interface SetupError {
  code: SetupErrorCode;
  message: string;
}

export type SetupResult =
  | { ok: true; state: SetupGameState }
  | { ok: false; error: SetupError };

type SnapshotResult =
  | { ok: true; value: SetupGameState }
  | { ok: false; error: SetupError };

type CapturedPropertiesResult =
  | { ok: true; value: Map<PropertyKey, unknown> }
  | { ok: false; error: SetupError };

interface SetupStateRegistration {
  fingerprint: string;
  objectGraph: CapturedObjectGraph;
}

const PLAYERS = ["red", "black"] as const;
// State provenance is intentionally tied to object identity in this process.
const legitimateStates = new WeakSet<SetupGameState>();
const legitimateStateSnapshots = new WeakMap<
  SetupGameState,
  SetupStateRegistration
>();
const FIXED_PAWN_SQUARES: Record<PlayerColor, readonly Square[]> = {
  red: ["a3", "b3", "c3", "d3", "e4", "f4", "g4", "h4"],
  black: ["a5", "b5", "c5", "d5", "e6", "f6", "g6", "h6"],
};

function makeError(code: SetupErrorCode, message: string): SetupError {
  return { code, message };
}

function failure(code: SetupErrorCode, message: string): SetupResult {
  return { ok: false, error: makeError(code, message) };
}

function success(state: SetupGameState): SetupResult {
  const error = registerState(state);
  if (error) {
    return { ok: false, error };
  }
  return { ok: true, state };
}

class InvalidSetupStateError extends TypeError {
  readonly code = "invalid-state";

  constructor(message: string) {
    super(message);
    this.name = "InvalidSetupStateError";
  }
}

function copyPiece(piece: Piece): Piece {
  return { ...piece };
}

function copyInventory(inventory: PieceInventory): PieceInventory {
  return {
    red: inventory.red.map(copyPiece),
    black: inventory.black.map(copyPiece),
  };
}

function copySetupProgress(setup: SetupProgress): SetupProgress {
  return {
    currentPlayer: setup.currentPlayer,
    confirmed: { ...setup.confirmed },
  };
}

function captureOwnDataProperties(
  value: unknown,
  path: string,
): CapturedPropertiesResult {
  try {
    if (
      typeof value !== "object" ||
      value === null ||
      Array.isArray(value)
    ) {
      return {
        ok: false,
        error: makeError("invalid-state", `${path} has an invalid shape`),
      };
    }

    const properties = new Map<PropertyKey, unknown>();
    for (const key of Reflect.ownKeys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (
        !descriptor ||
        !Object.prototype.hasOwnProperty.call(descriptor, "value") ||
        Object.prototype.hasOwnProperty.call(descriptor, "get") ||
        Object.prototype.hasOwnProperty.call(descriptor, "set")
      ) {
        return {
          ok: false,
          error: makeError(
            "invalid-state",
            `${path}.${String(key)} must be a data property`,
          ),
        };
      }
      properties.set(key, descriptor.value);
    }
    return { ok: true, value: properties };
  } catch {
    return {
      ok: false,
      error: makeError("invalid-state", `${path} could not be inspected`),
    };
  }
}

function captureRecord(
  value: unknown,
  path: string,
  requiredKeys: readonly string[],
): CapturedPropertiesResult {
  const captured = captureOwnDataProperties(value, path);
  if (!captured.ok) {
    return captured;
  }
  if (
    captured.value.size !== requiredKeys.length ||
    requiredKeys.some((key) => !captured.value.has(key))
  ) {
    return {
      ok: false,
      error: makeError("invalid-state", `${path} has unexpected fields`),
    };
  }
  return captured;
}

function captureArray(
  value: unknown,
  path: string,
  expectedLength: number,
): { ok: true; value: unknown[] } | { ok: false; error: SetupError } {
  try {
    return {
      ok: true,
      value: copyDenseArray(value, expectedLength, expectedLength, path),
    };
  } catch (error) {
    return {
      ok: false,
      error: makeError(
        "invalid-state",
        error instanceof Error ? error.message : `${path} is malformed`,
      ),
    };
  }
}

function capturePiece(value: unknown, path: string):
  | { ok: true; value: Piece }
  | { ok: false; error: SetupError } {
  const captured = captureRecord(value, path, ["id", "type", "color"]);
  if (!captured.ok) {
    return captured;
  }
  const candidate = {
    id: captured.value.get("id"),
    type: captured.value.get("type"),
    color: captured.value.get("color"),
  };
  if (!isPiece(candidate)) {
    return {
      ok: false,
      error: makeError("invalid-state", `${path} is not a valid piece`),
    };
  }
  return { ok: true, value: candidate };
}

function captureBoard(value: unknown):
  | { ok: true; value: SetupGameState["board"] }
  | { ok: false; error: SetupError } {
  const rows = captureArray(value, "board", BOARD_SIZE);
  if (!rows.ok) {
    return rows;
  }

  const board: SetupGameState["board"] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const squares = captureArray(rows.value[row], `board row ${row}`, BOARD_SIZE);
    if (!squares.ok) {
      return squares;
    }
    const capturedRow: SetupGameState["board"][number] = [];
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const valueAtSquare = squares.value[col];
      if (valueAtSquare === null) {
        capturedRow.push(null);
        continue;
      }
      const piece = capturePiece(valueAtSquare, `board square ${toSquare(row, col)}`);
      if (!piece.ok) {
        return piece;
      }
      capturedRow.push(piece.value);
    }
    board.push(capturedRow);
  }
  return { ok: true, value: board };
}

function captureInventory(value: unknown):
  | { ok: true; value: PieceInventory }
  | { ok: false; error: SetupError } {
  const inventory = captureRecord(value, "inventory", ["red", "black"]);
  if (!inventory.ok) {
    return inventory;
  }

  const result: PieceInventory = { red: [], black: [] };
  for (const player of PLAYERS) {
    const pieces = captureArray(
      inventory.value.get(player),
      `inventory.${player}`,
      16,
    );
    if (!pieces.ok) {
      return pieces;
    }
    for (let index = 0; index < pieces.value.length; index += 1) {
      const piece = capturePiece(
        pieces.value[index],
        `inventory.${player}[${index}]`,
      );
      if (!piece.ok) {
        return piece;
      }
      result[player].push(piece.value);
    }
  }
  return { ok: true, value: result };
}

function captureSetupProgress(value: unknown):
  | { ok: true; value: SetupProgress }
  | { ok: false; error: SetupError } {
  const setup = captureRecord(value, "setup", ["currentPlayer", "confirmed"]);
  if (!setup.ok) {
    return setup;
  }
  const confirmed = captureRecord(
    setup.value.get("confirmed"),
    "setup.confirmed",
    ["red", "black"],
  );
  if (!confirmed.ok) {
    return confirmed;
  }

  const currentPlayer = setup.value.get("currentPlayer");
  const red = confirmed.value.get("red");
  const black = confirmed.value.get("black");
  if (
    (currentPlayer !== null && !isPlayerColor(currentPlayer)) ||
    typeof red !== "boolean" ||
    typeof black !== "boolean"
  ) {
    return {
      ok: false,
      error: makeError("invalid-state", "Setup metadata contains invalid values"),
    };
  }
  return {
    ok: true,
    value: {
      currentPlayer,
      confirmed: { red, black },
    },
  };
}

function captureSetupSnapshot(value: unknown): SnapshotResult {
  const state = captureRecord(value, "state", [
    "board",
    "activePlayer",
    "phase",
    "moveNumber",
    "inventory",
    "setup",
  ]);
  if (!state.ok) {
    return state;
  }

  const board = captureBoard(state.value.get("board"));
  const inventory = captureInventory(state.value.get("inventory"));
  const setup = captureSetupProgress(state.value.get("setup"));
  const activePlayer = state.value.get("activePlayer");
  const phase = state.value.get("phase");
  const moveNumber = state.value.get("moveNumber");
  if (!board.ok) {
    return board;
  }
  if (!inventory.ok) {
    return inventory;
  }
  if (!setup.ok) {
    return setup;
  }
  if (
    !isPlayerColor(activePlayer) ||
    (phase !== "setup" && phase !== "playing") ||
    !Number.isInteger(moveNumber) ||
    typeof moveNumber !== "number" ||
    moveNumber < 1
  ) {
    return {
      ok: false,
      error: makeError("invalid-state", "Setup state contains invalid metadata"),
    };
  }

  const snapshot: SetupGameState = {
    board: board.value,
    activePlayer,
    phase,
    moveNumber,
    inventory: inventory.value,
    setup: setup.value,
  };
  const currentState = captureRecord(value, "state", [
    "board",
    "activePlayer",
    "phase",
    "moveNumber",
    "inventory",
    "setup",
  ]);
  if (!currentState.ok) {
    return currentState;
  }
  if (!sameCapturedProperties(state.value, currentState.value)) {
    return {
      ok: false,
      error: makeError("invalid-state", "Setup state changed during inspection"),
    };
  }

  return { ok: true, value: snapshot };
}

function encodeFingerprintString(value: string): string {
  return `${value.length}:${value}`;
}

function stateFingerprint(state: SetupGameState): string {
  const pieces: string[] = [
    encodeFingerprintString(state.phase),
    encodeFingerprintString(state.activePlayer),
    `${state.moveNumber};`,
    state.setup.currentPlayer === null
      ? "n;"
      : `p${encodeFingerprintString(state.setup.currentPlayer)}`,
    state.setup.confirmed.red ? "1;" : "0;",
    state.setup.confirmed.black ? "1;" : "0;",
  ];
  const appendPiece = (piece: Piece | null): void => {
    if (piece === null) {
      pieces.push("n;");
    } else {
      pieces.push(
        "p",
        encodeFingerprintString(piece.id),
        encodeFingerprintString(piece.type),
        encodeFingerprintString(piece.color),
      );
    }
  };

  for (const row of state.board) {
    for (const piece of row) {
      appendPiece(piece);
    }
  }
  for (const player of PLAYERS) {
    for (const piece of state.inventory[player]) {
      appendPiece(piece);
    }
  }
  return pieces.join("");
}

function registerState(state: SetupGameState): SetupError | null {
  const snapshot = captureSetupSnapshot(state);
  if (!snapshot.ok) {
    return snapshot.error;
  }
  const stateError = validateSetupStructure(snapshot.value);
  if (stateError) {
    return stateError;
  }

  const registration: SetupStateRegistration = {
    fingerprint: stateFingerprint(snapshot.value),
    objectGraph: captureObjectGraph(state),
  };
  legitimateStates.add(state);
  legitimateStateSnapshots.set(state, registration);
  return null;
}

function isPlayerColor(value: unknown): value is PlayerColor {
  return value === "red" || value === "black";
}

function validateSetupMetadata(state: SetupGameState): SetupError | null {
  if (typeof state !== "object" || state === null) {
    return makeError("invalid-state", "Setup state must be an object");
  }

  let board: SetupGameState["board"];
  try {
    board = cloneBoard(state.board);
    assertValidPieceInventory(state.inventory.red, "red");
    assertValidPieceInventory(state.inventory.black, "black");
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) {
      return makeError("invalid-state", error.message);
    }
    throw error;
  }

  if (
    !state.setup ||
    typeof state.setup !== "object" ||
    !state.setup.confirmed ||
    typeof state.setup.confirmed !== "object" ||
    typeof state.setup.confirmed.red !== "boolean" ||
    typeof state.setup.confirmed.black !== "boolean" ||
    (state.setup.currentPlayer !== null &&
      !isPlayerColor(state.setup.currentPlayer)) ||
    !isPlayerColor(state.activePlayer) ||
    !Number.isInteger(state.moveNumber) ||
    state.moveNumber < 1 ||
    (state.phase !== "setup" && state.phase !== "playing")
  ) {
    return makeError("invalid-state", "Setup state contains invalid metadata");
  }

  const { currentPlayer, confirmed } = state.setup;
  if (state.phase === "setup") {
    const progressionIsValid =
      (currentPlayer === "red" && !confirmed.red && !confirmed.black) ||
      (currentPlayer === "black" && confirmed.red && !confirmed.black) ||
      (currentPlayer === null && confirmed.red && confirmed.black);
    if (!progressionIsValid) {
      return makeError("invalid-state", "Setup confirmation order is invalid");
    }
  } else if (currentPlayer !== null || !confirmed.red || !confirmed.black) {
    return makeError("invalid-state", "Playing requires both setups confirmed");
  }

  const inventoryById = new Map<string, Piece>();
  for (const piece of [...state.inventory.red, ...state.inventory.black]) {
    if (inventoryById.has(piece.id)) {
      return makeError("invalid-state", `Duplicate inventory ID ${piece.id}`);
    }
    inventoryById.set(piece.id, piece);
  }

  for (const piece of board.flat()) {
    if (piece === null) {
      continue;
    }
    const inventoryPiece = inventoryById.get(piece.id);
    if (
      !inventoryPiece ||
      inventoryPiece.type !== piece.type ||
      inventoryPiece.color !== piece.color
    ) {
      return makeError("invalid-state", `Board piece ${piece.id} is not in inventory`);
    }
  }

  return null;
}

function validateSetupStructure(state: SetupGameState): SetupError | null {
  const stateError = validateSetupMetadata(state);
  if (stateError) {
    return stateError;
  }

  for (const player of PLAYERS) {
    if (!state.setup.confirmed[player]) {
      continue;
    }
    const arrangementError = validatePlayerArrangement(state, player);
    if (arrangementError) {
      return makeError(
        "invalid-state",
        `${player} is marked confirmed with an invalid setup: ${arrangementError.message}`,
      );
    }
  }
  return null;
}

function validateSetupState(state: SetupGameState): SnapshotResult {
  if (
    typeof state !== "object" ||
    state === null ||
    !legitimateStates.has(state)
  ) {
    return {
      ok: false,
      error: makeError(
        "invalid-state",
        "Setup state was not created by this setup engine",
      ),
    };
  }
  const registration = legitimateStateSnapshots.get(state);
  if (!registration) {
    return {
      ok: false,
      error: makeError(
        "invalid-state",
        "Setup state was not created by this setup engine",
      ),
    };
  }
  const snapshot = captureSetupSnapshot(state);
  if (!snapshot.ok) {
    return snapshot;
  }
  const stateError = validateSetupStructure(snapshot.value);
  if (stateError) {
    return { ok: false, error: stateError };
  }
  if (registration.fingerprint !== stateFingerprint(snapshot.value)) {
    return {
      ok: false,
      error: makeError(
        "invalid-state",
        "Setup state was modified after it was produced by this setup engine",
      ),
    };
  }
  if (!matchesCapturedObjectGraph(registration.objectGraph)) {
    return {
      ok: false,
      error: makeError(
        "invalid-state",
        "Setup state was modified after it was produced by this setup engine",
      ),
    };
  }
  return snapshot;
}

function validateEditAccess(
  state: SetupGameState,
  player: PlayerColor,
): SnapshotResult {
  const validation = validateSetupState(state);
  if (!validation.ok) {
    return validation;
  }
  const snapshot = validation.value;
  if (snapshot.phase !== "setup") {
    return {
      ok: false,
      error: makeError("setup-closed", "The game setup is already closed"),
    };
  }
  if (snapshot.setup.confirmed[player]) {
    return {
      ok: false,
      error: makeError("setup-confirmed", `${player} has already confirmed setup`),
    };
  }
  if (snapshot.setup.currentPlayer !== player) {
    return {
      ok: false,
      error: makeError("wrong-player", `It is not ${player}'s turn to arrange pieces`),
    };
  }
  return validation;
}

function parseSquare(square: Square):
  | { position: { row: number; col: number } }
  | { error: SetupError } {
  try {
    return { position: fromSquare(square) };
  } catch (error) {
    if (error instanceof RangeError) {
      return {
        error: makeError("invalid-coordinate", error.message),
      };
    }
    throw error;
  }
}

function isHomeRank(player: PlayerColor, rank: number): boolean {
  return player === "red" ? rank === 1 || rank === 2 : rank === 7 || rank === 8;
}

function validatePiecePosition(
  piece: Piece,
  player: PlayerColor,
  square: Square,
): SetupError | null {
  const { row } = fromSquare(square);
  const rank = BOARD_SIZE - row;
  const backRank = player === "red" ? 1 : BOARD_SIZE;

  if (piece.type === "rook" && rank !== backRank) {
    return makeError(
      "rook-back-rank",
      `${player} Rooks must be placed on rank ${backRank}`,
    );
  }
  if (!isHomeRank(player, rank)) {
    return makeError(
      "outside-setup-area",
      `${player} pieces must be placed behind their pawn formation`,
    );
  }
  return null;
}

export function createInitialSetupState(): SetupGameState {
  const initialState = createInitialGameState();
  let board = initialState.board;

  for (const player of PLAYERS) {
    const pawns = initialState.inventory[player].filter(
      (piece) => piece.type === "pawn",
    );
    const squares = FIXED_PAWN_SQUARES[player];

    for (let index = 0; index < pawns.length; index += 1) {
      board = placePiece(board, squares[index], pawns[index]);
    }
  }

  const state: SetupGameState = {
    ...initialState,
    board,
    inventory: copyInventory(initialState.inventory),
    setup: {
      currentPlayer: "red",
      confirmed: { red: false, black: false },
    },
  };
  const registrationError = registerState(state);
  if (registrationError) {
    throw new InvalidSetupStateError(registrationError.message);
  }
  return state;
}

export function getAvailableSetupPieces(
  state: SetupGameState,
  player: PlayerColor,
): Piece[] {
  const validation = validateSetupState(state);
  if (!validation.ok) {
    throw new InvalidSetupStateError(validation.error.message);
  }
  const snapshot = validation.value;
  if (snapshot.phase !== "setup" || snapshot.setup.confirmed[player]) {
    return [];
  }

  const placedIds = new Set(
    snapshot.board
      .flat()
      .flatMap((piece) => (piece === null ? [] : [piece.id])),
  );
  return snapshot.inventory[player]
    .filter((piece) => piece.type !== "pawn" && !placedIds.has(piece.id))
    .map(copyPiece);
}

function validatePlayerArrangement(
  state: SetupGameState,
  player: PlayerColor,
): SetupError | null {
  const playerInventory = state.inventory[player];
  const placedPieces: Array<{ piece: Piece; square: Square }> = [];

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = state.board[row][col];
      if (piece === null || piece.color !== player) {
        continue;
      }
      placedPieces.push({ piece, square: toSquare(row, col) });
    }
  }

  if (
    placedPieces.length !== playerInventory.length ||
    playerInventory.some(
      (inventoryPiece) =>
        !placedPieces.some(({ piece }) => piece.id === inventoryPiece.id),
    )
  ) {
    return makeError(
      "setup-incomplete",
      `${player} must place all ${playerInventory.length} pieces`,
    );
  }

  for (const square of FIXED_PAWN_SQUARES[player]) {
    const { row, col } = fromSquare(square);
    const piece = state.board[row][col];
    if (!piece || piece.color !== player || piece.type !== "pawn") {
      return makeError(
        "setup-incomplete",
        `${player}'s fixed pawn formation is incomplete`,
      );
    }
  }

  for (const { piece, square } of placedPieces) {
    if (piece.type === "pawn") {
      continue;
    }
    const positionError = validatePiecePosition(piece, player, square);
    if (positionError) {
      return positionError;
    }
  }

  return null;
}

export function validatePlayerSetup(
  state: SetupGameState,
  player: PlayerColor,
): SetupError | null {
  const validation = validateSetupState(state);
  if (!validation.ok) {
    return validation.error;
  }
  return validatePlayerArrangement(validation.value, player);
}

export function placeSetupPiece(
  state: SetupGameState,
  player: PlayerColor,
  pieceId: string,
  square: Square,
): SetupResult {
  const access = validateEditAccess(state, player);
  if (!access.ok) {
    return { ok: false, error: access.error };
  }
  const snapshot = access.value;

  const piece = snapshot.inventory[player].find(
    (inventoryPiece) => inventoryPiece.id === pieceId,
  );
  if (!piece) {
    const opponent: PlayerColor = player === "red" ? "black" : "red";
    if (snapshot.inventory[opponent].some((inventoryPiece) => inventoryPiece.id === pieceId)) {
      return failure("opponent-piece", "A player cannot place the opponent's pieces");
    }
    return failure("piece-not-in-inventory", "Piece is not in this player's inventory");
  }
  if (piece.type === "pawn") {
    return failure("fixed-pawn", "Pawns are fixed in the initial formation");
  }
  if (snapshot.board.flat().some((placed) => placed?.id === piece.id)) {
    return failure("piece-already-placed", "Piece is already on the board");
  }

  const parsed = parseSquare(square);
  if ("error" in parsed) {
    return { ok: false, error: parsed.error };
  }

  const { row, col } = parsed.position;
  const positionError = validatePiecePosition(piece, player, square);
  if (positionError) {
    return { ok: false, error: positionError };
  }
  if (snapshot.board[row][col] !== null) {
    return failure("occupied-square", `Square ${square} is already occupied`);
  }

  return success({
    ...snapshot,
    board: placePiece(snapshot.board, square, piece),
    inventory: copyInventory(snapshot.inventory),
    setup: copySetupProgress(snapshot.setup),
  });
}

export function removeSetupPiece(
  state: SetupGameState,
  player: PlayerColor,
  square: Square,
): SetupResult {
  const access = validateEditAccess(state, player);
  if (!access.ok) {
    return { ok: false, error: access.error };
  }
  const snapshot = access.value;

  const parsed = parseSquare(square);
  if ("error" in parsed) {
    return { ok: false, error: parsed.error };
  }

  const { row, col } = parsed.position;
  const piece = snapshot.board[row][col];
  if (piece === null) {
    return failure("empty-square", `Square ${square} is empty`);
  }
  if (piece.color !== player) {
    return failure("opponent-piece", "A player cannot remove the opponent's pieces");
  }
  if (piece.type === "pawn") {
    return failure("fixed-pawn", "Pawns are fixed in the initial formation");
  }
  if (!snapshot.inventory[player].some((inventoryPiece) => inventoryPiece.id === piece.id)) {
    return failure("invalid-state", `Piece ${piece.id} is not in this player's inventory`);
  }

  return success({
    ...snapshot,
    board: removePiece(snapshot.board, square),
    inventory: copyInventory(snapshot.inventory),
    setup: copySetupProgress(snapshot.setup),
  });
}

export function confirmPlayerSetup(
  state: SetupGameState,
  player: PlayerColor,
): SetupResult {
  const access = validateEditAccess(state, player);
  if (!access.ok) {
    return { ok: false, error: access.error };
  }
  const snapshot = access.value;

  const validationError = validatePlayerArrangement(snapshot, player);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const nextPlayer: PlayerColor | null = player === "red" ? "black" : null;
  const nextState: SetupGameState = {
    ...snapshot,
    board: cloneBoard(snapshot.board),
    inventory: copyInventory(snapshot.inventory),
    setup: {
      currentPlayer: nextPlayer,
      confirmed: { ...snapshot.setup.confirmed, [player]: true },
    },
  };

  if (player === "black") {
    const started = transitionToPlaying(nextState);
    return started.ok ? success(started.state) : started;
  }
  return success(nextState);
}

function transitionToPlaying(state: SetupGameState): SetupResult {
  if (state.phase !== "setup") {
    return failure("setup-closed", "The game setup is already closed");
  }
  if (!state.setup.confirmed.red || !state.setup.confirmed.black) {
    return failure(
      "players-not-confirmed",
      "Both players must confirm setup before the game starts",
    );
  }

  return {
    ok: true,
    state: {
      ...state,
      board: cloneBoard(state.board),
      phase: "playing",
      activePlayer: "red",
      moveNumber: 1,
      inventory: copyInventory(state.inventory),
      setup: {
        currentPlayer: null,
        confirmed: { ...state.setup.confirmed },
      },
    },
  };
}

export function startGame(state: SetupGameState): SetupResult {
  const validation = validateSetupState(state);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }
  const started = transitionToPlaying(validation.value);
  return started.ok ? success(started.state) : started;
}
