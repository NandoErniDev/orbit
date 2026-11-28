import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PlanetDef, Feature } from "./planets";
import { dirFromLatLon } from "./planets";
import { angleBetween, clamp, fbm3, mulberry32, ridge3, scatterAround, smoothstep } from "./noise";

const UP = new THREE.Vector3(0, 1, 0);

export type NodeState = "off" | "on";

export interface Fragment {
  id: string;
  secret: boolean;
  dir: THREE.Vector3;
  world: THREE.Vector3;
  mesh: THREE.Object3D;
  halo: THREE.Sprite;
  collected: boolean;
  phase: number;
}

export interface ChallengeNode {
  id: string;
  dir: THREE.Vector3;
  world: THREE.Vector3;
  group: THREE.Group;
  orb: THREE.Mesh;
  ring: THREE.Mesh;
  active: boolean;
  phase: number;
}

export interface LandmarkState {
  dir: THREE.Vector3;
  world: THREE.Vector3;
}

const NODE_LABEL: Record<string, string> = {
  verdant: "Seed shrine",
  dune: "Sun-dial",
  nivalis: "Thermal vent",
  vulcan: "Coolant valve",
  machina: "Logic node",
};

const INSTANCE_MATERIAL = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02, ...opts });

export class Planet {
  readonly def: PlanetDef;
  readonly group = new THREE.Group();
  readonly center: THREE.Vector3;
  readonly surface: THREE.Mesh;
  readonly fragments: Fragment[] = [];
  readonly nodes: ChallengeNode[] = [];
  readonly checkpoint: LandmarkState;
  readonly pad: LandmarkState;
  readonly nodeLabel: string;

  private readonly atmosphere: THREE.Mesh;
  private readonly padRing: THREE.Mesh;
  private readonly padBeam: THREE.Mesh;
  private readonly padPylons: THREE.Mesh[] = [];
  private readonly checkpointRing: THREE.Mesh;
  private readonly checkpointLight: THREE.PointLight;
  private readonly animatedRings: { mesh: THREE.Object3D; axis: THREE.Vector3; speed: number }[] = [];
  private readonly lavaDirs: { dir: THREE.Vector3; angle: number }[] = [];
  private readonly rng: () => number;

  constructor(def: PlanetDef) {
    this.def = def;
    this.center = new THREE.Vector3(...def.center);
    this.rng = mulberry32(def.seed * 7919);
    this.group.position.copy(this.center);
    this.group.name = `planet-${def.id}`;
    this.nodeLabel = NODE_LABEL[def.id] ?? "Beacon";

    this.surface = this.buildSurface();
    this.group.add(this.surface);

    this.atmosphere = this.buildAtmosphere();
    this.group.add(this.atmosphere);

    this.buildFeatures();
    this.buildGroundDetail();
    this.addSpawnDressing();

    this.fragments = this.buildFragments();
    this.nodes = this.buildNodes();

    const cp = this.buildCheckpoint();
    this.checkpoint = cp.state;
    this.checkpointRing = cp.ring;
    this.checkpointLight = cp.light;

    const pad = this.buildPad();
    this.pad = pad.state;
    this.padRing = pad.ring;
    this.padBeam = pad.beam;
    this.padPylons = pad.pylons;
  }

  // ---------------------------------------------------------------- terrain

  heightAt(dir: THREE.Vector3): number {
    const d = this.def;
    const p = dir.clone().multiplyScalar(2.45);
    const n = fbm3(p.addScalar(d.seed * 0.37), 4);
    let h = (n - 0.5) * 2 * d.relief;
    if (d.ridges > 0.01) {
      const r = ridge3(dir.clone().multiplyScalar(4.4).addScalar(d.seed * 0.11), 3);
      h += Math.pow(r, 1.9) * d.relief * d.ridges;
    }
    for (const f of d.features) {
      if (f.kind !== "water" && f.kind !== "lava") continue;
      const fd = this.featureDir(f);
      const a = angleBetween(dir, fd);
      if (a < f.size * 1.5) {
        const t = 1 - smoothstep(f.size * 0.18, f.size * 1.06, a);
        h -= (f.depth ?? 2.2) * Math.pow(t, 1.35);
      }
    }
    return h;
  }

  surfaceRadius(dir: THREE.Vector3): number {
    return this.def.radius + this.heightAt(dir);
  }

