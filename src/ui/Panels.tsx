import { useState } from "react";
import type { PlanetCard, Screen, UIState } from "../game/engine";
import type { PlanetId } from "../game/planets";
import SettingsBody from "./Settings";

interface PanelsProps {
  state: UIState;
  onClose: () => void;
  onNavigate: (screen: Screen) => void;
  onTravel: (id: PlanetId) => void;
  onQuit: () => void;
  onNew: () => void;
}

function Pips({ total, filled, accent, square = false }: { total: number; filled: number; accent: string; square?: boolean }) {
  return (
    <div className="pip-row">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`pip ${square ? "square" : ""} ${i < filled ? "on" : ""}`}
          style={i < filled ? { background: accent } : undefined}
        />
      ))}
    </div>
  );
}

export function WorldCard({
  card,
  index,
  current,
  travelMode,
  onTravel,
  readonly,
}: {
  card: PlanetCard;
  index: number;
  current: boolean;
  travelMode: boolean;
  onTravel?: (id: PlanetId) => void;
  readonly?: boolean;
}) {
  return (
    <article
      className={`world-card ${card.unlocked ? "" : "locked"} ${current ? "current" : ""}`}
      style={{ ["--accent" as string]: card.accent }}
    >
      <div className="world-accent" />
      <header>
        <span className="world-index">{String(index + 1).padStart(2, "0")}</span>
        <div>
          <h3>{card.name}</h3>
          <em>{card.epithet}</em>
        </div>
      </header>
      <div className="world-biome">{card.biome}</div>
      <div className="world-stats">
        <div>
          <span className="eyebrow">Fragments</span>
          <Pips total={5} filled={card.fragments} accent={card.accent} />
        </div>
        <div>
          <span className="eyebrow">Nodes</span>
          <Pips total={3} filled={card.nodes} accent={card.accent} square />
        </div>
        <div className="world-secret">
          <span className={`secret-mark ${card.secret ? "found" : ""}`} />
          <span>{card.secret ? "Secret found" : "Secret undiscovered"}</span>
        </div>
      </div>
      {card.challenge && <div className="world-ready">Gate online</div>}
      {!readonly && onTravel && (
        <button
          className={`world-action ${current ? "current" : ""}`}
          disabled={!card.unlocked || current || !travelMode}
          onClick={() => onTravel(card.id)}
        >
          {!card.unlocked
            ? "Sealed"
            : current
              ? "You are here"
              : travelMode
                ? "Launch here"
                : "Reach a launch gate"}
        </button>
      )}
      {readonly && <div className="world-readonly">{card.unlocked ? "Chart recorded" : "Beyond the current chart"}</div>}
    </article>
  );
}

export function TitleWorlds({ cards, onClose }: { cards: PlanetCard[]; onClose: () => void }) {
  return (
    <div className="panel-backdrop" onClick={onClose}>
      <div className="panel panel-wide" onClick={(e) => e.stopPropagation()}>
        <header className="panel-head">
          <div>
            <div className="eyebrow">Field notes · five worlds</div>
            <h2>The known system</h2>
          </div>
          <button className="ghost" onClick={onClose}>
            Close
          </button>
        </header>
        <p className="panel-lede">
          Each world pulls with its own strength. A launch gate on every surface opens the next route —
          and the chart only grows as you wake them.
        </p>
        <div className="world-grid">
          {cards.map((card, index) => (
            <WorldCard key={card.id} card={card} index={index} current={false} travelMode={false} readonly />
          ))}
        </div>
      </div>
    </div>
  );
}

