import type { PlayerColor } from "../types/game";

interface SetupProgressProps {
  activePlayer: PlayerColor | null;
  confirmed: Readonly<Record<PlayerColor, boolean>>;
}

export function SetupProgress({
  activePlayer,
  confirmed,
}: SetupProgressProps) {
  return (
    <section className="progress-card" aria-labelledby="progress-title">
      <div className="card-heading">
        <div>
          <p className="section-kicker">Two-player setup</p>
          <h2 id="progress-title">Setup progress</h2>
        </div>
        <span className="progress-count">
          {Number(confirmed.red) + Number(confirmed.black)} / 2
        </span>
      </div>
      <ol className="progress-steps">
        {(["red", "black"] as const).map((player) => {
          const isActive = activePlayer === player;
          const isConfirmed = confirmed[player];
          const label = player === "red" ? "Red" : "Black";
          return (
            <li
              key={player}
              className={`progress-step${isActive ? " progress-step--active" : ""}${isConfirmed ? " progress-step--confirmed" : ""}`}
            >
              <span className="step-marker" aria-hidden="true">
                {isConfirmed ? "✓" : player === "red" ? "1" : "2"}
              </span>
              <span className="step-copy">
                <strong>{label}</strong>
                <span>
                  {isConfirmed
                    ? "Setup confirmed"
                    : isActive
                      ? "Arranging pieces"
                      : "Waiting"}
                </span>
              </span>
              {isActive ? <span className="turn-indicator">Now</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
