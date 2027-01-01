import {
  PIECE_INVENTORY,
  type Piece,
  type PieceType,
  type PlayerColor,
} from "../types/game";

let nextPieceId = 1;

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
