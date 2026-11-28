import type { UIState } from "../game/engine";
import type { Screen } from "../game/engine";

interface HudProps {
  state: UIState;
  onScreen: (screen: Screen) => void;
}

export default function Hud({ state, onScreen }: HudProps) {
  const fragments = Array.from({ length: state.fragmentsTotal }, (_, i) => i < state.fragments);
  const nodes = Array.from({ length: state.nodesTotal }, (_, i) => i < state.nodes);
  const energy = Math.max(0, Math.min(100, state.energy));

  return (
    <div className="hud">
      <div className="hud-tl">
        <div className="planet-id">
          <span className="planet-dot" style={{ background: state.accent, boxShadow: `0 0 18px ${state.accent}` }} />
          <div>
            <div className="planet-name">{state.planetName}</div>
            <div className="planet-sub">
              {state.planetEpithet} · {state.biome}
            </div>
          </div>
        </div>
        <div className="objective">{state.objective}</div>
        <div className="telemetry">
          <span>G {state.gravity.toFixed(1)} m/s²</span>
          <span className="dot-sep" />
          <span>{state.grounded ? "Surface contact" : state.inSpace ? "Freefall" : "Airborne"}</span>
          <span className="dot-sep" />
          <span>{Math.round(state.speed)} m/s</span>
        </div>
      </div>

      <div className="hud-tr">
        <div className="hud-buttons">
          <button onClick={() => onScreen("journal")}>
            Journal <kbd>J</kbd>
          </button>
          <button onClick={() => onScreen("planets")}>
            Worlds <kbd>M</kbd>
          </button>
          <button onClick={() => onScreen("settings")}>Settings</button>
          <button onClick={() => onScreen("pause")}>
            Pause <kbd>Esc</kbd>
          </button>
        </div>
        <div className="counters">
          <div className="counter">
            <span className="eyebrow">Energy fragments</span>
            <div className="pip-row">
              {fragments.map((on, i) => (
                <span key={i} className={`pip ${on ? "on" : ""}`} style={on ? { background: state.accent } : undefined} />
              ))}
              <b>
                {state.fragments}/{state.fragmentsTotal}
              </b>
            </div>
          </div>
          <div className="counter">
            <span className="eyebrow">Nodes</span>
            <div className="pip-row">
              {nodes.map((on, i) => (
                <span key={i} className={`pip square ${on ? "on" : ""}`} style={on ? { background: state.accent } : undefined} />
              ))}
              <b>
                {state.nodes}/{state.nodesTotal}
              </b>
            </div>
          </div>
          <div className="completion">
            <span>{state.completion}%</span>
            <em>surveyed</em>
          </div>
        </div>
      </div>

      <div className="hud-bl">
        <div className="suit">
          <div className="suit-label">
            <span className="eyebrow">Suit energy</span>
            <b>{Math.round(energy)}%</b>
          </div>
          <div className="suit-bar">
            <span style={{ width: `${energy}%`, background: energy < 35 ? "#ff7a5c" : state.accent }} />
          </div>
        </div>
      </div>

      {state.prompt && <div className="prompt">{state.prompt}</div>}

      <div className={`hud-hint ${state.hint ? "visible" : ""}`}>{state.hint}</div>
    </div>
  );
}
