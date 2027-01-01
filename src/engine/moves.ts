import {
  BOARD_SIZE,
  type Board,
  type CapturedPieceCollections,
  type GameplayState,
  type Piece,
  type PlayerColor,
  type SetupGameState,
  type Square,
} from "../types/game";
import { fromSquare } from "./coordinates";
import { canMovePiece } from "./movement";
import {
  assertValidPieceInventory,
  isPiece,
} from "./pieces";
import { validatePlayerSetup } from "./setup";

export type MoveErrorCode =
  | "invalid-state"
  | "game-not-started"
  | "game-finished"
  | "invalid-coordinate"
  | "empty-source"
  | "wrong-player"
  | "friendly-destination"
  | "king-capture"
  | "illegal-move"
  | "move-number-overflow";

export interface MoveError {
  code: MoveErrorCode;
  message: string;
}

export type GameplayResult =
  | { ok: true; state: GameplayState }
  | { ok: false; error: MoveError };

type InspectionResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: MoveError };

type PropertiesResult =
  | { ok: true; value: Map<PropertyKey, unknown> }
  | { ok: false; error: MoveError };

const PLAYERS = ["red", "black"] as const;
const legitimateGameplayStates = new WeakSet<object>();
const gameplayStateSnapshots = new WeakMap<object, string>();

function failure(code: MoveErrorCode, message: string): GameplayResult {
  return { ok: false, error: { code, message } };
}

function inspectionFailure(
  code: MoveErrorCode,
  message: string,
): InspectionResult<never> {
  return { ok: false, error: { code, message } };
}

function captureOwnDataProperties(
  value: unknown,
  path: string,
  expectArray: boolean,
): PropertiesResult {
  try {
    if (
      typeof value !== "object" ||
      value === null ||
      Array.isArray(value) !== expectArray
    ) {
      return inspectionFailure("invalid-state", `${path} has an invalid shape`);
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
        return inspectionFailure(
          "invalid-state",
          `${path}.${String(key)} must be a data property`,
        );
      }
      properties.set(key, descriptor.value);
    }
    return { ok: true, value: properties };
  } catch {
    return inspectionFailure(
      "invalid-state",
      `${path} could not be inspected`,
    );
  }
}

function captureRecord(
  value: unknown,
  path: string,
  requiredKeys: readonly string[],
): PropertiesResult {
  const captured = captureOwnDataProperties(value, path, false);
  if (!captured.ok) {
    return captured;
  }
  if (
    captured.value.size !== requiredKeys.length ||
    requiredKeys.some((key) => !captured.value.has(key))
  ) {
    return inspectionFailure("invalid-state", `${path} has unexpected fields`);
  }
  return captured;
}

function captureArray(
  value: unknown,
  path: string,
  expectedLength: number | null,
  maximumLength: number,
): InspectionResult<unknown[]> {
  const captured = captureOwnDataProperties(value, path, true);
  if (!captured.ok) {
    return captured;
  }

  const length = captured.value.get("length");
  if (
    typeof length !== "number" ||
    !Number.isInteger(length) ||
    length < 0 ||
    length > maximumLength ||
    (expectedLength !== null && length !== expectedLength) ||
    captured.value.size !== length + 1
  ) {
    return inspectionFailure("invalid-state", `${path} has an invalid length`);
  }

  const values: unknown[] = [];
  for (let index = 0; index < length; index += 1) {
    const key = String(index);
    if (!captured.value.has(key)) {
      return inspectionFailure(
        "invalid-state",
        `${path} is missing index ${index}`,
      );
    }
    values.push(captured.value.get(key));
  }
  return { ok: true, value: values };
}

function capturePiece(
  value: unknown,
  path: string,
): InspectionResult<Piece> {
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
    return inspectionFailure("invalid-state", `${path} is not a valid piece`);
  }
  return { ok: true, value: candidate };
}

function captureBoard(value: unknown): InspectionResult<Board> {
  const rows = captureArray(value, "board", BOARD_SIZE, BOARD_SIZE);
  if (!rows.ok) {
    return rows;
  }

  const board: Board = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const squares = captureArray(
      rows.value[row],
      `board row ${row}`,
      BOARD_SIZE,
      BOARD_SIZE,
    );
    if (!squares.ok) {
      return squares;
    }

    const capturedRow: Board[number] = [];
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const square = squares.value[col];
      if (square === null) {
        capturedRow.push(null);
        continue;
      }
      const piece = capturePiece(square, `board square ${row},${col}`);
      if (!piece.ok) {
        return piece;
      }
      capturedRow.push(piece.value);
    }
    board.push(capturedRow);
  }
  return { ok: true, value: board };
}

