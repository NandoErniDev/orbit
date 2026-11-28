export interface FrameInput {
  moveX: number;
  moveY: number;
  run: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  lookX: number;
  lookY: number;
  pausePressed: boolean;
  anyPressed: boolean;
}

const MOVE_KEYS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "Space",
  "ShiftLeft",
  "KeyE",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

export class Input {
  enabled = true;
  sensitivity = 1;
  invertY = false;
  locked = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly keys = new Set<string>();
  private readonly pressed = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private gamepadJumpPrev = false;
  private gamepadInteractPrev = false;
  private gamepadPausePrev = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("pointerlockchange", this.onLockChange);
    canvas.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("mousemove", this.onMouseMove);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    if (MOVE_KEYS.has(e.code)) e.preventDefault();
    if (!this.keys.has(e.code)) this.pressed.add(e.code);
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.dragging = false;
  };

  private onLockChange = () => {
    this.locked = document.pointerLockElement === this.canvas;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return;
    this.dragging = true;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    if (!this.locked) this.requestLock();
  };

  private onMouseUp = () => {
    this.dragging = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.enabled) return;
    if (this.locked) {
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    } else if (this.dragging) {
      this.lookX += e.clientX - this.lastPointer.x;
      this.lookY += e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    }
  };

  requestLock() {
    if (document.pointerLockElement === this.canvas) return;
    try {
      const result = this.canvas.requestPointerLock() as unknown as Promise<void> | void;
      if (result && typeof (result as Promise<void>).catch === "function") {
        (result as Promise<void>).catch(() => {
          /* pointer lock can be denied; drag look still works */
        });
      }
    } catch {
      /* ignore */
    }
  }

  releaseLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  key(code: string) {
    return this.keys.has(code);
  }

  consume(code: string) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  sample(): FrameInput {
    const gamepad = navigator.getGamepads?.().find((g) => g && g.connected) ?? null;
    let moveX = (this.key("KeyD") || this.key("ArrowRight") ? 1 : 0) - (this.key("KeyA") || this.key("ArrowLeft") ? 1 : 0);
    let moveY = (this.key("KeyW") || this.key("ArrowUp") ? 1 : 0) - (this.key("KeyS") || this.key("ArrowDown") ? 1 : 0);
    let run = this.key("ShiftLeft") || this.key("ShiftRight");
    let jumpHeld = this.key("Space");
    let jumpPressed = this.consume("Space");
    let interactPressed = this.consume("KeyE");
    let pausePressed = this.consume("Escape");
    let anyPressed = this.pressed.size > 0;
    let lookX = this.lookX;
    let lookY = this.lookY;

    if (gamepad && this.enabled) {
      const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : v);
      const ax = dead(gamepad.axes[0] ?? 0);
      const ay = dead(gamepad.axes[1] ?? 0);
      if (ax || ay) {
        moveX = ax;
        moveY = -ay;
      }
      const rx = dead(gamepad.axes[2] ?? 0);
      const ry = dead(gamepad.axes[3] ?? 0);
      if (rx || ry) {
        lookX += rx * 16;
        lookY += ry * 16;
      }
      const jump = Boolean(gamepad.buttons[0]?.pressed);
      const interact = Boolean(gamepad.buttons[2]?.pressed);
      const pause = Boolean(gamepad.buttons[9]?.pressed);
      run = run || Boolean(gamepad.buttons[6]?.pressed) || Boolean(gamepad.buttons[7]?.pressed);
      jumpHeld = jumpHeld || jump;
      if (jump && !this.gamepadJumpPrev) jumpPressed = true;
      if (interact && !this.gamepadInteractPrev) interactPressed = true;
      if (pause && !this.gamepadPausePrev) pausePressed = true;
      this.gamepadJumpPrev = jump;
      this.gamepadInteractPrev = interact;
      this.gamepadPausePrev = pause;
    }

    this.lookX = 0;
    this.lookY = 0;
    this.pressed.clear();

    if (!this.enabled) {
      moveX = 0;
      moveY = 0;
      jumpPressed = false;
      interactPressed = false;
      pausePressed = false;
      run = false;
    }

    return {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveY: Math.max(-1, Math.min(1, moveY)),
      run,
      jumpHeld,
      jumpPressed,
      interactPressed,
      lookX,
      lookY,
      pausePressed,
      anyPressed,
    };
  }

  dispose() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    this.canvas.removeEventListener("mousedown", this.onMouseDown);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("mousemove", this.onMouseMove);
  }
}
