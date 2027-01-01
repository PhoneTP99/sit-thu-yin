import { createEmptyBoard } from "./board";
import { createPieceInventory } from "./pieces";
import type { GameState } from "../types/game";

export function createInitialGameState(): GameState {
  return {
    board: createEmptyBoard(),
    activePlayer: "red",
    phase: "setup",
    moveNumber: 1,
    inventory: {
      red: createPieceInventory("red"),
      black: createPieceInventory("black"),
    },
  };
}
