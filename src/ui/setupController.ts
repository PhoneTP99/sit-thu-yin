import { fromSquare } from "../engine/coordinates";
import {
  confirmPlayerSetup,
  createInitialSetupState,
  getAvailableSetupPieces,
  placeSetupPiece,
  removeSetupPiece,
  type SetupResult,
} from "../engine/setup";
import type {
  Piece,
  PlayerColor,
  SetupGameState,
  Square,
} from "../types/game";

export type SetupFeedbackKind = "info" | "success" | "error";

export interface SetupFeedback {
  kind: SetupFeedbackKind;
  text: string;
}

export interface SetupUiState {
  selectedPieceId: string | null;
  selectedSquare: Square | null;
  feedback: SetupFeedback;
}

export type SetupInteractionAction =
  | { type: "select-inventory-piece"; pieceId: string }
  | { type: "select-square"; square: Square }
  | { type: "remove-selected" }
  | { type: "confirm" }
  | { type: "reset" };

export interface SetupInteractionSnapshot {
  gameState: SetupGameState;
  uiState: SetupUiState;
}

export function isRemovableSetupPiece(
  piece: Piece | null,
  activePlayer: PlayerColor | null,
  phase: SetupGameState["phase"],
): boolean {
  return (
    phase === "setup" &&
    activePlayer !== null &&
    piece !== null &&
    piece.color === activePlayer &&
    piece.type !== "pawn"
  );
}

export function createInitialSetupUiState(): SetupUiState {
  return {
    selectedPieceId: null,
    selectedSquare: null,
    feedback: {
      kind: "info",
      text: "Red arranges first. Select one of the available pieces to begin.",
    },
  };
}

function getActivePlayer(state: SetupGameState): PlayerColor | null {
  return state.phase === "setup" ? state.setup.currentPlayer : null;
}

function withFeedback(
  gameState: SetupGameState,
  uiState: SetupUiState,
  feedback: SetupFeedback,
): SetupInteractionSnapshot {
  return { gameState, uiState: { ...uiState, feedback } };
}

function reportEngineResult(
  gameState: SetupGameState,
  uiState: SetupUiState,
  result: SetupResult,
  successText: string,
  clearSelection: boolean,
): SetupInteractionSnapshot {
  if (!result.ok) {
    return withFeedback(gameState, uiState, {
      kind: "error",
      text: result.error.message,
    });
  }

  return {
    gameState: result.state,
    uiState: {
      selectedPieceId: clearSelection ? null : uiState.selectedPieceId,
      selectedSquare: clearSelection ? null : uiState.selectedSquare,
      feedback: { kind: "success", text: successText },
    },
  };
}

export function reduceSetupInteraction(
  gameState: SetupGameState,
  uiState: SetupUiState,
  action: SetupInteractionAction,
): SetupInteractionSnapshot {
  if (action.type === "reset") {
    return {
      gameState: createInitialSetupState(),
      uiState: {
        ...createInitialSetupUiState(),
        feedback: { kind: "success", text: "A new setup has been created." },
      },
    };
  }

  const activePlayer = getActivePlayer(gameState);
  if (!activePlayer) {
    return withFeedback(gameState, uiState, {
      kind: "error",
      text: "Setup is complete. A new setup is needed to arrange pieces.",
    });
  }

  if (action.type === "select-inventory-piece") {
    const piece = getAvailableSetupPieces(gameState, activePlayer).find(
      (availablePiece) => availablePiece.id === action.pieceId,
    );
    if (!piece) {
      return withFeedback(gameState, uiState, {
        kind: "error",
        text: "That piece is no longer available to place.",
      });
    }
    return {
      gameState,
      uiState: {
        selectedPieceId: piece.id,
        selectedSquare: null,
        feedback: {
          kind: "info",
          text: `${piece.type} selected. Choose an empty square on the board.`,
        },
      },
    };
  }

  if (action.type === "select-square") {
    const { row, col } = fromSquare(action.square);
    const pieceAtSquare: Piece | null = gameState.board[row][col];

    if (uiState.selectedPieceId) {
      if (pieceAtSquare) {
        if (
          isRemovableSetupPiece(
            pieceAtSquare,
            activePlayer,
            gameState.phase,
          )
        ) {
          return {
            gameState,
            uiState: {
              selectedPieceId: null,
              selectedSquare: action.square,
              feedback: {
                kind: "info",
                text: `${pieceAtSquare.type} on ${action.square} selected. Use Remove selected piece to return it to the inventory.`,
              },
            },
          };
        }
        return withFeedback(gameState, uiState, {
          kind: "error",
          text: `Square ${action.square} is occupied.`,
        });
      }

      const selectedPiece = gameState.inventory[activePlayer].find(
        (piece) => piece.id === uiState.selectedPieceId,
      );
      const result = placeSetupPiece(
        gameState,
        activePlayer,
        uiState.selectedPieceId,
        action.square,
      );
      return reportEngineResult(
        gameState,
        uiState,
        result,
        `${selectedPiece?.type ?? "Piece"} placed on ${action.square}.`,
        true,
      );
    }

    if (pieceAtSquare) {
      const feedback = isRemovableSetupPiece(
        pieceAtSquare,
        activePlayer,
        gameState.phase,
      )
        ? `${pieceAtSquare.type} on ${action.square} selected. Use Remove selected piece to return it to the inventory.`
        : pieceAtSquare.color !== activePlayer
          ? `${pieceAtSquare.color} ${pieceAtSquare.type} on ${action.square}.`
          : `Pawn on ${action.square} is part of the fixed formation.`;
      return {
        gameState,
        uiState: {
          selectedPieceId: null,
          selectedSquare: action.square,
          feedback: { kind: "info", text: feedback },
        },
      };
    }

    return {
      gameState,
      uiState: {
        ...uiState,
        selectedSquare: action.square,
        feedback: {
          kind: "info",
          text: `Square ${action.square} selected. Choose an available piece to place.`,
        },
      },
    };
  }

  if (action.type === "remove-selected") {
    if (!uiState.selectedSquare) {
      return withFeedback(gameState, uiState, {
        kind: "error",
        text: "Select one of your placed pieces before removing it.",
      });
    }
    const result = removeSetupPiece(
      gameState,
      activePlayer,
      uiState.selectedSquare,
    );
    return reportEngineResult(
      gameState,
      uiState,
      result,
      `Piece removed from ${uiState.selectedSquare} and returned to the available inventory.`,
      true,
    );
  }

  const result = confirmPlayerSetup(gameState, activePlayer);
  const successText =
    activePlayer === "red"
      ? "Red setup confirmed. Black may now arrange pieces."
      : "Both setups are confirmed. The game is ready to play.";
  return reportEngineResult(gameState, uiState, result, successText, true);
}
