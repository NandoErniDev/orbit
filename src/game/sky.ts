import * as THREE from "three";

const STAR_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.z = gl_Position.w;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform float uTime;

  float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i);
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise3(p);
      p *= 2.07;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 col = mix(vec3(0.008, 0.012, 0.028), vec3(0.012, 0.018, 0.045), smoothstep(-0.6, 0.9, d.y));

    // Two soft nebula bands, kept far from the planets' readable silhouettes.
    float bandA = fbm(d * 2.4 + vec3(4.1, 1.7, 2.3));
    float bandB = fbm(d * 5.3 - vec3(2.2, 5.1, 1.1));
    float nebula = smoothstep(0.52, 0.86, bandA) * 0.75 + smoothstep(0.62, 0.92, bandB) * 0.35;
    vec3 nebulaColor = mix(vec3(0.12, 0.07, 0.24), vec3(0.05, 0.16, 0.24), smoothstep(-0.4, 0.6, d.y));
    col += nebulaColor * nebula * 0.55;

    // Three star layers: sparse bright anchors plus a dense dust of small stars.
    float stars = 0.0;
    for (int layer = 0; layer < 3; layer++) {
      float scale = 160.0 + float(layer) * 190.0;
      vec3 cell = floor(d * scale);
      float h = hash13(cell + float(layer) * 17.0);
      float threshold = 0.989 - float(layer) * 0.007;
      if (h > threshold) {
        vec3 center = (cell + 0.5) / scale;
        float dist = length(d - normalize(center));
        float brightness = smoothstep(0.0018, 0.0, dist) * (0.55 + 0.45 * fract(h * 91.7));
        brightness *= 0.55 + 0.45 * sin(uTime * (0.4 + float(layer) * 0.2) + h * 40.0);
        stars += brightness * (1.0 - float(layer) * 0.2);
      }
    }
    vec3 starColor = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.9, 0.76), fract(dot(d, vec3(12.1, 3.7, 8.3)) * 4.0));
    col += starColor * stars * 1.9;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function discTexture(color: string, edge: string, lit: string): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(96, 96, 6, 128, 128, 124);
  grad.addColorStop(0, lit);
  grad.addColorStop(0.6, color);
  grad.addColorStop(0.96, edge);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface SkyOptions {
  sunDirection: THREE.Vector3;
}

export class SpaceSky {
  readonly group = new THREE.Group();
  readonly sunDirection: THREE.Vector3;
  private readonly dome: THREE.Mesh;
  private readonly sun: THREE.Sprite;
  private readonly uniforms: { uTime: { value: number } };
  private readonly planets: { sprite: THREE.Sprite; orbit: number; speed: number; phase: number; radius: number; height: number }[] = [];

  constructor(options: SkyOptions) {
    this.sunDirection = options.sunDirection.clone().normalize();
    this.uniforms = { uTime: { value: 0 } };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(2600, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;
    this.group.add(this.dome);

    // The local star.
    const sunTex = discTexture("#ffb35c", "#ff6a1f", "#fff3d6");
    const sun = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: sunTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    );
    sun.scale.setScalar(620);
    sun.position.copy(this.sunDirection).multiplyScalar(2200);
    this.group.add(sun);
    this.sun = sun;

    // Distant worlds, deliberately low contrast so the playfield reads first.
    const far: [number, number, number, string, string, string][] = [
      [0.95, 1500, 380, "#5b4a7a", "#2a2140", "#a58cc9"],
      [-0.55, 2.2, 260, "#3f6470", "#152a33", "#89c6cf"],
      [2.4, 0.35, 190, "#7a5a45", "#2a1c14", "#d3a67e"],
    ];
    for (const [angle, height, size, color, edge, lit] of far) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: discTexture(color, edge, lit),
          transparent: true,
          depthWrite: false,
          opacity: 0.85,
        }),
      );
      sprite.scale.setScalar(size);
      const radius = 1900;
      sprite.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
      this.group.add(sprite);
      this.planets.push({ sprite, orbit: angle, speed: 0.001 + Math.random() * 0.002, phase: 0, radius, height });
    }
  }

  /** Keeps the visible star aligned with the key light as the player circles a world. */
  setSunDirection(direction: THREE.Vector3) {
    this.sun.position.copy(direction).normalize().multiplyScalar(2200);
  }

  update(dt: number, camera: THREE.Camera, time: number) {
    this.uniforms.uTime.value = time;
    this.dome.position.copy(camera.position);
    for (const p of this.planets) {
      p.orbit += p.speed * dt;
      p.sprite.position.set(Math.cos(p.orbit) * p.radius, p.height, Math.sin(p.orbit) * p.radius);
    }
  }
}
