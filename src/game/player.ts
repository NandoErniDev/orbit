import * as THREE from "three";

export interface PlayerModel {
  root: THREE.Group;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  visor?: THREE.Mesh;
}

const SUIT = 0xe9e5d9;
const DARK = 0x1b242b;
const ACCENT = 0xff7a3c;
const METAL = 0x8b949c;

function capsule(radius: number, length: number, color: number, roughness = 0.75): THREE.Mesh {
  const geo = new THREE.CapsuleGeometry(radius, length, 6, 12);
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A compact stylised astronaut, used when the authored GLTF cannot load. */
export function buildExplorerFallback(): PlayerModel {
  const root = new THREE.Group();
  root.name = "explorer";

  const torso = capsule(0.27, 0.42, SUIT, 0.82);
  torso.position.y = 1.08;
  torso.scale.set(1, 1, 0.78);
  root.add(torso);

  const chest = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.2, 0.1),
    new THREE.MeshStandardMaterial({ color: ACCENT, emissive: new THREE.Color(ACCENT), emissiveIntensity: 0.4, roughness: 0.6 }),
  );
  chest.position.set(0, 1.14, 0.21);
  root.add(chest);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.29, 20, 16),
    new THREE.MeshStandardMaterial({ color: SUIT, roughness: 0.35, metalness: 0.2 }),
  );
  helmet.position.y = 1.62;
  helmet.castShadow = true;
  root.add(helmet);

  const visorGeo = new THREE.SphereGeometry(0.235, 20, 14, -0.9, 1.8, 0.7, 1.2);
  const visor = new THREE.Mesh(
    visorGeo,
    new THREE.MeshStandardMaterial({ color: 0x0b1720, roughness: 0.08, metalness: 0.9, emissive: new THREE.Color(0x0d2a38), emissiveIntensity: 0.5 }),
  );
  visor.position.y = 1.63;
  visor.rotation.y = Math.PI / 2;
  root.add(visor);

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.55, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xcfc9bb, roughness: 0.8 }),
  );
  pack.position.set(0, 1.12, -0.27);
  pack.castShadow = true;
  root.add(pack);

  for (const side of [-1, 1]) {
    const light = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8),
      new THREE.MeshStandardMaterial({ color: ACCENT, emissive: new THREE.Color(ACCENT), emissiveIntensity: 2.2 }),
    );
    light.rotation.x = Math.PI / 2;
    light.position.set(side * 0.16, 1.42, 0.24);
    root.add(light);
  }

  const armL = new THREE.Group();
  const armR = new THREE.Group();
  for (const [group, side] of [[armL, -1], [armR, 1]] as [THREE.Group, number][]) {
    group.name = side < 0 ? "armL" : "armR";
    group.position.set(side * 0.32, 1.34, 0);
    const limb = capsule(0.105, 0.42, SUIT, 0.85);
    limb.position.y = -0.26;
    group.add(limb);
    const glove = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 10),
      new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.7 }),
    );
    glove.position.y = -0.52;
    group.add(glove);
    group.rotation.z = side * 0.12;
    root.add(group);
  }

  const legL = new THREE.Group();
  const legR = new THREE.Group();
  for (const [group, side] of [[legL, -1], [legR, 1]] as [THREE.Group, number][]) {
    group.name = side < 0 ? "legL" : "legR";
    group.position.set(side * 0.14, 0.8, 0);
    const limb = capsule(0.12, 0.44, 0x2c343a, 0.85);
    limb.position.y = -0.3;
    group.add(limb);
    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.32),
      new THREE.MeshStandardMaterial({ color: METAL, roughness: 0.55, metalness: 0.35 }),
    );
    boot.position.set(0, -0.58, 0.06);
    group.add(boot);
    root.add(group);
  }

  root.scale.setScalar(1);
  return { root, armL, armR, legL, legR, visor };
}

