export type PlayerColor = "red" | "black";

export type PieceType =
  | "king"
  | "general"
  | "rook"
  | "elephant"
  | "knight"
  | "pawn";

export interface PieceBase {
  readonly id: string;
  readonly color: PlayerColor;
}

export interface King extends PieceBase {
  readonly type: "king";
}

export interface General extends PieceBase {
  readonly type: "general";
}

export interface Rook extends PieceBase {
  readonly type: "rook";
}

export interface Elephant extends PieceBase {
  readonly type: "elephant";
}

export interface Knight extends PieceBase {
  readonly type: "knight";
}

export interface Pawn extends PieceBase {
  readonly type: "pawn";
}

export type Piece = King | General | Rook | Elephant | Knight | Pawn;

export type Square = string; // Algebraic coordinate, e.g. "a1" through "h8".

export type Board = (Piece | null)[][];

export type GamePhase = "setup" | "playing" | "finished";

export type PieceInventory = Record<PlayerColor, Piece[]>;

export interface GameState {
  board: Board;
  activePlayer: PlayerColor;
  phase: GamePhase;
  moveNumber: number;
  inventory: PieceInventory;
}

export interface SetupProgress {
  currentPlayer: PlayerColor | null;
  confirmed: Readonly<Record<PlayerColor, boolean>>;
}

export interface SetupGameState extends GameState {
  setup: SetupProgress;
}

export type CapturedPieceCollections = Record<PlayerColor, Piece[]>;

export type TerminalGameResult =
  | { status: "checkmate"; winner: PlayerColor }
  | { status: "stalemate"; winner: null };

export type GameStatus =
  | { status: "playing" }
  | { status: "check" }
  | TerminalGameResult;

export interface GameplayState {
  board: Board;
  activePlayer: PlayerColor;
  phase: "playing" | "finished";
  result: TerminalGameResult | null;
  moveNumber: number;
  capturedPieces: CapturedPieceCollections;
}

export const BOARD_SIZE = 8;

export const PIECE_INVENTORY: readonly PieceType[] = [
  "king",
  "general",
  "rook", "rook",
  "elephant", "elephant",
  "knight", "knight",
  "pawn", "pawn", "pawn", "pawn",
  "pawn", "pawn", "pawn", "pawn",
];