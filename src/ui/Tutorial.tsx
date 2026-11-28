export default function Tutorial({
  onBegin,
  onClose,
  replay = false,
  titleScreen = false,
}: {
  onBegin: () => void;
  onClose: () => void;
  replay?: boolean;
  titleScreen?: boolean;
}) {
  return (
    <div className="panel-backdrop tutorial-backdrop">
      <div className="tutorial">
        <header className="tutorial-head">
          <div>
            <div className="eyebrow">{replay ? "Field manual" : "Before you step outside"}</div>
            <h2>Gravity is local here.</h2>
          </div>
          {titleScreen && (
            <button className="ghost" onClick={onClose}>
              Close
            </button>
          )}
        </header>

        <div className="tutorial-grid">
          <article>
            <span className="num">01</span>
            <h3>Walk the whole world</h3>
            <p>
              Every planet pulls you toward its centre. Keep walking and you will pass over the horizon,
              down the far side, and back to where you started — upside down the entire time.
            </p>
            <div className="keys">
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd>
              <span>move along the surface</span>
            </div>
          </article>
          <article>
            <span className="num">02</span>
            <h3>Leap, don't fall</h3>
            <p>
              Jumping is a small orbit. Gravity weakens with distance, so a running jump carries much
              farther than it looks. Shift to build speed; Space to leave the ground.
            </p>
            <div className="keys">
              <kbd>Shift</kbd>
              <span>run</span>
              <kbd>Space</kbd>
              <span>jump</span>
            </div>
          </article>
          <article>
            <span className="num">03</span>
            <h3>Wake the gate</h3>
            <p>
              Recover the five energy fragments on each world and activate its three nodes with{" "}
              <kbd>E</kbd>. The launch gate then opens, and the next world appears on the chart.
            </p>
            <div className="keys">
              <kbd>E</kbd>
              <span>interact</span>
              <kbd>J</kbd>
              <span>journal</span>
              <kbd>M</kbd>
              <span>worlds</span>
            </div>
          </article>
          <article>
            <span className="num">04</span>
            <h3>Read the sky</h3>
            <p>
              Look for the glint of a fragment, the tall shapes of a ruin, and the gate's vertical beam.
              One fragment on every world is hidden far from the others. The percentage is optional —
              the view is not.
            </p>
            <div className="keys">
              <kbd>Mouse</kbd>
              <span>look</span>
              <kbd>Esc</kbd>
              <span>pause</span>
            </div>
          </article>
        </div>

        <footer className="tutorial-foot">
          <span>Controller: left stick move · right stick look · A jump · X interact · Start pause</span>
          <button className="primary" onClick={onBegin}>
            {replay ? "Back to the survey" : "Step onto the surface"}
          </button>
        </footer>
      </div>
    </div>
  );
}