function captureCapturedPieces(
  value: unknown,
): InspectionResult<CapturedPieceCollections> {
  const collection = captureRecord(value, "capturedPieces", PLAYERS);
  if (!collection.ok) {
    return collection;
  }

  const capturedPieces: CapturedPieceCollections = { red: [], black: [] };
  for (const color of PLAYERS) {
    const pieces = captureArray(
      collection.value.get(color),
      `capturedPieces.${color}`,
      null,
      16,
    );
    if (!pieces.ok) {
      return pieces;
    }

    for (let index = 0; index < pieces.value.length; index += 1) {
      const piece = capturePiece(
        pieces.value[index],
        `capturedPieces.${color}[${index}]`,
      );
      if (!piece.ok) {
        return piece;
      }
      if (piece.value.color !== color || piece.value.type === "king") {
        return inspectionFailure(
          "invalid-state",
          `capturedPieces.${color} contains an invalid captured piece`,
        );
      }
      capturedPieces[color].push(piece.value);
    }
  }
  return { ok: true, value: capturedPieces };
}

function isPlayerColor(value: unknown): value is PlayerColor {
  return value === "red" || value === "black";
}

function validateGameplaySnapshot(
  state: GameplayState,
): MoveError | null {
  if (
    !isPlayerColor(state.activePlayer) ||
    (state.phase !== "playing" && state.phase !== "finished") ||
    !Number.isSafeInteger(state.moveNumber) ||
    state.moveNumber < 1
  ) {
    return {
      code: "invalid-state",
      message: "Gameplay state contains invalid metadata",
    };
  }

  const ids = new Set<string>();
  const piecesByColor: CapturedPieceCollections = { red: [], black: [] };
  const recordPiece = (piece: Piece): MoveError | null => {
    if (ids.has(piece.id)) {
      return {
        code: "invalid-state",
        message: `Gameplay state contains duplicate piece ID ${piece.id}`,
      };
    }
    ids.add(piece.id);
    piecesByColor[piece.color].push(piece);
    return null;
  };

  for (const row of state.board) {
    for (const piece of row) {
      if (piece !== null) {
        const error = recordPiece(piece);
        if (error) {
          return error;
        }
      }
    }
  }
  for (const color of PLAYERS) {
    for (const piece of state.capturedPieces[color]) {
      if (piece.color !== color || piece.type === "king") {
        return {
          code: "invalid-state",
          message: `capturedPieces.${color} contains an invalid captured piece`,
        };
      }
      const error = recordPiece(piece);
      if (error) {
        return error;
      }
    }
  }

  for (const color of PLAYERS) {
    try {
      assertValidPieceInventory(piecesByColor[color], color);
    } catch (error) {
      if (error instanceof TypeError || error instanceof RangeError) {
        return {
          code: "invalid-state",
          message: `Gameplay state has an incomplete ${color} piece set`,
        };
      }
      throw error;
    }
  }
  return null;
}

function captureGameplayState(value: unknown): InspectionResult<GameplayState> {
  const state = captureRecord(value, "gameplay state", [
    "board",
    "activePlayer",
    "phase",
    "moveNumber",
    "capturedPieces",
  ]);
  if (!state.ok) {
    return state;
  }

  const board = captureBoard(state.value.get("board"));
  if (!board.ok) {
    return board;
  }
  const capturedPieces = captureCapturedPieces(
    state.value.get("capturedPieces"),
  );
  if (!capturedPieces.ok) {
    return capturedPieces;
  }

  const activePlayer = state.value.get("activePlayer");
  const phase = state.value.get("phase");
  const moveNumber = state.value.get("moveNumber");
  if (
    !isPlayerColor(activePlayer) ||
    (phase !== "playing" && phase !== "finished") ||
    typeof moveNumber !== "number" ||
    !Number.isSafeInteger(moveNumber) ||
    moveNumber < 1
  ) {
    return inspectionFailure(
      "invalid-state",
      "Gameplay state contains invalid metadata",
    );
  }

  const snapshot: GameplayState = {
    board: board.value,
    activePlayer,
    phase,
    moveNumber,
    capturedPieces: capturedPieces.value,
  };
  const validationError = validateGameplaySnapshot(snapshot);
  if (validationError) {
    return { ok: false, error: validationError };
  }
  return { ok: true, value: snapshot };
}

function gameplayFingerprint(state: GameplayState): string {
  const encodePiece = (piece: Piece | null): [string, string, string] | null =>
    piece === null ? null : [piece.id, piece.type, piece.color];

  return JSON.stringify([
    state.phase,
    state.activePlayer,
    state.moveNumber,
    state.board.map((row) => row.map(encodePiece)),
    state.capturedPieces.red.map(encodePiece),
    state.capturedPieces.black.map(encodePiece),
  ]);
}

function registerGameplayState(state: GameplayState): MoveError | null {
  const snapshot = captureGameplayState(state);
  if (!snapshot.ok) {
    return snapshot.error;
  }
  legitimateGameplayStates.add(state);
  gameplayStateSnapshots.set(state, gameplayFingerprint(snapshot.value));
  return null;
}