export class Player {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly up = new THREE.Vector3(0, 1, 0);
  readonly facing = new THREE.Vector3(0, 0, 1);
  grounded = false;
  planetId: string | null = null;
  energy = 100;
  suitHeat = 0;

  readonly model: PlayerModel;
  private readonly targetQuat = new THREE.Quaternion();
  private walkPhase = 0;
  private readonly q = new THREE.Quaternion();

  constructor(template?: THREE.Object3D | null) {
    if (template) {
      const root = new THREE.Group();
      root.name = "explorer";
      root.add(template.clone(true));
      const armL = root.getObjectByName("armL") ?? new THREE.Object3D();
      const armR = root.getObjectByName("armR") ?? new THREE.Object3D();
      const legL = root.getObjectByName("legL") ?? new THREE.Object3D();
      const legR = root.getObjectByName("legR") ?? new THREE.Object3D();
      this.model = { root, armL, armR, legL, legR };
    } else {
      this.model = buildExplorerFallback();
    }
    this.model.root.matrixAutoUpdate = true;
  }

  teleport(position: THREE.Vector3, up: THREE.Vector3) {
    this.position.copy(position);
    this.up.copy(up).normalize();
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.model.root.position.copy(position);
  }

  /** Tangent basis used for movement and camera, derived from the local up. */
  frame(yaw: number, outForward = new THREE.Vector3(), outRight = new THREE.Vector3()) {
    const up = this.up;
    const reference = Math.abs(up.y) > 0.94 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const east = new THREE.Vector3().crossVectors(reference, up).normalize();
    const north = new THREE.Vector3().crossVectors(up, east).normalize();
    outForward.copy(north).multiplyScalar(Math.cos(yaw)).addScaledVector(east, Math.sin(yaw)).normalize();
    outRight.crossVectors(up, outForward).normalize();
    return { forward: outForward, right: outRight, east, north };
  }

  faceDirection(dir: THREE.Vector3, instant = false) {
    if (dir.lengthSq() < 1e-6) return;
    const up = this.up;
    const forward = dir.clone().projectOnPlane(up).normalize();
    if (forward.lengthSq() < 1e-5) return;
    const right = new THREE.Vector3().crossVectors(up, forward).normalize();
    const fwd = new THREE.Vector3().crossVectors(right, up).normalize();
    const m = new THREE.Matrix4().makeBasis(right, up, fwd);
    this.targetQuat.setFromRotationMatrix(m);
    if (instant) this.model.root.quaternion.copy(this.targetQuat);
  }

  updateVisual(dt: number, speed: number, moving: boolean) {
    this.model.root.position.copy(this.position);
    this.model.root.quaternion.slerp(this.targetQuat, 1 - Math.exp(-14 * dt));

    const intensity = Math.min(1, speed / 5);
    if (moving && this.grounded) this.walkPhase += dt * (5 + speed * 0.85);
    const swing = Math.sin(this.walkPhase) * 0.75 * intensity;
    const airPose = this.grounded ? 0 : 0.45;
    this.model.legL.rotation.x = swing + airPose;
    this.model.legR.rotation.x = -swing + airPose * 0.4;
    this.model.armL.rotation.x = -swing * 0.8 - airPose * 0.6;
    this.model.armR.rotation.x = swing * 0.8 - airPose * 0.6;
    this.model.armL.rotation.z = -0.1;
    this.model.armR.rotation.z = 0.1;

    const bob = this.grounded ? Math.abs(Math.sin(this.walkPhase)) * 0.035 * intensity : 0;
    this.model.root.position.y += bob;
  }

  /** Orientation during a leap, so the astronaut points along travel. */
  orientInFlight(velocity: THREE.Vector3, time: number) {
    const speed = velocity.length();
    if (speed < 1.2) return;
    const up = this.up;
    const dir = velocity.clone().normalize();
    const forward = dir.clone().projectOnPlane(up);
    if (forward.lengthSq() < 1e-4) return;
    forward.normalize();
    this.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.sin(time * 2) * 0.05);
    this.faceDirection(forward, false);
  }
}