export function Panels({ state, onClose, onNavigate, onTravel, onQuit, onNew }: PanelsProps) {
  const [confirmNew, setConfirmNew] = useState(false);
  if (!state.screen) return null;
  const currentIndex = state.cards.findIndex((c) => c.name === state.planetName);

  if (state.screen === "tutorial") return null;

  return (
    <div className="panel-backdrop" onClick={onClose}>
      {state.screen === "pause" && (
        <div className="panel panel-narrow" onClick={(e) => e.stopPropagation()}>
          <header className="panel-head">
            <div>
              <div className="eyebrow">Paused · suit stable</div>
              <h2>{state.planetName}</h2>
            </div>
            <button className="ghost" onClick={onClose}>
              Resume
            </button>
          </header>
          <div className="pause-stats">
            <div>
              <span>Survey</span>
              <b>{state.completion}%</b>
            </div>
            <div>
              <span>Fragments</span>
              <b>
                {state.fragments}/{state.fragmentsTotal}
              </b>
            </div>
            <div>
              <span>Nodes</span>
              <b>
                {state.nodes}/{state.nodesTotal}
              </b>
            </div>
          </div>
          <div className="pause-actions">
            <button className="primary" onClick={onClose}>
              Resume expedition
            </button>
            <button className="secondary" onClick={() => onNavigate("planets")}>
              The five worlds
            </button>
            <button className="secondary" onClick={() => onNavigate("journal")}>
              Field journal
            </button>
            <button className="secondary" onClick={() => onNavigate("settings")}>
              Settings
            </button>
            <button className="secondary" onClick={() => onNavigate("tutorial")}>
              How gravity works
            </button>
            <button className="secondary" onClick={() => setConfirmNew(true)}>
              New expedition
            </button>
            <button className="ghost" onClick={onQuit}>
              Quit to title
            </button>
          </div>
          {confirmNew && (
            <div className="confirm inline">
              <div>
                <b>Erase this survey?</b>
                <span>All fragments, nodes and unlocked routes will be lost.</span>
              </div>
              <div className="confirm-actions">
                <button className="ghost" onClick={() => setConfirmNew(false)}>
                  Keep it
                </button>
                <button className="danger" onClick={onNew}>
                  Begin again
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {state.screen === "planets" && (
        <div className="panel panel-wide" onClick={(e) => e.stopPropagation()}>
          <header className="panel-head">
            <div>
              <div className="eyebrow">Chart · {state.cards.filter((c) => c.unlocked).length} of 5 routes</div>
              <h2>The five worlds</h2>
            </div>
            <button className="ghost" onClick={onClose}>
              Close
            </button>
          </header>
          <p className="panel-lede">
            {state.travelMode
              ? "The gate is holding a stable corridor. Choose a world you have unlocked."
              : "Routes can only be flown from a launch gate. Wake this world's three nodes, then travel from the gate."}
          </p>
          <div className="world-grid">
            {state.cards.map((card, index) => (
              <WorldCard
                key={card.id}
                card={card}
                index={index}
                current={index === currentIndex}
                travelMode={state.travelMode}
                onTravel={onTravel}
              />
            ))}
          </div>
        </div>
      )}

      {state.screen === "journal" && (
        <div className="panel panel-wide" onClick={(e) => e.stopPropagation()}>
          <header className="panel-head">
            <div>
              <div className="eyebrow">Field journal · {state.completion}% surveyed</div>
              <h2>What the worlds keep</h2>
            </div>
            <button className="ghost" onClick={onClose}>
              Close
            </button>
          </header>
          <div className="journal">
            {state.cards.map((card, index) => (
              <article key={card.id} className={`journal-entry ${card.unlocked ? "" : "locked"}`} style={{ ["--accent" as string]: card.accent }}>
                <div className="journal-index">{String(index + 1).padStart(2, "0")}</div>
                <div className="journal-body">
                  <h3>
                    {card.name} <em>{card.epithet}</em>
                  </h3>
                  <p>{card.unlocked ? card.lore : "No survey data. Wake the previous world's gate to chart this route."}</p>
                  <div className="journal-meta">
                    <span>{card.fragments}/5 fragments</span>
                    <span>{card.nodes}/3 nodes</span>
                    <span className={card.secret ? "gold" : ""}>{card.secret ? "Hidden fragment recovered" : "One hidden fragment"}</span>
                    <span>{card.challenge ? "Gate online" : "Gate sealed"}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {state.screen === "settings" && (
        <div className="panel panel-narrow" onClick={(e) => e.stopPropagation()}>
          <header className="panel-head">
            <div>
              <div className="eyebrow">Configuration</div>
              <h2>Settings</h2>
            </div>
            <button className="ghost" onClick={onClose}>
              Close
            </button>
          </header>
          <div className="settings-grid">
            <SettingsBody state={state} onChange={(patch) => window.__orbit?.updateSettings(patch)} />
          </div>
        </div>
      )}
    </div>
  );
}
