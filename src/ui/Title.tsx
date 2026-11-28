interface TitleProps {
  hasSave: boolean;
  completion: number;
  onContinue: () => void;
  onNew: () => void;
  onWorlds: () => void;
  onSettings: () => void;
  onTutorial: () => void;
  confirmNew: boolean;
  onConfirmNew: () => void;
  onCancelNew: () => void;
}

export default function Title({
  hasSave,
  completion,
  onContinue,
  onNew,
  onWorlds,
  onSettings,
  onTutorial,
  confirmNew,
  onConfirmNew,
  onCancelNew,
}: TitleProps) {
  return (
    <div className="title">
      <header className="title-top">
        <div className="brand">
          <span className="brand-dot" />
          ORBIT <span className="brand-sub">/ planetary survey</span>
        </div>
        <div className="title-meta">
          <span>system 5 · habitable band</span>
          <span className="sep">·</span>
          <span>gravity online</span>
        </div>
      </header>

      <div className="title-main">
        <div className="title-copy">
          <div className="eyebrow">A planetary gravity adventure</div>
          <h1>
            ORBIT
            <span className="title-rule" />
          </h1>
          <p className="lede">
            Five small worlds, each with its own pull. Walk their whole surfaces — over the horizon,
            upside down, beneath — and bring their launch gates back online.
          </p>
          <div className="title-actions">
            <button className="primary" onClick={onContinue} disabled={!hasSave}>
              <span className="k">Continue</span>
              <span className="v">{hasSave ? `Survey ${completion}% complete` : "No expedition saved"}</span>
            </button>
            <button className="secondary" onClick={onNew}>
              <span className="k">New expedition</span>
              <span className="v">Begin on Verdant</span>
            </button>
            <button className="secondary" onClick={onWorlds}>
              <span className="k">The five worlds</span>
              <span className="v">Field notes</span>
            </button>
            <button className="secondary" onClick={onSettings}>
              <span className="k">Settings</span>
              <span className="v">Graphics · audio · view</span>
            </button>
          </div>

          {confirmNew && (
            <div className="confirm">
              <div>
                <b>Erase the current survey?</b>
                <span>Fragments, checkpoints and unlocked worlds will be lost.</span>
              </div>
              <div className="confirm-actions">
                <button className="ghost" onClick={onCancelNew}>
                  Keep it
                </button>
                <button className="danger" onClick={onConfirmNew}>
                  Begin again
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="title-foot">
        <div className="hints">
          <div>
            <span className="eyebrow">Controls</span>
          </div>
          <div>WASD move · mouse look · space jump · shift run · E interact · esc pause</div>
          <button className="link" onClick={onTutorial}>
            How gravity works →
          </button>
        </div>
        <div className="hints right">
          <div className="eyebrow">Session</div>
          <div>Controller supported · mouse + keyboard recommended</div>
          <div className="dim">Turn sound on for the full survey</div>
        </div>
      </footer>

      <div className="title-orbit-label">
        <span />
        <em>live orbital view</em>
      </div>
    </div>
  );
}
