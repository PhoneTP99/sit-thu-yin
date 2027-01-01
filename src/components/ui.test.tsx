import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { Piece } from "./Piece";
import { PieceInventory } from "./PieceInventory";
import { SetupPanel } from "./SetupPanel";
import {
  createInitialSetupState,
  getAvailableSetupPieces,
} from "../engine/setup";
import { createInitialSetupUiState } from "../ui/setupController";

describe("board interface", () => {
  it("renders all squares in Red-oriented coordinate order", () => {
    const state = createInitialSetupState();
    const markup = renderToStaticMarkup(
      <Board
        board={state.board}
        selectedSquare={null}
        hasSelectedInventoryPiece={false}
        onSquareClick={() => undefined}
      />,
    );

    expect(markup.match(/data-square=/g)).toHaveLength(64);
    expect(markup.indexOf('data-square="a8"')).toBeLessThan(
      markup.indexOf('data-square="a1"'),
    );
    expect(markup.indexOf('data-square="h8"')).toBeLessThan(
      markup.indexOf('data-square="h1"'),
    );
    expect(markup).toContain("Red at the bottom");
    expect(markup).toContain('aria-label="a3, Red pawn"');
    expect(markup).toContain(">a</span>");
    expect(markup).toContain(">8</span>");
    expect(markup).toContain(">1</span>");
  });

  it("marks a selected square and empty destination candidates", () => {
    const state = createInitialSetupState();
    const markup = renderToStaticMarkup(
      <Board
        board={state.board}
        selectedSquare="a3"
        hasSelectedInventoryPiece
        onSquareClick={() => undefined}
      />,
    );

    expect(markup).toMatch(
      /class="[^"]*board-square--selected[^"]*"[^>]*data-square="a3"/,
    );
    expect(markup).toMatch(
      /class="[^"]*board-square--destination[^"]*"[^>]*data-square="a1"/,
    );
    expect(markup).not.toMatch(
      /class="[^"]*board-square--destination[^"]*"[^>]*data-square="a3"/,
    );
  });
});

describe("piece artwork and inventory", () => {
  it("renders distinct accessible artwork for all six piece types", () => {
    const state = createInitialSetupState();
    const uniquePieces = new Map(
      state.inventory.red.map((piece) => [piece.type, piece]),
    );

    for (const [type, piece] of uniquePieces) {
      const markup = renderToStaticMarkup(<Piece piece={piece} />);
      expect(markup).toContain(`aria-label="${type[0].toUpperCase()}${type.slice(1)} · Red piece"`);
      expect(markup).toContain(`data-piece-art="${type}"`);
    }
    expect(uniquePieces.size).toBe(6);
  });

  it("shows available pieces and the selected inventory item", () => {
    const state = createInitialSetupState();
    const available = getAvailableSetupPieces(state, "red");
    const selectedId = available[0].id;
    const markup = renderToStaticMarkup(
      <PieceInventory
        pieces={available}
        selectedPieceId={selectedId}
        onSelect={() => undefined}
      />,
    );

    expect(markup.match(/class="piece-choice(?: |")/g)).toHaveLength(8);
    expect(markup).toContain('aria-label="Select red King"');
    expect(markup).toContain('aria-pressed="true"');
  });
});

describe("setup controls", () => {
  it("communicates validation errors and disables incomplete confirmation", () => {
    const markup = renderToStaticMarkup(
      <SetupPanel
        activePlayer="red"
        phase="setup"
        availablePieces={[]}
        arrangeablePieceCount={8}
        selectedPieceId={null}
        selectedSquarePiece={null}
        canConfirm={false}
        validationMessage="Red must place all 16 pieces"
        feedback={createInitialSetupUiState().feedback}
        onSelectPiece={() => undefined}
        onRemoveSelected={() => undefined}
        onConfirm={() => undefined}
        onReset={() => undefined}
      />,
    );

    expect(markup).toContain("Red must place all 16 pieces");
    expect(markup).toMatch(/disabled=""[^>]*>Confirm Red setup/);
    expect(markup).toContain('aria-live="polite"');
  });

  it("renders feedback with alert semantics for errors", () => {
    const onClick = vi.fn();
    const markup = renderToStaticMarkup(
      <SetupPanel
        activePlayer="red"
        phase="setup"
        availablePieces={[]}
        arrangeablePieceCount={8}
        selectedPieceId={null}
        selectedSquarePiece={null}
        canConfirm={false}
        validationMessage="Setup incomplete"
        feedback={{ kind: "error", text: "A setup operation failed." }}
        onSelectPiece={() => undefined}
        onRemoveSelected={() => undefined}
        onConfirm={onClick}
        onReset={() => undefined}
      />,
    );
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("A setup operation failed.");
  });
});
