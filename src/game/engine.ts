import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Planet } from "./planet";
import { PLANETS, PLANET_BY_ID, dirFromLatLon, nextPlanet } from "./planets";
import type { PlanetDef, PlanetId } from "./planets";
import { Player } from "./player";
import { SpaceSky } from "./sky";
import { Input, type FrameInput } from "./input";
import { Sound } from "./audio";
import {
  DEFAULT_SETTINGS,
  completion,
  emptyProgress,
  loadSave,
  newSave,
  writeSave,
  clearSave,
  type OrbitSave,
  type PlanetProgress,
  type Settings,
} from "./save";
import { clamp, smoothstep } from "./noise";

export type Screen = null | "pause" | "settings" | "planets" | "journal" | "tutorial";

export interface Toast {
  id: number;
  kicker: string;
  title: string;
  body?: string;
  tone: "discovery" | "collect" | "warn" | "system";
}

export interface PlanetCard {
  id: PlanetId;
  name: string;
  epithet: string;
  biome: string;
  accent: string;
  unlocked: boolean;
  fragments: number;
  nodes: number;
  challenge: boolean;
  secret: boolean;
  lore: string;
}

export interface UIState {
  mode: "loading" | "title" | "playing";
  screen: Screen;
  travelMode: boolean;
  planetName: string;
  planetEpithet: string;
  biome: string;
  accent: string;
  gravity: number;
  fragments: number;
  fragmentsTotal: number;
  nodes: number;
  nodesTotal: number;
  challenge: boolean;
  energy: number;
  grounded: boolean;
  inSpace: boolean;
  prompt: string | null;
  objective: string;
  completion: number;
  cards: PlanetCard[];
  settings: Settings;
  hasSave: boolean;
  tutorialSeen: boolean;
  toasts: Toast[];
  fade: number;
  hazard: boolean;
  speed: number;
  hint: string;
  launching: boolean;
}

interface Hooks {
  onState: (state: UIState) => void;
}

const SUN_DIR = new THREE.Vector3(1, 0.42, 0.26).normalize();
const UP_Y = new THREE.Vector3(0, 1, 0);
const WALK = 6.2;
const RUN = 11.4;
const JUMP = 13.4;
const WALK_RADIUS = 2.4;

export class OrbitGame {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly input: Input;
  readonly sound = new Sound();

  planets: Planet[] = [];
  player!: Player;
  sky!: SpaceSky;

  mode: "loading" | "title" | "playing" = "loading";
  screen: Screen = null;
  travelMode = false;
  settings: Settings = { ...DEFAULT_SETTINGS };
  save: OrbitSave = newSave();
  hasSave = false;
  currentPlanet: Planet = null as unknown as Planet;
  completionValue = 0;

  private hooks: Hooks;
  private readonly clock = new THREE.Clock();
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly trail: THREE.Line;
  private readonly trailPositions: Float32Array;
  private trailCount = 0;
  private readonly toasts: Toast[] = [];
  private toastSeq = 1;
  private toastTimer = 0;

  private elapsed = 0;
  private uiTimer = 0;
  private cameraYaw = 0;
  private cameraPitch = 0.24;
  private cameraDistance = 9.2;
  private readonly cameraUp = new THREE.Vector3(0, 1, 0);
  private pitchSmooth = 0.24;
  private fade = 0;
  private fadeTarget = 0;
  private fadeTimer = 0;
  private pendingTravel: PlanetId | null = null;
  private hazardFlash = 0;
  private launching = false;
  private launchIgnore: Planet | null = null;
  private launchIgnoreTimer = 0;
  private launchTarget: Planet | null = null;
  private prompt: string | null = null;
  private nearestNode = -1;
  private nearPad = false;
  private nearCheckpoint = false;
  private lastGround: Planet | null = null;
  private fallTimer = 0;
  private trailActive = false;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly debris: { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3 }[] = [];
  private readonly tmp = {
    v1: new THREE.Vector3(),
    v2: new THREE.Vector3(),
    v3: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    m: new THREE.Matrix4(),
  };

