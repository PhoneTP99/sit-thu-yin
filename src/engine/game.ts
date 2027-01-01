import { createEmptyBoard } from "./board";
import {
  assertValidPieceInventory,
  createPieceInventory,
} from "./pieces";
import type { GameState } from "../types/game";

export function createInitialGameState(): GameState {
  const inventory = {
    red: createPieceInventory("red"),
    black: createPieceInventory("black"),
  };
  assertValidPieceInventory(inventory.red, "red");
  assertValidPieceInventory(inventory.black, "black");

  return {
    board: createEmptyBoard(),
    activePlayer: "red",
    phase: "setup",
    moveNumber: 1,
    inventory,
  };
}
