import * as THREE from "three";

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number) {
  return t * t * (3 - 2 * t);
}

/** Smooth value noise in 3D, stable across builds. */
export function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = fade(x - xi);
  const yf = fade(y - yi);
  const zf = fade(z - zi);
  const c000 = hash3(xi, yi, zi);
  const c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi);
  const c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1);
  const c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1);
  const c111 = hash3(xi + 1, yi + 1, zi + 1);
  const x00 = lerp(c000, c100, xf);
  const x10 = lerp(c010, c110, xf);
  const x01 = lerp(c001, c101, xf);
  const x11 = lerp(c011, c111, xf);
  return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
}

export function fbm3(v: THREE.Vector3, octaves = 4, gain = 0.5, lacunarity = 2.03): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  const p = v.clone();
  for (let i = 0; i < octaves; i++) {
    sum += noise3(p.x, p.y, p.z) * amp;
    norm += amp;
    amp *= gain;
    p.multiplyScalar(lacunarity);
  }
  return sum / norm;
}

export function ridge3(v: THREE.Vector3, octaves = 3): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  const p = v.clone();
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise3(p.x, p.y, p.z) * 2 - 1);
    sum += n * n * amp;
    norm += amp;
    amp *= 0.5;
    p.multiplyScalar(2.1);
  }
  return sum / norm;
}

export function randomUnit(rng: () => number, out = new THREE.Vector3()): THREE.Vector3 {
  const z = rng() * 2 - 1;
  const a = rng() * Math.PI * 2;
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  return out.set(Math.cos(a) * r, z, Math.sin(a) * r);
}

/** A direction jittered inside a cone of the given angular radius. */
export function scatterAround(center: THREE.Vector3, angle: number, rng: () => number): THREE.Vector3 {
  const u = randomUnit(rng);
  const t = Math.acos(clamp(1 - rng() * (1 - Math.cos(angle)), -1, 1));
  const ref = Math.abs(center.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(ref, center).normalize();
  const bitangent = new THREE.Vector3().crossVectors(center, tangent).normalize();
  const phi = rng() * Math.PI * 2;
  return center
    .clone()
    .multiplyScalar(Math.cos(t))
    .addScaledVector(tangent, Math.sin(t) * Math.cos(phi))
    .addScaledVector(bitangent, Math.sin(t) * Math.sin(phi))
    .normalize()
    .addScaledVector(u, 0);
}

export const angleBetween = (a: THREE.Vector3, b: THREE.Vector3) =>
  Math.acos(clamp(a.dot(b), -1, 1));
