import type { PieceType } from "../../types/game";

interface ArtworkProps {
  type: PieceType;
}

export function KingArtwork() {
  return (
    <>
      <path d="M29 8h6v7h7v6h-7v5c8 2 13 9 13 17v5H16v-5c0-8 5-15 13-17v-5h-7v-6h7z" />
      <path d="M12 51h40v6H12z" />
      <path className="piece-art-detail" d="M24 42h16M32 30v10" />
      <circle className="piece-art-inlay" cx="32" cy="16" r="2.2" />
    </>
  );
}

export function GeneralArtwork() {
  return (
    <>
      <path d="M16 48c1-8 5-13 11-16-4-3-6-7-6-12 0-8 5-13 11-13s11 5 11 13c0 5-2 9-6 12 6 3 10 8 11 16v4H16z" />
      <path d="M11 52h42v6H11z" />
      <path className="piece-art-detail" d="M24 45c2-5 5-7 8-7s6 2 8 7M27 22h10" />
      <circle className="piece-art-inlay" cx="32" cy="17" r="2" />
    </>
  );
}

export function RookArtwork() {
  return (
    <>
      <path d="M13 10h10v7h6v-7h7v7h6v-7h9v14l-5 5v18H18V29l-5-5z" />
      <path d="M10 50h44v7H10z" />
      <path className="piece-art-detail" d="M23 34h18v11H23zM19 23h26" />
      <path className="piece-art-inlay" d="M27 38h10v3H27z" />
    </>
  );
}

export function ElephantArtwork() {
  return (
    <>
      <path d="M13 45c1-7 5-13 12-16-4-4-6-9-5-14 1-8 7-12 14-11 7 1 11 7 10 15 0 4-2 8-5 11 7 3 11 8 12 15v5H13z" />
      <path d="M10 52h44v6H10z" />
      <path className="piece-art-detail" d="M25 31c1 7-1 11-5 14M36 35c1 5 0 8-3 10M24 19c3 3 7 4 12 2" />
      <path className="piece-art-inlay" d="M18 36l-5 5 8-1M44 37l6 4-8-1" />
    </>
  );
}

export function KnightArtwork() {
  return (
    <>
      <path d="M15 49c2-8 7-13 15-16l-7-7 2-8 8 4 2-13 12 9-2 9c5 5 8 11 8 19v4H15z" />
      <path d="M10 52h46v6H10z" />
      <path className="piece-art-detail" d="M27 32l10 4 10 10M35 20l6 4M43 14l4 4" />
      <circle className="piece-art-inlay" cx="38" cy="25" r="2" />
    </>
  );
}

export function PawnArtwork() {
  return (
    <>
      <circle cx="32" cy="15" r="9" />
      <path d="M26 25h12c0 7 2 12 6 18l4 5H16l4-5c4-6 6-11 6-18z" />
      <path d="M12 51h40v7H12z" />
      <path className="piece-art-detail" d="M25 42h14M28 31h8" />
      <circle className="piece-art-inlay" cx="32" cy="15" r="2" />
    </>
  );
}

export function PieceArtwork({ type }: ArtworkProps) {
  let silhouette;
  switch (type) {
    case "king":
      silhouette = <KingArtwork />;
      break;
    case "general":
      silhouette = <GeneralArtwork />;
      break;
    case "rook":
      silhouette = <RookArtwork />;
      break;
    case "elephant":
      silhouette = <ElephantArtwork />;
      break;
    case "knight":
      silhouette = <KnightArtwork />;
      break;
    case "pawn":
      silhouette = <PawnArtwork />;
      break;
  }

  return (
    <svg
      className="piece-art"
      viewBox="0 0 64 64"
      role="presentation"
      aria-hidden="true"
      focusable="false"
      data-piece-art={type}
    >
      {silhouette}
    </svg>
  );
}
