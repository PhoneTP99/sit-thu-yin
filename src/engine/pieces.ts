import {
  PIECE_INVENTORY,
  type Piece,
  type PieceType,
  type PlayerColor,
} from "../types/game";

const PIECE_TYPES: ReadonlySet<string> = new Set([
  "king",
  "general",
  "rook",
  "elephant",
  "knight",
  "pawn",
]);
const EXPECTED_COUNTS = new Map<PieceType, number>();

for (const type of PIECE_INVENTORY) {
  EXPECTED_COUNTS.set(type, (EXPECTED_COUNTS.get(type) ?? 0) + 1);
}

let nextPieceId = 1;

export function isPiece(value: unknown): value is Piece {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const piece = value as { id?: unknown; type?: unknown; color?: unknown };
  return (
    typeof piece.id === "string" &&
    piece.id.length > 0 &&
    typeof piece.type === "string" &&
    PIECE_TYPES.has(piece.type) &&
    (piece.color === "red" || piece.color === "black")
  );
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
  if (!Array.isArray(inventory) || inventory.length !== PIECE_INVENTORY.length) {
    throw new RangeError("Piece inventory has an invalid number of pieces");
  }

  const ids = new Set<string>();
  const counts = new Map<PieceType, number>();

  for (const piece of inventory) {
    if (!isPiece(piece) || piece.color !== color) {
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
