import { BOARD_SIZE, type Square } from "../types/game";

const FILES = "abcdefgh";

export function isInsideBoard(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < BOARD_SIZE &&
    col >= 0 &&
    col < BOARD_SIZE
  );
}

export function toSquare(row: number, col: number): Square {
  if (!isInsideBoard(row, col)) {
    throw new RangeError(`Board position out of range: row=${row}, col=${col}`);
  }

  // Internal row 0 is rank 8; internal row 7 is rank 1.
  return `${FILES[col]}${BOARD_SIZE - row}`;
}

export function fromSquare(square: Square): { row: number; col: number } {
  if (!/^[a-h][1-8]$/.test(square)) {
    throw new RangeError(`Invalid board coordinate: ${square}`);
  }

  const col = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  return { row: BOARD_SIZE - rank, col };
}