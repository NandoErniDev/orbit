import type { UIState } from "../game/engine";

export default function SettingsBody({
  state,
  onChange,
}: {
  state: UIState;
  onChange: (patch: Partial<UIState["settings"]>) => void;
}) {
  const { settings } = state;
  return (
    <>
      <div className="field">
        <label>Quality</label>
        <div className="segmented">
          {(["low", "medium", "high"] as const).map((q) => (
            <button key={q} className={settings.quality === q ? "active" : ""} onClick={() => onChange({ quality: q })}>
              {q}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label>Bloom</label>
        <button className={`switch ${settings.bloom ? "on" : ""}`} onClick={() => onChange({ bloom: !settings.bloom })}>
          <span />
          {settings.bloom ? "On" : "Off"}
        </button>
      </div>
      <div className="field">
        <label>Shadows</label>
        <button className={`switch ${settings.shadows ? "on" : ""}`} onClick={() => onChange({ shadows: !settings.shadows })}>
          <span />
          {settings.shadows ? "On" : "Off"}
        </button>
      </div>
      <div className="field">
        <label>
          Mouse sensitivity <b>{settings.sensitivity.toFixed(2)}</b>
        </label>
        <input
          type="range"
          min={0.3}
          max={2.2}
          step={0.05}
          value={settings.sensitivity}
          onChange={(e) => onChange({ sensitivity: Number(e.target.value) })}
        />
      </div>
      <div className="field">
        <label>
          Field of view <b>{Math.round(settings.fov)}°</b>
        </label>
        <input
          type="range"
          min={55}
          max={95}
          step={1}
          value={settings.fov}
          onChange={(e) => onChange({ fov: Number(e.target.value) })}
        />
      </div>
      <div className="field">
        <label>
          Volume <b>{Math.round(settings.volume * 100)}%</b>
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={settings.volume}
          onChange={(e) => onChange({ volume: Number(e.target.value) })}
        />
      </div>
      <div className="field">
        <label>Invert look</label>
        <button className={`switch ${settings.invertY ? "on" : ""}`} onClick={() => onChange({ invertY: !settings.invertY })}>
          <span />
          {settings.invertY ? "Inverted" : "Normal"}
        </button>
      </div>
    </>
  );
}
