import { describe, expect, it } from "vitest";
import {
  createInitialSetupState,
  getAvailableSetupPieces,
} from "../engine/setup";
import type { PlayerColor, Square } from "../types/game";
import {
  createInitialSetupUiState,
  isRemovableSetupPiece,
  reduceSetupInteraction,
  type SetupInteractionSnapshot,
} from "./setupController";

function apply(
  snapshot: SetupInteractionSnapshot,
  action: Parameters<typeof reduceSetupInteraction>[2],
): SetupInteractionSnapshot {
  return reduceSetupInteraction(snapshot.gameState, snapshot.uiState, action);
}

function placeAllPieces(
  snapshot: SetupInteractionSnapshot,
  player: PlayerColor,
): SetupInteractionSnapshot {
  const rank = player === "red" ? 1 : 8;
  let current = snapshot;
  let file = 0;
  while (getAvailableSetupPieces(current.gameState, player).length > 0) {
    const piece = getAvailableSetupPieces(current.gameState, player)[0];
    current = apply(current, {
      type: "select-inventory-piece",
      pieceId: piece.id,
    });
    current = apply(current, {
      type: "select-square",
      square: `${"abcdefgh"[file]}${rank}` as Square,
    });
    expect(
      current.gameState.board.flat().some((placed) => placed?.id === piece.id),
    ).toBe(true);
    file += 1;
  }
  return current;
}

function initialSnapshot(): SetupInteractionSnapshot {
  return {
    gameState: createInitialSetupState(),
    uiState: createInitialSetupUiState(),
  };
}

describe("setup interaction controller", () => {
  it("marks only the active player's non-pawn pieces removable during setup", () => {
    const state = createInitialSetupState();
    const redRook = state.inventory.red.find(
      (piece) => piece.type === "rook",
    )!;
    const redPawn = state.inventory.red.find(
      (piece) => piece.type === "pawn",
    )!;
    const blackRook = state.inventory.black.find(
      (piece) => piece.type === "rook",
    )!;

    expect(isRemovableSetupPiece(redRook, "red", "setup")).toBe(true);
    expect(isRemovableSetupPiece(redPawn, "red", "setup")).toBe(false);
    expect(isRemovableSetupPiece(blackRook, "red", "setup")).toBe(false);
    expect(isRemovableSetupPiece(redRook, "red", "playing")).toBe(false);
    expect(isRemovableSetupPiece(redRook, null, "setup")).toBe(false);
    expect(isRemovableSetupPiece(null, "red", "setup")).toBe(false);
  });

  it("selects an available piece and places it through the setup engine", () => {
    const initial = initialSnapshot();
    const rook = getAvailableSetupPieces(initial.gameState, "red").find(
      (piece) => piece.type === "rook",
    );
    expect(rook).toBeDefined();

    const selected = apply(initial, {
      type: "select-inventory-piece",
      pieceId: rook!.id,
    });
    expect(selected.uiState.selectedPieceId).toBe(rook!.id);

    const placed = apply(selected, {
      type: "select-square",
      square: "a1",
    });
    expect(placed.gameState).not.toBe(initial.gameState);
    expect(placed.gameState.board[7][0]?.id).toBe(rook!.id);
    expect(placed.uiState.selectedPieceId).toBeNull();
    expect(placed.uiState.feedback.kind).toBe("success");
    expect(
      getAvailableSetupPieces(placed.gameState, "red").some(
        (piece) => piece.id === rook!.id,
      ),
    ).toBe(false);
  });

  it("returns a placed piece to the available inventory through the engine", () => {
    const initial = initialSnapshot();
    const rook = getAvailableSetupPieces(initial.gameState, "red").find(
      (piece) => piece.type === "rook",
    )!;
    const selected = apply(initial, {
      type: "select-inventory-piece",
      pieceId: rook.id,
    });
    const placed = apply(selected, {
      type: "select-square",
      square: "a1",
    });
    const selectedBoardPiece = apply(placed, {
      type: "select-square",
      square: "a1",
    });
    const removed = apply(selectedBoardPiece, { type: "remove-selected" });

    expect(removed.gameState.board[7][0]).toBeNull();
    expect(
      getAvailableSetupPieces(removed.gameState, "red").some(
        (piece) => piece.id === rook.id,
      ),
    ).toBe(true);
    expect(removed.uiState.feedback.kind).toBe("success");
  });

  it("preserves engine errors as visible feedback without replacing the state", () => {
    const initial = initialSnapshot();
    const result = apply(initial, { type: "confirm" });

    expect(result.gameState).toBe(initial.gameState);
    expect(result.uiState.feedback.kind).toBe("error");
    expect(result.uiState.feedback.text).toContain("place all 16 pieces");
  });

  it("moves from Red to Black setup, then starts with Red and all 32 pieces", () => {
    const initial = initialSnapshot();
    const redReady = placeAllPieces(initial, "red");
    const redConfirmed = apply(redReady, { type: "confirm" });

    expect(redConfirmed.gameState.setup.currentPlayer).toBe("black");
    expect(redConfirmed.gameState.setup.confirmed.red).toBe(true);

    const blackReady = placeAllPieces(redConfirmed, "black");
    const started = apply(blackReady, { type: "confirm" });
    const pieces = started.gameState.board.flat().filter(Boolean);

    expect(started.gameState.phase).toBe("playing");
    expect(started.gameState.activePlayer).toBe("red");
    expect(started.gameState.moveNumber).toBe(1);
    expect(pieces).toHaveLength(32);
    expect(pieces.filter((piece) => piece?.color === "red")).toHaveLength(16);
    expect(pieces.filter((piece) => piece?.color === "black")).toHaveLength(16);
    expect(started.uiState.feedback.text).toContain("ready to play");
  });

  it("does not permit setup interactions after the game has started", () => {
    const initial = initialSnapshot();
    const redConfirmed = apply(placeAllPieces(initial, "red"), {
      type: "confirm",
    });
    const blackConfirmed = apply(placeAllPieces(redConfirmed, "black"), {
      type: "confirm",
    });
    const result = apply(blackConfirmed, { type: "confirm" });

    expect(result.gameState).toBe(blackConfirmed.gameState);
    expect(result.uiState.feedback.kind).toBe("error");
    expect(result.uiState.feedback.text).toContain("Setup is complete");
  });

  it("creates a fresh engine state when starting a new setup", () => {
    const initial = initialSnapshot();
    const reset = apply(initial, { type: "reset" });

    expect(reset.gameState).not.toBe(initial.gameState);
    expect(reset.gameState.phase).toBe("setup");
    expect(reset.gameState.setup.currentPlayer).toBe("red");
    expect(reset.uiState.feedback.text).toBe("A new setup has been created.");
  });
});