  constructor(canvas: HTMLCanvasElement, hooks: Hooks) {
    this.hooks = hooks;
    (window as unknown as { __orbit?: OrbitGame }).__orbit = this;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x03050a, 1);

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.08, 9000);
    this.camera.position.set(0, 80, 320);
    this.camera.up.copy(UP_Y);

    this.ambient = new THREE.AmbientLight(0x2b3d55, 0.62);
    this.scene.add(this.ambient);
    this.hemiLight = new THREE.HemisphereLight(0x4a6a92, 0x0a0d12, 0.6);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xfff1da, 2.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.camera.left = -38;
    this.sunLight.shadow.camera.right = 38;
    this.sunLight.shadow.camera.top = 38;
    this.sunLight.shadow.camera.bottom = -38;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Planet-shine: a shadowless fill from the viewer's side so the night
    // hemisphere of every world stays readable without losing the sun's shape.
    this.fillLight = new THREE.DirectionalLight(0x9fc4ff, 1.05);
    this.fillLight.castShadow = false;
    this.scene.add(this.fillLight);
    this.scene.add(this.fillLight.target);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.62, 0.7, 0.82);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    const trailGeo = new THREE.BufferGeometry();
    this.trailPositions = new Float32Array(90 * 3);
    trailGeo.setAttribute("position", new THREE.BufferAttribute(this.trailPositions, 3));
    trailGeo.setDrawRange(0, 0);
    this.trail = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({
        color: 0x8fe9ff,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    this.scene.add(this.trail);

    this.input = new Input(canvas);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("keydown", this.onPanelKey);
    window.addEventListener("resize", this.resize);
    this.resize();
    const existing = loadSave();
    if (existing) {
      this.save = existing;
      this.settings = { ...DEFAULT_SETTINGS, ...existing.settings };
      this.hasSave = true;
      this.completionValue = completion(existing);
    }
    this.hooks.onState(this.buildState());
  }

  async boot() {
    await this.buildWorld();
    this.applySettings();
    this.mode = "title";
    this.input.enabled = false;
    this.renderer.setAnimationLoop(this.tick);
    this.emit();
  }

  private async buildWorld() {
    this.sky = new SpaceSky({ sunDirection: SUN_DIR });
    this.scene.add(this.sky.group);

    for (const def of PLANETS) {
      const planet = new Planet(def);
      this.planets.push(planet);
      this.scene.add(planet.group);
    }

    const template = await this.loadAstronaut();
    this.player = new Player(template);
    this.player.model.root.visible = false;
    this.scene.add(this.player.model.root);

    this.buildDebris();
    this.currentPlanet = this.planets[0];
    this.applyProgress();
  }

  /** Loose survey debris that always falls toward the nearest world. */
  private buildDebris() {
    const geo = new THREE.DodecahedronGeometry(0.22, 0);
    for (const planet of this.planets) {
      const material = new THREE.MeshStandardMaterial({
        color: 0x2a323a,
        emissive: new THREE.Color(planet.def.colors.accent),
        emissiveIntensity: 0.5,
        metalness: 0.55,
        roughness: 0.4,
      });
      for (let i = 0; i < 5; i++) {
        const lat = planet.def.spawn[0] + (Math.random() - 0.5) * 24;
        const lon = planet.def.spawn[1] + (Math.random() - 0.5) * 24;
        const dir = dirFromLatLon(lat, lon);
        const pos = planet.worldPosition(dir, 3 + Math.random() * 4);
        const mesh = new THREE.Mesh(geo, material);
        mesh.scale.setScalar(0.8 + Math.random() * 0.7);
        mesh.castShadow = true;
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.debris.push({ mesh, pos, vel: new THREE.Vector3() });
      }
    }
  }

  private updateDebris(dt: number) {
    for (const shard of this.debris) {
      if (shard.pos.distanceToSquared(this.player.position) > 140 * 140) continue;
      const { gravity, dominant } = this.gravityAt(shard.pos);
      shard.vel.addScaledVector(gravity, dt);
      shard.pos.addScaledVector(shard.vel, dt);
      if (dominant) {
        const local = shard.pos.clone().sub(dominant.center);
        const dir = local.clone().normalize();
        const surface = dominant.surfaceRadius(dir);
        if (local.length() < surface + 0.16) {
          shard.pos.copy(dominant.center).addScaledVector(dir, surface + 0.16);
          const radial = shard.vel.dot(dir);
          if (radial < 0) shard.vel.addScaledVector(dir, -radial * 1.3);
          shard.vel.multiplyScalar(0.55);
          if (shard.vel.length() < 0.9) shard.vel.set(0, 0, 0);
        }
      }
      const push = shard.pos.clone().sub(this.player.position);
      if (this.player.grounded && push.lengthSq() < 1.2 * 1.2 && push.lengthSq() > 1e-6) {
        shard.vel.addScaledVector(push.normalize(), 2.4);
      }
      shard.mesh.position.copy(shard.pos);
      const spin = shard.vel.length() * dt * 3;
      shard.mesh.rotation.x += spin;
      shard.mesh.rotation.z += spin * 0.7;
    }
  }

  private loadAstronaut(): Promise<THREE.Object3D | null> {
    return new Promise((resolve) => {
      const loader = new GLTFLoader();
      loader.load(
        `${import.meta.env.BASE_URL}models/astronaut.gltf`,
        (gltf) => resolve(gltf.scene),
        undefined,
        () => resolve(null),
      );
    });
  }

  // ---------------------------------------------------------------- controls

  private onPanelKey = (event: KeyboardEvent) => {
    if (this.mode !== "playing") return;
    if (event.code === "KeyJ") this.setScreen(this.screen === "journal" ? null : "journal");
    if (event.code === "KeyM") this.setScreen(this.screen === "planets" ? null : "planets");
  };

  private onWheel = (event: WheelEvent) => {
    if (this.mode !== "playing" || this.screen) return;
    event.preventDefault();
    this.cameraDistance = clamp(this.cameraDistance + event.deltaY * 0.008, 5.5, 15);
  };

  private resize = () => {
    const parent = this.renderer.domElement.parentElement;
    const width = Math.max(320, parent?.clientWidth ?? window.innerWidth);
    const height = Math.max(240, parent?.clientHeight ?? window.innerHeight);
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };

  private pixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    if (this.settings.quality === "low") return 1;
    if (this.settings.quality === "medium") return Math.min(dpr, 1.35);
    return Math.min(dpr, 1.8);
  }

  private applySettings() {
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.sunLight.castShadow = this.settings.shadows;
    this.bloomPass.enabled = this.settings.bloom;
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.sound.setVolume(this.settings.volume);
    this.resize();
    this.emit();
  }

  updateSettings(patch: Partial<Settings>, persist = true) {
    this.settings = { ...this.settings, ...patch };
    this.save.settings = { ...this.settings };
    this.applySettings();
    if (persist) this.persist();
  }

  // ---------------------------------------------------------------- lifecycle

  startNew(planetId: PlanetId = "verdant") {
    this.sound.init();
    this.settings = { ...this.settings };
    this.save = newSave(this.settings);
    this.save.planet = planetId;
    this.hasSave = true;
    this.mode = "playing";
    this.screen = this.save.tutorialSeen ? null : "tutorial";
    this.travelMode = false;
    this.input.enabled = this.screen === null;
    this.applyProgress();
    this.spawnOn(planetId);
    this.persist();
    this.sound.setAmbience(planetId);
    this.emit();
    if (this.screen === null) this.input.requestLock();
  }

  continueGame() {
    const save = loadSave();
    this.sound.init();
    if (!save) {
      this.startNew();
      return;
    }
    this.save = save;
    this.settings = { ...DEFAULT_SETTINGS, ...save.settings };
    this.applySettings();
    this.mode = "playing";
    this.screen = null;
    this.travelMode = false;
    this.input.enabled = true;
    this.applyProgress();
    const planet = PLANET_BY_ID[this.save.planet] ?? PLANET_BY_ID.verdant;
    this.spawnOn(planet.id, this.save.position);
    this.sound.setAmbience(planet.id);
    this.persist();
    this.emit();
    this.input.requestLock();
  }

  quitToTitle() {
    this.persist();
    this.mode = "title";
    this.screen = null;
    this.travelMode = false;
    this.input.enabled = false;
    this.input.releaseLock();
    this.player.model.root.visible = false;
    this.fade = 0;
    this.fadeTarget = 0;
    this.sound.setAmbience("space");
    this.emit();
  }

  setScreen(screen: Screen, travel = false) {
    if (screen && this.mode !== "playing") return;
    this.screen = screen;
    this.travelMode = travel;
    this.input.enabled = screen === null;
    if (screen) this.input.releaseLock();
    else if (this.mode === "playing") this.input.requestLock();
    this.emit();
  }

  setTravelMode(on: boolean) {
    this.travelMode = on;
    this.emit();
  }

  closeScreen() {
    this.setScreen(null);
  }

  togglePause() {
    if (this.mode !== "playing") return;
    if (this.screen === null) this.setScreen("pause");
    else this.setScreen(null);
  }

  // ---------------------------------------------------------------- spawning

  private spawnOn(planetId: PlanetId, savedPosition?: [number, number, number]) {
    const planet = PLANET_BY_ID[planetId] ? this.planetFor(planetId) : this.planets[0];
    this.currentPlanet = planet;
    const progress = this.save.progress[planetId];
    const dir = dirFromLatLon(planet.def.checkpoint[0], planet.def.checkpoint[1]);
    const spawnDir = dirFromLatLon(planet.def.spawn[0], planet.def.spawn[1]);
    let position = planet.worldPosition(spawnDir, 0.05);
    if (savedPosition) {
      const candidate = new THREE.Vector3(...savedPosition);
      const local = candidate.clone().sub(planet.center);
      const dirSaved = local.clone().normalize();
      if (Math.abs(local.length() - planet.surfaceRadius(dirSaved)) < 1.2) {
        position = candidate;
      }
    }
    const up = position.clone().sub(planet.center).normalize();
    this.player.position.copy(position);
    this.player.up.copy(up);
    this.player.velocity.set(0, 0, 0);
    this.player.grounded = true;
    this.player.planetId = planetId;
    this.player.energy = 100;
    this.player.model.root.visible = true;
    this.player.faceDirection(this.tangentFrom(up, new THREE.Vector3(0, 0, 1)), true);
    this.cameraUp.copy(up);
    this.cameraYaw = this.yawFor(up, new THREE.Vector3(0, -1, 0));
    this.cameraPitch = 0.26;
    this.pitchSmooth = 0.26;
    this.cameraDistance = 9.2;
    this.snapCamera();
    this.save.planet = planetId;
    this.save.position = [position.x, position.y, position.z];
    if (progress.checkpoint) {
      this.lastGround = planet;
    }
  }

  private planetFor(id: PlanetId) {
    return this.planets.find((p) => p.def.id === id) ?? this.planets[0];
  }

  private tangentFrom(up: THREE.Vector3, preferred: THREE.Vector3) {
    const tangent = preferred.clone().projectOnPlane(up);
    if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0).projectOnPlane(up);
    return tangent.normalize();
  }

  private yawFor(up: THREE.Vector3, preferred: THREE.Vector3) {
    const forward = this.player.frame(0).forward;
    const target = this.tangentFrom(up, preferred);
    // Yaw measured in the same basis the player frame uses.
    const reference = Math.abs(up.y) > 0.94 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const east = new THREE.Vector3().crossVectors(reference, up).normalize();
    const north = new THREE.Vector3().crossVectors(up, east).normalize();
    void forward;
    return Math.atan2(target.dot(east), target.dot(north));
  }

  private snapCamera() {
    const up = this.cameraUp;
    const forward = this.player.frame(this.cameraYaw).forward;
    const target = this.player.position.clone().addScaledVector(up, 1.5);
    const desired = target
      .clone()
      .addScaledVector(forward, -Math.cos(this.cameraPitch) * this.cameraDistance)
      .addScaledVector(up, Math.sin(this.cameraPitch) * this.cameraDistance + 0.2);
    this.keepCameraOutside(desired);
    this.keepCameraClear(target, desired);
    this.camera.position.copy(desired);
    this.camera.up.copy(up);
    this.player.model.root.visible = true;
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(target);
  }

  // ---------------------------------------------------------------- progress

  private progressOf(id: PlanetId): PlanetProgress {
    if (!this.save.progress[id]) this.save.progress[id] = emptyProgress();
    return this.save.progress[id];
  }

  private applyProgress() {
    for (const planet of this.planets) {
      const progress = this.progressOf(planet.def.id);
      planet.fragments.forEach((_, i) => {
        planet.setFragmentCollected(i);
        const frag = planet.fragments[i];
        frag.collected = Boolean(progress.fragments[i]);
        frag.mesh.visible = !frag.collected;
      });
      planet.nodes.forEach((_, i) => planet.setNodeActive(i, Boolean(progress.nodes[i])));
      planet.setCheckpointActive(Boolean(progress.checkpoint));
      planet.setPadUnlocked(Boolean(progress.challenge));
    }
    this.completionValue = completion(this.save);
  }

  private persist() {
    if (this.mode !== "playing") return;
    this.save.updatedAt = Date.now();
    this.save.settings = { ...this.settings };
    if (this.player && this.player.planetId) {
      this.save.planet = this.player.planetId as PlanetId;
      this.save.position = [this.player.position.x, this.player.position.y, this.player.position.z];
    }
    writeSave(this.save);
    this.hasSave = true;
  }

  // ---------------------------------------------------------------- travel

  travelTo(id: PlanetId) {
    if (id === this.currentPlanet.def.id) {
      this.closeScreen();
      return;
    }
    if (!this.save.unlocked.includes(id)) {
      this.toast("warn", "Sealed", "Complete the current world's challenge to open this route.");
      return;
    }
    if (this.mode === "title") {
      this.startNew(id);
      return;
    }
    this.launchTo(id);
  }

  private launchTo(id: PlanetId) {
    const target = this.planetFor(id);
    const spawnDir = dirFromLatLon(target.def.spawn[0], target.def.spawn[1]);
    const destination = target.worldPosition(spawnDir, 0.4);
    const origin = this.player.position.clone();
    const direction = destination.clone().sub(origin);
    const distance = direction.length();
    direction.normalize();
    this.player.velocity.copy(direction).multiplyScalar(clamp(distance * 0.52, 34, 62));
    this.player.velocity.addScaledVector(this.player.up, 9);
    this.player.grounded = false;
    this.player.planetId = null;
    this.launchIgnore = this.currentPlanet;
    this.launchIgnoreTimer = 0.9;
    this.launchTarget = target;
    this.launching = true;
    this.screen = null;
    this.travelMode = false;
    this.input.enabled = true;
    this.sound.play("launch");
    this.fade = 0.0;
    this.trailActive = true;
    this.trailCount = 0;
    this.toast("system", "Launch", `Trajectory locked · ${target.def.name}`);
    this.input.requestLock();
    this.emit();
  }

  private land(planet: Planet, dir: THREE.Vector3, impact: number) {
    const wasElsewhere = this.currentPlanet !== planet;
    this.currentPlanet = planet;
    this.player.grounded = true;
    this.player.planetId = planet.def.id;
    this.player.up.copy(dir);
    this.cameraUp.copy(dir);
    const sr = planet.surfaceRadius(dir);
    this.player.position.copy(planet.center).addScaledVector(dir, sr + 0.03);
    const radial = this.player.velocity.dot(dir);
    if (radial < 0) this.player.velocity.addScaledVector(dir, -radial);
    this.player.velocity.multiplyScalar(0.45);
    this.player.energy = Math.max(this.player.energy, 60);
    this.launching = false;
    this.launchTarget = null;
    this.trailActive = false;
    this.save.planet = planet.def.id;
    this.save.position = [this.player.position.x, this.player.position.y, this.player.position.z];
    if (impact > 16) this.toast("system", "Hard landing", "Suit stabilisers absorbed the impact.");
    else this.sound.play("land");
    if (wasElsewhere) {
      this.sound.setAmbience(planet.def.id);
      this.toast("discovery", planet.def.name, planet.def.epithet, planet.def.lore);
      this.completionValue = completion(this.save);
    }
    this.sound.setAmbience(planet.def.id);
    this.persist();
    this.emit();
  }

  respawn() {
    const planet = this.currentPlanet ?? this.planets[0];
    const progress = this.progressOf(planet.def.id);
    const dir = progress.checkpoint
      ? dirFromLatLon(planet.def.checkpoint[0], planet.def.checkpoint[1])
      : dirFromLatLon(planet.def.spawn[0], planet.def.spawn[1]);
    const position = planet.worldPosition(dir, 0.05);
    this.player.position.copy(position);
    this.player.up.copy(dir);
    this.player.velocity.set(0, 0, 0);
    this.player.grounded = true;
    this.player.planetId = planet.def.id;
    this.player.energy = 100;
    this.cameraUp.copy(dir);
    this.launching = false;
    this.launchTarget = null;
    this.trailActive = false;
    this.snapCamera();
    this.hazardFlash = 1;
    this.toast("warn", "Recovered", "Suit rebooted at the last checkpoint.");
    this.emit();
  }

  // ---------------------------------------------------------------- input

  private handleInput(frame: FrameInput) {
    this.cameraYaw += frame.lookX * 0.0021 * this.settings.sensitivity;
    this.cameraPitch += (this.settings.invertY ? 1 : -1) * frame.lookY * 0.0019 * this.settings.sensitivity;
    this.cameraPitch = clamp(this.cameraPitch, -0.42, 1.15);

    if (frame.interactPressed) this.interact();
    if (frame.jumpPressed) this.tryJump();
    if (frame.anyPressed) this.fadeHint();
  }

  private hintTimer = 0;
  private hintText = "WASD move · Mouse look · Space jump · Shift run · E interact";

  private fadeHint() {
    this.hintTimer = 6;
  }

  private tryJump() {
    if (!this.player.grounded) return;
    const dir = this.player.up.clone();
    const speed = this.player.velocity.length();
    this.player.velocity.addScaledVector(dir, JUMP + Math.min(3, speed * 0.1));
    this.player.grounded = false;
    this.player.planetId = null;
    this.sound.play("jump");
  }

  private interact() {
    if (this.nearestNode >= 0) {
      this.activateNode(this.nearestNode);
      return;
    }
    if (this.nearCheckpoint) {
      this.setCheckpoint();
      return;
    }
    if (this.nearPad) {
      this.openLaunch(true);
    }
  }

  private activateNode(index: number) {
    const planet = this.currentPlanet;
    const progress = this.progressOf(planet.def.id);
    if (progress.nodes[index]) return;
    progress.nodes[index] = true;
    planet.setNodeActive(index, true);
    this.sound.play("node");
    const count = progress.nodes.filter(Boolean).length;
    const total = planet.nodes.length;
    this.toast("system", `${planet.nodeLabel} online`, `${count} of ${total} restored.`);
    if (count >= total && !progress.challenge) {
      progress.challenge = true;
      planet.setPadUnlocked(true);
      this.unlockNext(planet.def.id);
      this.sound.play("wake");
      this.toast(
        "discovery",
        "Launch gate online",
        `${planet.def.name}'s gate is open. The next world is on the chart.`,
      );
      this.completionValue = completion(this.save);
    }
    this.persist();
    this.emit();
  }

  private unlockNext(id: PlanetId) {
    const next = nextPlanet(id);
    if (next && !this.save.unlocked.includes(next)) this.save.unlocked.push(next);
  }

  private setCheckpoint() {
    const planet = this.currentPlanet;
    const progress = this.progressOf(planet.def.id);
    progress.checkpoint = true;
    planet.setCheckpointActive(true);
    this.sound.play("checkpoint");
    this.toast("system", "Checkpoint set", "If the suit fails, you will wake here.");
    this.persist();
    this.emit();
  }

  private openLaunch(fromPad: boolean) {
    if (!fromPad) {
      this.setScreen("planets");
      return;
    }
    const progress = this.progressOf(this.currentPlanet.def.id);
    if (!progress.challenge) {
      const left = progress.nodes.filter((n) => !n).length;
      this.toast("warn", "Launch gate sealed", `${left} ${this.currentPlanet.nodeLabel.toLowerCase()}(s) still dark.`);
      return;
    }
    this.setScreen("planets", true);
  }

  // ---------------------------------------------------------------- physics

  private gravityAt(position: THREE.Vector3, out = new THREE.Vector3()) {
    out.set(0, 0, 0);
    let best: Planet | null = null;
    let bestPull = 0;
    for (const planet of this.planets) {
      const delta = this.tmp.v1.copy(position).sub(planet.center);
      const distance = Math.max(delta.length(), planet.def.radius * 0.35);
      const dir = delta.normalize();
      const pull = (planet.def.gravity * planet.def.radius * planet.def.radius) / (distance * distance);
      out.addScaledVector(dir, -pull);
      if (pull > bestPull) {
        bestPull = pull;
        best = planet;
      }
    }
    if (out.length() > 45) out.setLength(45);
    return { gravity: out, dominant: best, strength: bestPull };
  }

  private updatePlay(dt: number, frame: FrameInput) {
    if (this.launchIgnoreTimer > 0) this.launchIgnoreTimer -= dt;

    const forward = this.player.frame(this.cameraYaw).forward;
    const right = this.player.frame(this.cameraYaw).right;
    const desired = new THREE.Vector3()
      .addScaledVector(forward, frame.moveY)
      .addScaledVector(right, frame.moveX);
    const hasInput = desired.lengthSq() > 1e-5;
    if (hasInput) desired.normalize();

    const walkSpeed = frame.run ? RUN : WALK;
    const { gravity, dominant } = this.gravityAt(this.player.position);

    if (this.player.grounded && this.currentPlanet) {
      const planet = this.currentPlanet;
      const local = this.player.position.clone().sub(planet.center);
      if (local.length() < planet.def.radius * 0.7 || local.length() > planet.def.radius * 1.5) {
        this.respawn();
        return;
      }
      const dir = local.normalize();
      const surface = planet.surfaceRadius(dir);
      this.player.up.lerp(dir, 1 - Math.exp(-18 * dt)).normalize();
      this.player.position.copy(planet.center).addScaledVector(dir, surface + 0.02);

      const tangentVel = this.player.velocity.clone().projectOnPlane(dir);
      const target = desired.clone().multiplyScalar(walkSpeed);
      const control = planet.def.slippery ? 3.4 : 15;
      tangentVel.lerp(target, 1 - Math.exp(-control * dt));
      if (tangentVel.length() > walkSpeed * 1.15) tangentVel.setLength(walkSpeed * 1.15);
      this.player.velocity.copy(tangentVel);

      const step = tangentVel.clone().multiplyScalar(dt);
      this.player.position.add(step);
      const newLocal = this.player.position.clone().sub(planet.center);
      const newDir = newLocal.normalize();
      this.player.position.copy(planet.center).addScaledVector(newDir, planet.surfaceRadius(newDir) + 0.02);

      if (hasInput) this.player.faceDirection(desired.clone().projectOnPlane(dir), false);
      else this.player.faceDirection(forward, false);

      this.cameraUp.lerp(dir, 1 - Math.exp(-12 * dt)).normalize();
      this.player.planetId = planet.def.id;
      this.lastGround = planet;

      if (planet.def.hazard === "heat" && planet.isLava(this.player.position)) {
        this.player.energy -= 42 * dt;
        this.hazardFlash = Math.max(this.hazardFlash, 0.55);
        if (this.player.energy <= 0) {
          this.player.energy = 100;
          this.sound.play("hurt");
          this.respawn();
        }
      } else {
        this.player.energy = Math.min(100, this.player.energy + 9 * dt);
      }
    } else {
      const previous = this.player.position.clone();
      this.player.velocity.addScaledVector(gravity, dt);

      // Interplanetary cruise: a gentle nav-thruster curve keeps the arc
      // readable and makes every route reliably reachable, while planetary
      // gravity still bends the flight path.
      if (this.launching && this.launchTarget && this.launchIgnoreTimer <= 0.55) {
        const toCenter = this.launchTarget.center.clone().sub(this.player.position);
        const distanceToTarget = toCenter.length();
        const clearance = Math.max(0, distanceToTarget - this.launchTarget.def.radius);
        const cruise = clamp(clearance * 0.42, 7, 58);
        const desiredVelocity = toCenter.normalize().multiplyScalar(cruise);
        this.player.velocity.lerp(desiredVelocity, 1 - Math.exp(-2.6 * dt));
      }

      if (hasInput) {
        const thrust = dominant ? 9 : 13;
        this.player.velocity.addScaledVector(desired, thrust * dt);
        if (this.player.velocity.length() > 58) this.player.velocity.setLength(58);
      }
      this.player.position.addScaledVector(this.player.velocity, dt);

      const upTarget = gravity.lengthSq() > 0.001 ? gravity.clone().normalize().negate() : this.cameraUp;
      this.player.up.lerp(upTarget, 1 - Math.exp(-6 * dt)).normalize();
      this.cameraUp.lerp(upTarget, 1 - Math.exp(-7 * dt)).normalize();

      const speed = this.player.velocity.length();
      if (speed > 1.5) {
        this.player.faceDirection(this.player.velocity.clone().projectOnPlane(this.player.up), false);
      }

      this.tryLand(previous, this.player.position, speed);
      this.player.planetId = null;

      if (speed > 12) {
        this.fallTimer += dt;
        this.player.energy = Math.max(0, this.player.energy - dt * 0.6);
      }
      if (this.player.position.length() > 1600) this.respawn();
    }

    this.updateDebris(dt);
    this.checkPickups();
    this.scanInteractions();

    // camera
    const target = this.player.position.clone().addScaledVector(this.cameraUp, 1.5);
    this.pitchSmooth += (this.cameraPitch - this.pitchSmooth) * Math.min(1, dt * 14);
    const forwardCam = this.player.frame(this.cameraYaw).forward;
    const desiredCam = target
      .clone()
      .addScaledVector(forwardCam, -Math.cos(this.pitchSmooth) * this.cameraDistance)
      .addScaledVector(this.cameraUp, Math.sin(this.pitchSmooth) * this.cameraDistance + 0.2);
    this.keepCameraOutside(desiredCam);
    this.keepCameraClear(target, desiredCam);
    this.camera.position.lerp(desiredCam, 1 - Math.exp(-11 * dt));
    this.camera.up.copy(this.cameraUp);
    const look = target.clone().addScaledVector(forwardCam, 1.1);
    this.camera.lookAt(look);
    this.camera.fov += ((this.settings.fov + (this.launching ? 8 : 0)) - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();

    this.player.updateVisual(dt, this.player.velocity.length(), hasInput);
    this.player.model.root.visible = this.camera.position.distanceTo(this.player.position) > 2.35;
    this.updateTrail(dt);

    this.fallTimer = Math.max(0, this.fallTimer - dt * 0.2);
    this.hazardFlash = Math.max(0, this.hazardFlash - dt * 1.4);
    this.fade = THREE.MathUtils.lerp(this.fade, this.fadeTarget, Math.min(1, dt * 4));
  }

  private tryLand(from: THREE.Vector3, to: THREE.Vector3, speed: number) {
    for (const planet of this.planets) {
      if (planet === this.launchIgnore && this.launchIgnoreTimer > 0) continue;
      const dirTo = to.clone().sub(planet.center);
      const distanceTo = dirTo.length();
      const endDir = dirTo.clone().normalize();
      const surface = planet.surfaceRadius(endDir);
      const radialVelocity = this.player.velocity.dot(endDir);
      if (distanceTo > surface + 0.3 || radialVelocity > 0.4) continue;

      // Swept test: a fast descent must not tunnel through the crust.
      const segment = to.clone().sub(from);
      const dirFrom = from.clone().sub(planet.center);
      const closestT = clamp(dirFrom.clone().negate().dot(segment) / Math.max(1e-6, segment.lengthSq()), 0, 1);
      const closest = from.clone().addScaledVector(segment, closestT).sub(planet.center);
      const closestDir = closest.clone().normalize();
      if (closest.length() <= planet.surfaceRadius(closestDir) + 0.2 || distanceTo <= surface + 0.3) {
        this.land(planet, endDir, speed);
        return;
      }
    }
  }

  /**
   * Terrain-aware camera clearance. The camera may hover over a valley but
   * must never end up inside a hill, so the target-to-camera segment is
   * sampled against the analytic surface.
   */
  private keepCameraClear(target: THREE.Vector3, position: THREE.Vector3) {
    const segment = position.clone().sub(target);
    const length = segment.length();
    if (length < 0.001) return;
    for (const planet of this.planets) {
      if (target.distanceTo(planet.center) > planet.def.radius * 2.4) continue;
      for (let i = 2; i <= 18; i++) {
        const t = i / 18;
        const probe = target.clone().addScaledVector(segment, t);
        const local = probe.clone().sub(planet.center);
        const dir = local.clone().normalize();
        if (local.length() < planet.surfaceRadius(dir) + 0.55) {
          const safeT = Math.max(0.24, (i - 1) / 18);
          position.copy(target).addScaledVector(segment, safeT);
          const lifted = position.clone().sub(planet.center);
          const liftDir = lifted.clone().normalize();
          position.copy(planet.center).addScaledVector(
            liftDir,
            Math.max(lifted.length(), planet.surfaceRadius(liftDir) + 0.7),
          );
          return;
        }
      }
    }
  }

  private keepCameraOutside(position: THREE.Vector3) {
    for (const planet of this.planets) {
      const local = position.clone().sub(planet.center);
      const distance = local.length();
      const dir = local.normalize();
      const limit = planet.surfaceRadius(dir) + 0.55;
      if (distance < limit) {
        position.copy(planet.center).addScaledVector(dir, limit);
      }
    }
  }

  private checkPickups() {
    const planet = this.currentPlanet;
    if (!planet) return;
    const progress = this.progressOf(planet.def.id);
    planet.fragments.forEach((fragment, index) => {
      if (fragment.collected || progress.fragments[index]) return;
      if (this.player.position.distanceTo(fragment.world) > 2.35) return;
      fragment.collected = true;
      fragment.mesh.visible = false;
      progress.fragments[index] = true;
      this.player.energy = Math.min(100, this.player.energy + 8);
      this.completionValue = completion(this.save);
      if (fragment.secret) {
        this.sound.play("secret");
        this.toast(
          "discovery",
          "Hidden fragment",
          `A fragment tucked out of sight on ${planet.def.name}. The survey is richer for it.`,
          "Secret recovered",
        );
      } else {
        this.sound.play("pickup");
        this.toast("collect", "Energy fragment", `${progress.fragments.slice(0, 5).filter(Boolean).length} of 5 recovered on ${planet.def.name}.`, "Recovered");
      }
      this.persist();
      this.emit();
    });
  }

  private scanInteractions() {
    this.nearestNode = -1;
    this.nearPad = false;
    this.nearCheckpoint = false;
    this.prompt = null;
    if (this.screen !== null) return;

    const planet = this.currentPlanet;
    if (!planet) return;
    let best = 3.6;
    planet.nodes.forEach((node, index) => {
      const d = this.player.position.distanceTo(node.world);
      if (d < best && !this.progressOf(planet.def.id).nodes[index]) {
        best = d;
        this.nearestNode = index;
      }
    });
    if (this.nearestNode >= 0) {
      this.prompt = `E · Activate ${planet.nodeLabel.toLowerCase()}`;
      return;
    }
    if (this.player.position.distanceTo(planet.checkpoint.world) < 3.2) {
      this.nearCheckpoint = true;
      this.prompt = this.progressOf(planet.def.id).checkpoint ? "Checkpoint · stable" : "E · Set checkpoint";
      return;
    }
    if (this.player.position.distanceTo(planet.pad.world) < 5.6) {
      this.nearPad = true;
      const ready = this.progressOf(planet.def.id).challenge;
      this.prompt = ready ? "E · Open launch gate" : `Gate sealed · ${planet.nodeLabel} required`;
    }
  }

  private updateTrail(dt: number) {
    if (!this.trailActive) {
      this.trail.visible = false;
      return;
    }
    this.trail.visible = true;
    this.trailCount = Math.min(this.trailCount + 1, 90);
    for (let i = Math.min(this.trailCount, 89); i > 0; i--) {
      this.trailPositions[i * 3] = this.trailPositions[(i - 1) * 3];
      this.trailPositions[i * 3 + 1] = this.trailPositions[(i - 1) * 3 + 1];
      this.trailPositions[i * 3 + 2] = this.trailPositions[(i - 1) * 3 + 2];
    }
    this.trailPositions[0] = this.player.position.x;
    this.trailPositions[1] = this.player.position.y;
    this.trailPositions[2] = this.player.position.z;
    const attr = this.trail.geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.trail.geometry.setDrawRange(0, this.trailCount);
    void dt;
  }

  // ---------------------------------------------------------------- frame

  private tick = () => {
    const dt = Math.min(0.045, this.clock.getDelta());
    this.elapsed += dt;

    if (this.mode === "title") this.updateTitleCamera(dt);
    else if (this.mode === "playing") {
      const frame = this.input.sample();
      if (frame.pausePressed) {
        this.setScreen(this.screen === null ? "pause" : null);
      } else if (this.screen === null) {
        this.handleInput(frame);
        this.updatePlay(dt, frame);
      } else {
        this.player.updateVisual(dt, 0, false);
        this.camera.up.copy(this.cameraUp);
      }
      if (this.hintTimer > 0) this.hintTimer -= dt;
    }

    for (const planet of this.planets) planet.update(dt, this.elapsed);
    this.sky.update(dt, this.camera, this.elapsed);
    this.updateSun();
    this.composer.render();

    this.uiTimer += dt;
    this.toastTimer += dt;
    if (this.toastTimer > 7 && this.toasts.length) {
      this.toasts.shift();
      this.toastTimer = 0;
      this.emit();
    } else if (this.uiTimer > 0.12) {
      this.uiTimer = 0;
      this.emit();
    }
  };

  private updateTitleCamera(dt: number) {
    const center = new THREE.Vector3();
    for (const planet of this.planets) center.add(planet.center);
    center.multiplyScalar(1 / Math.max(1, this.planets.length));
    const angle = this.elapsed * 0.045;
    const radius = 540;
    const desired = new THREE.Vector3(
      center.x + Math.cos(angle) * radius,
      center.y + 208 + Math.sin(this.elapsed * 0.12) * 14,
      center.z + Math.sin(angle) * radius,
    );
    // Bias the system to the right of frame so the title column stays clear.
    const view = center.clone().sub(desired).normalize();
    const right = new THREE.Vector3().crossVectors(view, UP_Y).normalize();
    const aim = center.clone().addScaledVector(right, -150);
    this.camera.position.lerp(desired, Math.min(1, dt * 1.4));
    this.camera.up.copy(UP_Y);
    this.camera.lookAt(aim);
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
    void dt;
  }

  private updateSun() {
    const focus = this.mode === "playing" ? this.player.position : new THREE.Vector3(0, 0, 0);
    this.sunLight.target.position.copy(focus);
    this.sunLight.target.updateMatrixWorld();
    this.hemiLight.position.copy(focus);
    this.sunLight.intensity = 2.5;

    if (this.mode === "playing") {
      // The local star tracks the player's horizon: every world stays lit as
      // you walk over it, and the sky's sun sits where that light comes from.
      const up = this.player.up;
      const back = this.camera.position.clone().sub(focus);
      if (back.lengthSq() < 1e-4) back.copy(up);
      back.normalize();
      const right = new THREE.Vector3().crossVectors(back, up).normalize();
      const sunDir = up
        .clone()
        .multiplyScalar(0.86)
        .addScaledVector(right, 0.42)
        .addScaledVector(back, 0.2)
        .normalize();
      this.sunLight.position.copy(focus).addScaledVector(sunDir, 90);
      this.sky.setSunDirection(sunDir);
      this.fillLight.position.copy(focus).addScaledVector(back, 70).addScaledVector(up, 14);
      this.fillLight.intensity = 0.8;
      this.ambient.intensity = 0.5;
    } else {
      this.sunLight.position.copy(focus).addScaledVector(SUN_DIR, 90);
      this.sky.setSunDirection(SUN_DIR);
      this.fillLight.position.set(120, 90, 160);
      this.fillLight.intensity = 0.4;
      this.ambient.intensity = 0.45;
    }
    this.fillLight.target.position.copy(focus);
    this.fillLight.target.updateMatrixWorld();
  }

  // ---------------------------------------------------------------- state

  private toast(tone: Toast["tone"], title: string, body?: string, kicker?: string) {
    this.toasts.push({
      id: this.toastSeq++,
      tone,
      title,
      body,
      kicker: kicker ?? (tone === "discovery" ? "Discovery" : tone === "collect" ? "Recovered" : tone === "warn" ? "Caution" : "System"),
    });
    if (this.toasts.length > 3) this.toasts.shift();
    this.toastTimer = 0;
    this.emit();
  }

  private cardFor(id: PlanetId): PlanetCard {
    const def = PLANET_BY_ID[id];
    const progress = this.progressOf(id);
    const fragments = progress.fragments.slice(0, 5).filter(Boolean).length;
    const nodes = progress.nodes.filter(Boolean).length;
    return {
      id,
      name: def.name,
      epithet: def.epithet,
      biome: def.biome,
      accent: `#${def.colors.accent.toString(16).padStart(6, "0")}`,
      unlocked: this.save.unlocked.includes(id),
      fragments,
      nodes,
      challenge: progress.challenge,
      secret: Boolean(progress.fragments[5]),
      lore: def.lore,
    };
  }

  buildState(): UIState {
    const planet = this.mode === "playing" ? this.currentPlanet : null;
    const progress = planet ? this.progressOf(planet.def.id) : null;
    return {
      mode: this.mode,
      screen: this.screen,
      travelMode: this.travelMode,
      planetName: planet?.def.name ?? "The Drift",
      planetEpithet: planet?.def.epithet ?? "Five small worlds",
      biome: planet?.def.biome ?? "Orbital system",
      accent: planet ? `#${planet.def.colors.accent.toString(16).padStart(6, "0")}` : "#8fe9ff",
      gravity: planet?.def.gravity ?? 0,
      fragments: progress ? progress.fragments.slice(0, 5).filter(Boolean).length : 0,
      fragmentsTotal: 5,
      nodes: progress ? progress.nodes.filter(Boolean).length : 0,
      nodesTotal: 3,
      challenge: progress?.challenge ?? false,
      energy: this.player?.energy ?? 100,
      grounded: this.player?.grounded ?? false,
      inSpace: this.mode === "playing" && !this.player?.grounded,
      prompt: this.prompt,
      objective: planet
        ? progress?.challenge
          ? "Launch gate online · travel from the gate"
          : planet.def.objective
        : "Choose an expedition",
      completion: this.completionValue,
      cards: PLANETS.map((p) => this.cardFor(p.id)),
      settings: { ...this.settings },
      hasSave: this.hasSave,
      tutorialSeen: this.save.tutorialSeen,
      toasts: [...this.toasts],
      fade: this.fade,
      hazard: this.hazardFlash > 0.05,
      speed: this.player ? this.player.velocity.length() : 0,
      hint: this.hintTimer > 0 ? this.hintText : "",
      launching: this.launching,
    };
  }

  emit() {
    this.hooks.onState(this.buildState());
  }

  dismissTutorial() {
    this.save.tutorialSeen = true;
    this.setScreen(null);
    this.persist();
    this.emit();
  }

  newGameFromMenu() {
    clearSave();
    this.startNew("verdant");
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.input.dispose();
    window.removeEventListener("resize", this.resize);
    this.renderer.domElement.removeEventListener("wheel", this.onWheel);
    this.trail.geometry.dispose();
    this.renderer.dispose();
  }

  debugCompletePlanet() {
    // Development helper: exposes completion for manual QA.
    if (this.mode !== "playing") return;
    const planet = this.currentPlanet;
    const progress = this.progressOf(planet.def.id);
    for (let i = 0; i < planet.nodes.length; i++) {
      progress.nodes[i] = true;
      planet.setNodeActive(i, true);
    }
    progress.challenge = true;
    planet.setPadUnlocked(true);
    this.unlockNext(planet.def.id);
    this.completionValue = completion(this.save);
    this.persist();
    this.emit();
  }
}

declare global {
  interface Window {
    __orbit?: OrbitGame;
  }
}
