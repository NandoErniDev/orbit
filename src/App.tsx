import { useEffect, useRef, useState } from "react";
import { OrbitGame, type Screen, type UIState } from "./game/engine";
import { DEFAULT_SETTINGS, loadSave } from "./game/save";
import type { PlanetId } from "./game/planets";
import Title from "./ui/Title";
import Hud from "./ui/Hud";
import Toasts from "./ui/Toasts";
import { Panels, TitleWorlds } from "./ui/Panels";
import Tutorial from "./ui/Tutorial";
import SettingsBody from "./ui/Settings";

const emptyCards = (): UIState["cards"] => [
  { id: "verdant", name: "Verdant", epithet: "The Overgrown", biome: "Forest world", accent: "#91f0a4", unlocked: true, fragments: 0, nodes: 0, challenge: false, secret: false, lore: "" },
  { id: "dune", name: "Dune", epithet: "The Patient", biome: "Desert world", accent: "#ffc978", unlocked: false, fragments: 0, nodes: 0, challenge: false, secret: false, lore: "" },
  { id: "nivalis", name: "Nivalis", epithet: "The Quiet", biome: "Ice world", accent: "#9fe9ff", unlocked: false, fragments: 0, nodes: 0, challenge: false, secret: false, lore: "" },
  { id: "vulcan", name: "Vulcan", epithet: "The Furnace", biome: "Volcanic world", accent: "#ff7238", unlocked: false, fragments: 0, nodes: 0, challenge: false, secret: false, lore: "" },
  { id: "machina", name: "Machina", epithet: "The Remembering", biome: "Artificial world", accent: "#5fe8f2", unlocked: false, fragments: 0, nodes: 0, challenge: false, secret: false, lore: "" },
];

const initialState: UIState = {
  mode: "loading",
  screen: null,
  travelMode: false,
  planetName: "The Drift",
  planetEpithet: "Five small worlds",
  biome: "Orbital system",
  accent: "#8fe9ff",
  gravity: 0,
  fragments: 0,
  fragmentsTotal: 5,
  nodes: 0,
  nodesTotal: 3,
  challenge: false,
  energy: 100,
  grounded: true,
  inSpace: false,
  prompt: null,
  objective: "Choose an expedition",
  completion: 0,
  cards: emptyCards(),
  settings: DEFAULT_SETTINGS,
  hasSave: false,
  tutorialSeen: true,
  toasts: [],
  fade: 0,
  hazard: false,
  speed: 0,
  hint: "",
  launching: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<OrbitGame | null>(null);
  const [state, setState] = useState<UIState>(initialState);
  const [titlePanel, setTitlePanel] = useState<"settings" | "worlds" | "tutorial" | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;
    const game = new OrbitGame(canvasRef.current, { onState: setState });
    gameRef.current = game;
    void game.boot();
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (game.mode !== "playing" || game.screen !== null) return;
      if (event.code === "KeyJ") game.setScreen("journal");
      if (event.code === "KeyM") game.setScreen("planets");
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      game.dispose();
    };
  }, []);

  const game = gameRef.current;
  const hasSave = state.mode === "loading" ? loadSave() !== null : state.hasSave;

  const openSettings = (screen: Screen = "settings") => game?.setScreen(screen);
  const close = () => game?.setScreen(null);
  const travel = (id: PlanetId) => game?.travelTo(id);

  return (
    <div className="app">
      <div className="stage">
        <canvas ref={canvasRef} className="scene" />
        <div className="stage-vignette" />
        <div className="stage-grain" />
      </div>

      {state.mode === "loading" && (
        <div className="loading">
          <div className="loading-mark">ORBIT</div>
          <div className="loading-bar">
            <span />
          </div>
          <div className="loading-label">Calibrating gravity fields</div>
        </div>
      )}

      {state.mode === "title" && (
        <Title
          hasSave={hasSave}
          completion={state.completion}
          onContinue={() => game?.continueGame()}
          onNew={() => {
            if (hasSave) setConfirmNew(true);
            else game?.newGameFromMenu();
          }}
          onWorlds={() => setTitlePanel("worlds")}
          onSettings={() => setTitlePanel("settings")}
          onTutorial={() => setTitlePanel("tutorial")}
          confirmNew={confirmNew}
          onConfirmNew={() => {
            setConfirmNew(false);
            game?.newGameFromMenu();
          }}
          onCancelNew={() => setConfirmNew(false)}
        />
      )}

      {state.mode === "playing" && (
        <>
          <Hud state={state} onScreen={(screen) => game?.setScreen(screen)} />
          <Toasts toasts={state.toasts} accent={state.accent} />
          {state.screen === "tutorial" ? (
            <Tutorial
              onBegin={() => {
                if (!game) return;
                if (state.tutorialSeen) game.setScreen(null);
                else game.dismissTutorial();
              }}
              onClose={() => game?.setScreen(null)}
              replay={state.tutorialSeen}
            />
          ) : (
            <Panels
              state={state}
              onClose={close}
              onNavigate={(screen) => openSettings(screen)}
              onTravel={travel}
              onQuit={() => game?.quitToTitle()}
              onNew={() => {
                game?.newGameFromMenu();
              }}
            />
          )}
          <div className={`hazard-flash ${state.hazard ? "on" : ""}`} />
          <div className={`launch-speed ${state.launching && !state.grounded ? "on" : ""}`} />
        </>
      )}

      {titlePanel && state.mode === "title" && (
        <>
          {titlePanel === "worlds" && (
            <TitleWorlds cards={state.cards} onClose={() => setTitlePanel(null)} />
          )}
          {titlePanel === "settings" && (
            <div className="panel-backdrop" onClick={() => setTitlePanel(null)}>
              <div className="panel panel-narrow" onClick={(e) => e.stopPropagation()}>
                <header className="panel-head">
                  <div>
                    <div className="eyebrow">Configuration</div>
                    <h2>Settings</h2>
                  </div>
                  <button className="ghost" onClick={() => setTitlePanel(null)}>
                    Close
                  </button>
                </header>
                {game && (
                  <div className="settings-grid">
                    <SettingsBody state={state} onChange={(patch) => game.updateSettings(patch)} />
                  </div>
                )}
              </div>
            </div>
          )}
          {titlePanel === "tutorial" && (
            <Tutorial
              onBegin={() => setTitlePanel(null)}
              onClose={() => setTitlePanel(null)}
              replay
              titleScreen
            />
          )}
        </>
      )}
    </div>
  );
}