function validateGameplayState(
  state: GameplayState,
): InspectionResult<GameplayState> {
  if (
    typeof state !== "object" ||
    state === null ||
    !legitimateGameplayStates.has(state)
  ) {
    return inspectionFailure(
      "invalid-state",
      "Gameplay state was not created by this game engine",
    );
  }

  const snapshot = captureGameplayState(state);
  if (!snapshot.ok) {
    return snapshot;
  }
  if (
    gameplayStateSnapshots.get(state) !==
    gameplayFingerprint(snapshot.value)
  ) {
    return inspectionFailure(
      "invalid-state",
      "Gameplay state was modified after it was produced by this game engine",
    );
  }
  return snapshot;
}

function gameplaySnapshotFromSetup(
  state: SetupGameState,
): InspectionResult<GameplayState> {
  for (const color of PLAYERS) {
    const setupError = validatePlayerSetup(state, color);
    if (setupError) {
      if (setupError.code === "invalid-state") {
        return inspectionFailure("invalid-state", setupError.message);
      }
      return inspectionFailure(
        "game-not-started",
        "Both players must complete setup before gameplay begins",
      );
    }
  }

  if (state.phase !== "playing") {
    return inspectionFailure(
      "game-not-started",
      "The setup engine has not started gameplay",
    );
  }
  if (state.activePlayer !== "red" || state.moveNumber !== 1) {
    return inspectionFailure(
      "invalid-state",
      "Started setup state has invalid turn metadata",
    );
  }

  const board = captureBoard(state.board);
  if (!board.ok) {
    return board;
  }
  const snapshot: GameplayState = {
    board: board.value,
    activePlayer: "red",
    phase: "playing",
    moveNumber: 1,
    capturedPieces: { red: [], black: [] },
  };
  const validationError = validateGameplaySnapshot(snapshot);
  return validationError
    ? { ok: false, error: validationError }
    : { ok: true, value: snapshot };
}

function parseMoveSquares(
  from: Square,
  to: Square,
): InspectionResult<{
  from: { row: number; col: number };
  to: { row: number; col: number };
}> {
  if (typeof from !== "string" || typeof to !== "string") {
    return inspectionFailure(
      "invalid-coordinate",
      "Move coordinates must be algebraic strings",
    );
  }

  try {
    return { ok: true, value: { from: fromSquare(from), to: fromSquare(to) } };
  } catch (error) {
    if (error instanceof RangeError) {
      return inspectionFailure("invalid-coordinate", error.message);
    }
    throw error;
  }
}

export function createGameplayState(
  startedSetupState: SetupGameState,
): GameplayResult {
  const snapshot = gameplaySnapshotFromSetup(startedSetupState);
  if (!snapshot.ok) {
    return { ok: false, error: snapshot.error };
  }

  const state = snapshot.value;
  const registrationError = registerGameplayState(state);
  if (registrationError) {
    return { ok: false, error: registrationError };
  }
  return { ok: true, state };
}

export function applyMove(
  state: GameplayState,
  from: Square,
  to: Square,
): GameplayResult {
  const coordinates = parseMoveSquares(from, to);
  if (!coordinates.ok) {
    return { ok: false, error: coordinates.error };
  }

  const validation = validateGameplayState(state);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }
  const snapshot = validation.value;
  if (snapshot.phase === "finished") {
    return failure("game-finished", "Moves cannot be made after the game ends");
  }

  const movingPiece = snapshot.board[coordinates.value.from.row][
    coordinates.value.from.col
  ];
  if (movingPiece === null) {
    return failure("empty-source", `There is no piece on ${from}`);
  }
  if (movingPiece.color !== snapshot.activePlayer) {
    return failure(
      "wrong-player",
      `It is ${snapshot.activePlayer}'s turn to move`,
    );
  }

  const destinationPiece = snapshot.board[coordinates.value.to.row][
    coordinates.value.to.col
  ];
  if (destinationPiece?.color === movingPiece.color) {
    return failure("friendly-destination", "A piece cannot capture its own side");
  }
  if (destinationPiece?.type === "king") {
    return failure("king-capture", "The opposing King cannot be captured");
  }
  if (!canMovePiece(snapshot.board, movingPiece, from, to)) {
    return failure("illegal-move", `The piece cannot move from ${from} to ${to}`);
  }
  if (
    snapshot.activePlayer === "black" &&
    snapshot.moveNumber === Number.MAX_SAFE_INTEGER
  ) {
    return failure("move-number-overflow", "The move number cannot be advanced");
  }

  const capturedPieces = snapshot.capturedPieces;
  if (destinationPiece !== null) {
    capturedPieces[destinationPiece.color].push({ ...destinationPiece });
  }
  snapshot.board[coordinates.value.from.row][coordinates.value.from.col] = null;
  snapshot.board[coordinates.value.to.row][coordinates.value.to.col] = {
    ...movingPiece,
  };

  const nextState: GameplayState = {
    board: snapshot.board,
    activePlayer: snapshot.activePlayer === "red" ? "black" : "red",
    phase: "playing",
    moveNumber:
      snapshot.activePlayer === "black"
        ? snapshot.moveNumber + 1
        : snapshot.moveNumber,
    capturedPieces,
  };
  const registrationError = registerGameplayState(nextState);
  if (registrationError) {
    return { ok: false, error: registrationError };
  }
  return { ok: true, state: nextState };
}
