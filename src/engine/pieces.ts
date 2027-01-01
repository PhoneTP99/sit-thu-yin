import {
  PIECE_INVENTORY,
  type Piece,
  type PieceType,
  type PlayerColor,
} from "../types/game";
import { copyDenseArray } from "./containers";

const PIECE_TYPES: ReadonlySet<string> = new Set([
  "king",
  "general",
  "rook",
  "elephant",
  "knight",
  "pawn",
]);
const EXPECTED_COUNTS = new Map<PieceType, number>();
const PIECE_PROPERTIES: ReadonlySet<PropertyKey> = new Set([
  "id",
  "type",
  "color",
]);

for (const type of PIECE_INVENTORY) {
  EXPECTED_COUNTS.set(type, (EXPECTED_COUNTS.get(type) ?? 0) + 1);
}

let nextPieceId = 1;

function isPieceType(value: unknown): value is PieceType {
  return typeof value === "string" && PIECE_TYPES.has(value);
}

function isPlayerColor(value: unknown): value is PlayerColor {
  return value === "red" || value === "black";
}

function isEnumerableDataProperty(
  descriptor: PropertyDescriptor | undefined,
): descriptor is PropertyDescriptor & { value: unknown } {
  return (
    descriptor !== undefined &&
    Object.prototype.hasOwnProperty.call(descriptor, "value") &&
    !Object.prototype.hasOwnProperty.call(descriptor, "get") &&
    !Object.prototype.hasOwnProperty.call(descriptor, "set") &&
    descriptor.enumerable === true
  );
}

export function copyPiece(value: unknown): Piece | null {
  try {
    if (
      typeof value !== "object" ||
      value === null ||
      Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype
    ) {
      return null;
    }

    const keys = Reflect.ownKeys(value);
    if (
      keys.length !== PIECE_PROPERTIES.size ||
      keys.some((key) => !PIECE_PROPERTIES.has(key))
    ) {
      return null;
    }

    const idDescriptor = Object.getOwnPropertyDescriptor(value, "id");
    const typeDescriptor = Object.getOwnPropertyDescriptor(value, "type");
    const colorDescriptor = Object.getOwnPropertyDescriptor(value, "color");
    if (
      !isEnumerableDataProperty(idDescriptor) ||
      !isEnumerableDataProperty(typeDescriptor) ||
      !isEnumerableDataProperty(colorDescriptor)
    ) {
      return null;
    }

    const { value: id } = idDescriptor;
    const { value: type } = typeDescriptor;
    const { value: color } = colorDescriptor;
    if (
      typeof id !== "string" ||
      id.length === 0 ||
      !isPieceType(type) ||
      !isPlayerColor(color)
    ) {
      return null;
    }

    return { id, type, color };
  } catch {
    return null;
  }
}

export function isPiece(value: unknown): value is Piece {
  return copyPiece(value) !== null;
}

function createPiece(type: PieceType, color: PlayerColor): Piece {
  const id = `piece-${nextPieceId}`;
  nextPieceId += 1;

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

export function createPieceInventory(color: PlayerColor): Piece[] {
  return PIECE_INVENTORY.map((type) => createPiece(type, color));
}

export function assertValidPieceInventory(
  inventory: readonly Piece[],
  color: PlayerColor,
): void {
  const candidates = copyDenseArray(
    inventory,
    PIECE_INVENTORY.length,
    PIECE_INVENTORY.length,
    "Piece inventory",
    "range",
  );

  const ids = new Set<string>();
  const counts = new Map<PieceType, number>();

  for (const candidate of candidates) {
    const piece = copyPiece(candidate);
    if (piece === null || piece.color !== color) {
      throw new TypeError("Piece inventory contains an invalid piece or color");
    }
    if (ids.has(piece.id)) {
      throw new TypeError(`Piece inventory contains duplicate ID ${piece.id}`);
    }

    ids.add(piece.id);
    counts.set(piece.type, (counts.get(piece.type) ?? 0) + 1);
  }

  for (const [type, count] of EXPECTED_COUNTS) {
    if (counts.get(type) !== count) {
      throw new RangeError(`Piece inventory has an invalid count for ${type}`);
    }
  }
}