  worldPosition(dir: THREE.Vector3, lift = 0): THREE.Vector3 {
    return this.center.clone().addScaledVector(dir, this.surfaceRadius(dir) + lift);
  }

  directionOf(world: THREE.Vector3): THREE.Vector3 {
    return world.clone().sub(this.center).normalize();
  }

  isLava(world: THREE.Vector3): boolean {
    const dir = this.directionOf(world);
    for (const lava of this.lavaDirs) {
      if (angleBetween(dir, lava.dir) < lava.angle * 0.92) return true;
    }
    return false;
  }

  private featureDir(f: Feature) {
    return dirFromLatLon(f.lat, f.lon);
  }

  private buildSurface(): THREE.Mesh {
    const d = this.def;
    const geometry = new THREE.IcosahedronGeometry(1, 5);
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const low = new THREE.Color(d.colors.low);
    const mid = new THREE.Color(d.colors.mid);
    const high = new THREE.Color(d.colors.high);
    const rock = new THREE.Color(d.colors.rock);
    const c = new THREE.Color();
    const dir = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      dir.fromBufferAttribute(pos, i).normalize();
      const h = this.heightAt(dir);
      const r = d.radius + h;
      pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);

      const t = clamp((h + d.relief) / (d.relief * 2.1), 0, 1);
      c.copy(low).lerp(mid, smoothstep(0.08, 0.55, t)).lerp(high, smoothstep(0.62, 0.98, t));
      const speckle = fbm3(dir.clone().multiplyScalar(11).addScalar(d.seed), 2);
      c.lerp(rock, smoothstep(0.62, 0.78, speckle) * 0.55);
      const shade = 0.9 + (speckle - 0.5) * 0.22;
      colors[i * 3] = c.r * shade;
      colors[i * 3 + 1] = c.g * shade;
      colors[i * 3 + 2] = c.b * shade;
    }

    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: d.id === "nivalis" ? 0.35 : d.id === "machina" ? 0.5 : 0.94,
      metalness: d.id === "machina" ? 0.65 : 0.02,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `surface-${d.id}`;
    return mesh;
  }

  private buildAtmosphere(): THREE.Mesh {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(this.def.colors.atmosphere) },
        uStrength: { value: this.def.id === "machina" ? 0.5 : 0.42 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vViewW;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewW = normalize(cameraPosition - world.xyz);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec3 vNormalW;
        varying vec3 vViewW;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewW))), 3.2);
          gl_FragColor = vec4(uColor, rim * uStrength);
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(this.def.radius * 1.075, 64, 40), mat);
    mesh.name = `atmosphere-${this.def.id}`;
    return mesh;
  }

  // ---------------------------------------------------------------- content

  private buildFeatures() {
    const d = this.def;
    for (const f of d.features) {
      const dir = this.featureDir(f);
      switch (f.kind) {
        case "forest":
          this.addInstances(dir, f.size, f.count ?? 90, this.treeGeometry(), 0xffffff, 0.7, 1.7, true);
          break;
        case "rocks":
          this.addInstances(dir, f.size, f.count ?? 40, this.rockGeometry(), 0xffffff, 0.5, 1.6, false);
          break;
        case "spires":
          this.addInstances(dir, f.size, f.count ?? 26, this.spireGeometry(), 0xdff4ff, 0.7, 1.5, true);
          break;
        case "crystals":
          this.addInstances(dir, f.size, f.count ?? 22, this.crystalGeometry(), d.colors.accent, 0.6, 1.4, false, true);
          break;
        case "pillars":
          this.addInstances(dir, f.size, f.count ?? 12, this.pillarGeometry(), 0xffffff, 0.7, 1.3, true);
          break;
        case "panels":
          this.addInstances(dir, f.size, f.count ?? 60, this.panelGeometry(), 0xffffff, 0.7, 1.3, false);
          break;
        case "water":
          this.addLake(f, false);
          break;
        case "lava":
          this.addLake(f, true);
          this.lavaDirs.push({ dir, angle: f.size });
          break;
        case "ruins":
          this.addRuins(dir);
          break;
        case "pylons":
          this.addPylons(f);
          break;
      }
    }

    if (d.id === "machina") {
      // Orbital rings make the artificial world readable from a distance.
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(d.radius + 9 + i * 3.5, 0.12, 6, 160),
          new THREE.MeshStandardMaterial({
            color: 0x18242c,
            emissive: new THREE.Color(d.colors.accent),
            emissiveIntensity: 0.8,
            roughness: 0.3,
            metalness: 0.8,
          }),
        );
        ring.rotation.set(0.4 + i * 0.5, i * 1.2, 0.2);
        this.group.add(ring);
        this.animatedRings.push({
          mesh: ring,
          axis: new THREE.Vector3(Math.sin(i + 1), 1, Math.cos(i)).normalize(),
          speed: 0.045 + i * 0.02,
        });
      }
    }
  }

  /** Landmarks close enough to the landing site to frame the first view. */
  private addSpawnDressing() {
    const d = this.def;
    const spawnDir = dirFromLatLon(d.spawn[0], d.spawn[1]);
    const padDir = dirFromLatLon(d.pad[0], d.pad[1]);
    const cpDir = dirFromLatLon(d.checkpoint[0], d.checkpoint[1]);
    const config: Record<string, { geo: THREE.BufferGeometry; color: number; count: number; lo: number; hi: number }> = {
      verdant: { geo: this.treeGeometry(), color: 0x3a7040, count: 26, lo: 0.55, hi: 1.15 },
      dune: { geo: this.pillarGeometry(), color: 0xb9884d, count: 12, lo: 0.5, hi: 0.9 },
      nivalis: { geo: this.crystalGeometry(), color: 0xcfe9f7, count: 20, lo: 0.9, hi: 1.8 },
      vulcan: { geo: this.spireGeometry(), color: 0x3a2622, count: 16, lo: 0.7, hi: 1.3 },
      machina: { geo: this.pillarGeometry(), color: 0x59646f, count: 14, lo: 0.6, hi: 1.0 },
    };
    const spec = config[d.id];
    if (!spec) return;
    const material = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: d.id === "nivalis" ? 0.4 : d.id === "machina" ? 0.45 : 0.9,
      metalness: d.id === "machina" ? 0.7 : 0.02,
      flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(spec.geo, material, spec.count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const colorOut = new THREE.Color();
    let placed = 0;
    for (let attempt = 0; attempt < spec.count * 10 && placed < spec.count; attempt++) {
      const dir = scatterAround(spawnDir, 0.52, this.rng);
      if (angleBetween(dir, spawnDir) < 0.21) continue;
      if (angleBetween(dir, padDir) < 0.14) continue;
      if (angleBetween(dir, cpDir) < 0.1) continue;
      if (this.heightAt(dir) < -0.4) continue;
      const scale = spec.lo + this.rng() * (spec.hi - spec.lo);
      dummy.position.copy(dir).multiplyScalar(this.surfaceRadius(dir) - 0.12);
      dummy.quaternion.setFromUnitVectors(up, dir);
      dummy.rotateY(this.rng() * Math.PI * 2);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      colorOut.setScalar(0.82 + this.rng() * 0.32);
      mesh.setColorAt(placed, colorOut);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.group.add(mesh);
  }

  /**
   * A thin layer of biome-specific scatter that gives the whole surface a
   * readable texture at walking distance without another draw call per prop.
   */
  private buildGroundDetail() {
    const d = this.def;
    const count = 1400;
    let geo: THREE.BufferGeometry;
    let color: number;
    let minScale = 0.5;
    let maxScale = 1.3;
    switch (d.id) {
      case "verdant":
        geo = new THREE.ConeGeometry(0.34, 0.8, 5);
        geo.translate(0, 0.34, 0);
        color = 0x3f7c3a;
        break;
      case "dune":
        geo = new THREE.ConeGeometry(0.16, 0.7, 4);
        geo.translate(0, 0.3, 0);
        color = 0xb9884d;
        minScale = 0.6;
        maxScale = 1.6;
        break;
      case "nivalis":
        geo = new THREE.OctahedronGeometry(0.3, 0);
        geo.scale(0.7, 1.6, 0.7);
        geo.translate(0, 0.22, 0);
        color = 0xd7f0ff;
        break;
      case "vulcan":
        geo = new THREE.DodecahedronGeometry(0.34, 0);
        color = 0x2a1d1a;
        break;
      default:
        geo = new THREE.BoxGeometry(0.6, 0.12, 0.42);
        color = 0x59646f;
        minScale = 0.5;
        maxScale = 1.4;
        break;
    }
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: d.id === "nivalis" ? 0.4 : 0.92,
      metalness: d.id === "machina" ? 0.65 : 0.02,
      flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(geo, material, count);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const colorOut = new THREE.Color();
    const golden = Math.PI * (3 - Math.sqrt(5));
    let placed = 0;
    for (let i = 0; i < count * 2 && placed < count; i++) {
      const y = 1 - (i / (count * 2)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      dir.set(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
      const height = this.heightAt(dir);
      if (height < -0.45 && d.id !== "machina") continue;
      const world = this.worldPosition(dir, 0);
      if (d.hazard === "heat" && this.isLava(world)) continue;
      const scale = minScale + this.rng() * (maxScale - minScale);
      dummy.position.copy(dir).multiplyScalar(this.surfaceRadius(dir) - 0.06);
      dummy.quaternion.setFromUnitVectors(up, dir);
      dummy.rotateY(this.rng() * Math.PI * 2);
      dummy.scale.set(scale, scale * (0.8 + this.rng() * 0.6), scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      colorOut.setScalar(0.8 + this.rng() * 0.4);
      mesh.setColorAt(placed, colorOut);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.group.add(mesh);
  }

  private treeGeometry(): THREE.BufferGeometry {
    const trunk = new THREE.CylinderGeometry(0.1, 0.18, 1.3, 5);
    trunk.translate(0, 0.65, 0);
    const lower = new THREE.ConeGeometry(1.0, 2.1, 6);
    lower.translate(0, 2.1, 0);
    const upper = new THREE.ConeGeometry(0.66, 1.6, 6);
    upper.translate(0, 3.15, 0);
    return mergeGeometries([trunk, lower, upper])!;
  }

  private rockGeometry(): THREE.BufferGeometry {
    const geo = new THREE.DodecahedronGeometry(0.8, 0);
    geo.scale(1.2, 0.8, 1);
    return geo;
  }

  private spireGeometry(): THREE.BufferGeometry {
    const geo = new THREE.ConeGeometry(0.55, 3.4, 5);
    geo.translate(0, 1.7, 0);
    return geo;
  }

  private crystalGeometry(): THREE.BufferGeometry {
    const geo = new THREE.OctahedronGeometry(0.5, 0);
    geo.scale(1, 2.4, 1);
    geo.translate(0, 0.7, 0);
    return geo;
  }

  private pillarGeometry(): THREE.BufferGeometry {
    const body = new THREE.BoxGeometry(0.9, 3.4, 0.9);
    body.translate(0, 1.7, 0);
    const cap = new THREE.BoxGeometry(1.25, 0.3, 1.25);
    cap.translate(0, 3.5, 0);
    return mergeGeometries([body, cap])!;
  }

  private panelGeometry(): THREE.BufferGeometry {
    const plate = new THREE.BoxGeometry(2.4, 0.16, 1.5);
    return plate;
  }

  private addInstances(
    centerDir: THREE.Vector3,
    size: number,
    count: number,
    geo: THREE.BufferGeometry,
    tint: number,
    minScale: number,
    maxScale: number,
    castShadow: boolean,
    emissive = false,
  ) {
    const d = this.def;
    const mat =
      d.id === "machina" && !emissive
        ? INSTANCE_MATERIAL(0x59646f, { metalness: 0.7, roughness: 0.42 })
        : INSTANCE_MATERIAL(
            d.id === "nivalis" ? 0xcfe9f7 : d.id === "vulcan" ? 0x3a2622 : d.id === "dune" ? 0xc49a5c : 0x3a7040,
            emissive
              ? { emissive: new THREE.Color(tint), emissiveIntensity: 1.1, roughness: 0.3 }
              : { roughness: 0.95 },
          );
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const dir = scatterAround(centerDir, size, this.rng);
      const r = this.surfaceRadius(dir);
      const s = minScale + this.rng() * (maxScale - minScale);
      dummy.position.copy(dir).multiplyScalar(r - 0.15);
      q.setFromUnitVectors(UP, dir);
      dummy.quaternion.copy(q);
      dummy.rotateY(this.rng() * Math.PI * 2);
      if (d.id === "machina") {
        dummy.rotation.z = 0;
      }
      dummy.scale.set(s, s * (0.85 + this.rng() * 0.5), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const shade = 0.82 + this.rng() * 0.35;
      color.setHex(tint).multiplyScalar(shade);
      if (tint === 0xffffff) color.setScalar(shade);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.group.add(mesh);
  }

  private addLake(f: Feature, lava: boolean) {
    const d = this.def;
    const dir = this.featureDir(f);
    const level = d.radius - 0.12;
    const capAngle = f.size * 1.12;
    const geo = new THREE.SphereGeometry(level, 64, 24, 0, Math.PI * 2, 0, capAngle);
    const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir);
    geo.applyQuaternion(quat);
    const mat = lava
      ? new THREE.MeshStandardMaterial({
          color: 0xff5a14,
          emissive: new THREE.Color(0xff3c05),
          emissiveIntensity: 2.4,
          roughness: 0.5,
          metalness: 0.1,
        })
      : new THREE.MeshStandardMaterial({
          color: d.colors.water,
          emissive: new THREE.Color(d.colors.water),
          emissiveIntensity: 0.18,
          roughness: 0.12,
          metalness: 0.35,
          transparent: true,
          opacity: 0.9,
        });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    if (lava) {
      const light = new THREE.PointLight(0xff6a24, 12, 26, 2);
      light.position.copy(dir).multiplyScalar(d.radius - 1);
      this.group.add(light);
    }
  }

  private addRuins(dir: THREE.Vector3) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.def.colors.rock).lerp(new THREE.Color(0xd8d2bb), 0.32),
      roughness: 0.95,
      metalness: this.def.id === "machina" ? 0.6 : 0.02,
    });
    const accent = new THREE.MeshStandardMaterial({
      color: 0x0c1116,
      emissive: new THREE.Color(this.def.colors.accent),
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 4) * Math.PI - Math.PI / 2;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.2 + (i % 2) * 1.4, 0.8), mat);
      col.position.set(Math.cos(a) * 4.2, 1.6 + (i % 2) * 0.7, Math.sin(a) * 4.2);
      col.rotation.z = (i % 2 ? 1 : -1) * 0.06;
      group.add(col);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.6, 1.1), mat);
    lintel.position.y = 3.6;
    group.add(lintel);
    const glyph = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.2), accent);
    glyph.position.set(0, 3.0, 0.5);
    group.add(glyph);
    this.place(group, dir, -0.25);
  }

  private addPylons(f: Feature) {
    const dir = this.featureDir(f);
    const accent = new THREE.MeshStandardMaterial({
      color: 0x101820,
      emissive: new THREE.Color(this.def.colors.accent),
      emissiveIntensity: 1.5,
    });
    for (let i = 0; i < (f.count ?? 6); i++) {
      const d = scatterAround(dir, f.size, this.rng);
      const pylon = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 7.2, 6), INSTANCE_MATERIAL(0x2c3640, { metalness: 0.7, roughness: 0.35 }));
      mast.position.y = 3.6;
      pylon.add(mast);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 6), accent);
      band.position.y = 5.2;
      pylon.add(band);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 6), INSTANCE_MATERIAL(0x1a222a, { metalness: 0.8 }));
      cap.position.y = 7.4;
      pylon.add(cap);
      this.place(pylon, d, -0.2);
    }
  }

  private place(obj: THREE.Object3D, dir: THREE.Vector3, lift = 0) {
    obj.position.copy(dir).multiplyScalar(this.surfaceRadius(dir) + lift);
    obj.quaternion.setFromUnitVectors(UP, dir);
    obj.rotateY(this.rng() * Math.PI * 2);
    this.group.add(obj);
  }

  // ---------------------------------------------------------------- pickups

  private makeHalo(color: number, size: number): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    const c = new THREE.Color(color);
    const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
    g.addColorStop(0, `rgba(${rgb},0.85)`);
    g.addColorStop(0.35, `rgba(${rgb},0.28)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.9,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(size);
    return sprite;
  }

  private buildFragments(): Fragment[] {
    const d = this.def;
    const list: Fragment[] = [];
    const make = (lat: number, lon: number, secret: boolean, i: number) => {
      const dir = dirFromLatLon(lat, lon);
      const world = this.worldPosition(dir, 1.35);
      const group = new THREE.Group();
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(secret ? 0.55 : 0.42, 0),
        new THREE.MeshStandardMaterial({
          color: secret ? 0xffe8a8 : new THREE.Color(d.colors.accent),
          emissive: new THREE.Color(secret ? 0xffc860 : d.colors.accent),
          emissiveIntensity: secret ? 2.6 : 1.9,
          roughness: 0.2,
          metalness: 0.3,
        }),
      );
      shard.castShadow = true;
      group.add(shard);
      const halo = this.makeHalo(secret ? 0xffd27a : d.colors.accent, secret ? 3.4 : 2.2);
      group.add(halo);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(secret ? 0.95 : 0.78, 0.03, 4, 32),
        new THREE.MeshBasicMaterial({ color: secret ? 0xffd27a : d.colors.accent, transparent: true, opacity: 0.5 }),
      );
      ring.rotation.x = Math.PI / 2.4;
      group.add(ring);
      group.position.copy(world).sub(this.center);
      this.group.add(group);
      list.push({
        id: `${d.id}-frag-${i}`,
        secret,
        dir,
        world,
        mesh: group,
        halo,
        collected: false,
        phase: this.rng() * Math.PI * 2,
      });
    };
    d.fragments.forEach(([lat, lon], i) => make(lat, lon, false, i));
    make(d.secret[0], d.secret[1], true, d.fragments.length);
    return list;
  }

  private buildNodes(): ChallengeNode[] {
    const d = this.def;
    return d.nodes.map(([lat, lon], i) => {
      const dir = dirFromLatLon(lat, lon);
      const group = new THREE.Group();
      const baseMat = new THREE.MeshStandardMaterial({
        color: d.id === "machina" ? 0x2a3540 : d.colors.rock,
        roughness: 0.85,
        metalness: d.id === "machina" ? 0.8 : 0.05,
      });
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.95, 1.5, 8), baseMat);
      pedestal.position.y = 0.75;
      pedestal.castShadow = true;
      group.add(pedestal);
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.07, 6, 24),
        new THREE.MeshStandardMaterial({
          color: 0x101418,
          emissive: new THREE.Color(d.colors.accent),
          emissiveIntensity: 0.35,
        }),
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.52;
      group.add(collar);
      const orb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.34, 1),
        new THREE.MeshStandardMaterial({
          color: 0x0d1418,
          emissive: new THREE.Color(d.colors.accent),
          emissiveIntensity: 0.25,
          roughness: 0.25,
        }),
      );
      orb.position.y = 2.1;
      group.add(orb);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.025, 4, 40),
        new THREE.MeshBasicMaterial({
          color: d.colors.accent,
          transparent: true,
          opacity: 0.25,
        }),
      );
      ring.position.y = 2.1;
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      const world = this.worldPosition(dir, 0);
      this.place(group, dir, 0);
      return {
        id: `${d.id}-node-${i}`,
        dir,
        world,
        group,
        orb,
        ring,
        active: false,
        phase: i * 1.7,
      } satisfies ChallengeNode;
    });
  }

  private buildCheckpoint() {
    const d = this.def;
    const dir = dirFromLatLon(d.checkpoint[0], d.checkpoint[1]);
    const group = new THREE.Group();
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.13, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x3b464f, metalness: 0.6, roughness: 0.5 }),
    );
    post.position.y = 1.2;
    post.castShadow = true;
    group.add(post);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0x0c1116,
        emissive: new THREE.Color(d.colors.accent),
        emissiveIntensity: 2.2,
        roughness: 0.3,
      }),
    );
    beacon.position.y = 2.46;
    group.add(beacon);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.2, 8),
      new THREE.MeshStandardMaterial({
        color: 0x101820,
        emissive: new THREE.Color(d.colors.accent),
        emissiveIntensity: 1.1,
        roughness: 0.4,
      }),
    );
    collar.position.y = 2.12;
    group.add(collar);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.07, 6, 40),
      new THREE.MeshStandardMaterial({
        color: 0x11181c,
        emissive: new THREE.Color(d.colors.accent),
        emissiveIntensity: 0.5,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.28;
    group.add(ring);
    const light = new THREE.PointLight(d.colors.accent, 5, 12, 2);
    light.position.y = 2.3;
    group.add(light);
    const world = this.worldPosition(dir, 0);
    this.place(group, dir, 0);
    return {
      state: { dir, world },
      ring,
      light,
    };
  }

  private buildPad() {
    const d = this.def;
    const dir = dirFromLatLon(d.pad[0], d.pad[1]);
    const group = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.0, 3.2, 0.4, 40),
      new THREE.MeshStandardMaterial({
        color: 0x39454e,
        metalness: d.id === "machina" ? 0.85 : 0.4,
        roughness: 0.55,
      }),
    );
    base.position.y = 0.0;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.09, 8, 80),
      new THREE.MeshStandardMaterial({
        color: 0x0d1418,
        emissive: new THREE.Color(d.colors.accent),
        emissiveIntensity: 0.55,
        metalness: 0.6,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.3;
    group.add(ring);

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 2.02, 48),
      new THREE.MeshStandardMaterial({
        color: 0x11181d,
        emissive: new THREE.Color(d.colors.accent),
        emissiveIntensity: 0.14,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.26;
    group.add(inner);

    const pylons: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 2.2, 0.2),
        new THREE.MeshStandardMaterial({
          color: 0x2b353d,
          emissive: new THREE.Color(d.colors.accent),
          emissiveIntensity: 0.35,
          metalness: 0.7,
          roughness: 0.4,
        }),
      );
      pylon.position.set(Math.cos(a) * 2.72, 1.05, Math.sin(a) * 2.72);
      pylon.castShadow = true;
      group.add(pylon);
      pylons.push(pylon);
    }

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.9, 16, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: d.colors.accent,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 8;
    group.add(beam);

    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({
        color: d.colors.accent,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    core.rotation.x = -Math.PI / 2;
    core.position.y = 0.3;
    group.add(core);

    this.place(group, dir, 0.05);
    return { state: { dir, world: this.worldPosition(dir, 0) }, ring, beam, pylons };
  }

  // ---------------------------------------------------------------- runtime

  setNodeActive(index: number, active: boolean) {
    const node = this.nodes[index];
    if (!node) return;
    node.active = active;
    const orbMat = node.orb.material as THREE.MeshStandardMaterial;
    orbMat.emissiveIntensity = active ? 3.2 : 0.25;
    const ringMat = node.ring.material as THREE.MeshBasicMaterial;
    ringMat.opacity = active ? 0.85 : 0.25;
  }

  setPadUnlocked(unlocked: boolean) {
    const ringMat = this.padRing.material as THREE.MeshStandardMaterial;
    ringMat.emissiveIntensity = unlocked ? 2.6 : 0.55;
    const beamMat = this.padBeam.material as THREE.MeshBasicMaterial;
    beamMat.opacity = unlocked ? 0.12 : 0;
    for (const pylon of this.padPylons) {
      (pylon.material as THREE.MeshStandardMaterial).emissiveIntensity = unlocked ? 1.6 : 0.35;
    }
  }

  setCheckpointActive(active: boolean) {
    const ringMat = this.checkpointRing.material as THREE.MeshStandardMaterial;
    ringMat.emissiveIntensity = active ? 2.4 : 0.5;
    this.checkpointLight.intensity = active ? 9 : 5;
  }

  setFragmentCollected(index: number) {
    const frag = this.fragments[index];
    if (!frag) return;
    frag.collected = true;
    frag.mesh.visible = false;
  }

  resetFragments() {
    for (const f of this.fragments) {
      f.collected = false;
      f.mesh.visible = true;
    }
  }

  update(dt: number, time: number) {
    for (const f of this.fragments) {
      if (f.collected) continue;
      const t = time + f.phase;
      f.mesh.position.y = f.world.y - this.center.y + Math.sin(t * 1.6) * 0.18;
      f.mesh.rotation.y += dt * 0.9;
      f.mesh.rotation.x = Math.sin(t * 0.7) * 0.2;
      (f.halo.material as THREE.SpriteMaterial).opacity = 0.55 + Math.sin(t * 2.1) * 0.18;
    }
    for (const n of this.nodes) {
      const t = time + n.phase;
      n.orb.rotation.y += dt * 0.8;
      n.orb.position.y = 2.1 + Math.sin(t * 1.4) * 0.08;
      n.ring.rotation.z += dt * (n.active ? 1.4 : 0.25);
      if (n.active) {
        (n.orb.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.6 + Math.sin(t * 3) * 0.6;
      }
    }
    this.padRing.rotation.z += dt * 0.16;
    for (const ring of this.animatedRings) {
      ring.mesh.rotateOnAxis(ring.axis, dt * ring.speed);
    }
    const beamMat = this.padBeam.material as THREE.MeshBasicMaterial;
    if (beamMat.opacity > 0) {
      beamMat.opacity = 0.1 + Math.sin(time * 1.7) * 0.03;
    }
  }

  dispose() {
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
  }
}
