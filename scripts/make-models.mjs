/**
 * Authors the game's GLTF assets. Run with `npm run models`.
 * Geometry is intentionally low-poly so the astronaut reads as part of the
 * same stylised world as the planets.
 */
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

const here = dirname(fileURLToPath(import.meta.url));

// GLTFExporter embeds buffers as data URIs via FileReader, which Node lacks.
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class FileReader {
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = `data:${blob.type || "application/octet-stream"};base64,${Buffer.from(buffer).toString("base64")}`;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
      });
    }
  };
}

function material(color, roughness = 0.75, metalness = 0.05, emissive = 0x000000) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: new THREE.Color(emissive),
    emissiveIntensity: emissive ? 1.2 : 0,
  });
}

const suit = material(0xe9e5d9, 0.82, 0.04);
const suitDark = material(0xcfc9bb, 0.85, 0.05);
const accent = material(0xff7a3c, 0.6, 0.1, 0x401404);
const visor = material(0x0b1720, 0.08, 0.9, 0x0a2230);
const metal = material(0x8b949c, 0.5, 0.45);

const root = new THREE.Group();
root.name = "explorer";

const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.58, 0.34), suit);
torso.position.set(0, 1.08, 0);
root.add(torso);

const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.36), suitDark);
shoulder.position.set(0, 1.33, 0);
root.add(shoulder);

const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.36), accent);
belt.position.set(0, 0.83, 0);
root.add(belt);

const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), suit);
helmet.position.set(0, 1.62, 0);
helmet.name = "helmet";
root.add(helmet);

const visorMesh = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 14), visor);
visorMesh.scale.set(1, 0.82, 0.55);
visorMesh.position.set(0, 1.63, 0.15);
root.add(visorMesh);

const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.6, 0.22), suitDark);
pack.position.set(0, 1.12, -0.28);
root.add(pack);

const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), metal);
antenna.position.set(0.16, 1.92, -0.06);
root.add(antenna);

const lampL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8), accent);
lampL.rotation.x = Math.PI / 2;
lampL.position.set(-0.16, 1.4, 0.19);
root.add(lampL);
const lampR = lampL.clone();
lampR.position.x = 0.16;
root.add(lampR);

function limb(name, x, y, side, isArm) {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(x, y, 0);
  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(isArm ? 0.15 : 0.18, isArm ? 0.46 : 0.5, isArm ? 0.15 : 0.2),
    isArm ? suit : suitDark,
  );
  upper.position.y = isArm ? -0.23 : -0.25;
  pivot.add(upper);
  if (isArm) {
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.17), accent);
    glove.position.y = -0.52;
    pivot.add(glove);
  } else {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.3), metal);
    boot.position.set(0, -0.56, 0.05);
    pivot.add(boot);
  }
  pivot.rotation.z = side * 0.06;
  root.add(pivot);
  return pivot;
}

limb("armL", -0.34, 1.34, -1, true);
limb("armR", 0.34, 1.34, 1, true);
limb("legL", -0.14, 0.82, -1, false);
limb("legR", 0.14, 0.82, 1, false);

const chest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.05), accent);
chest.position.set(0, 1.15, 0.18);
root.add(chest);

root.traverse((child) => {
  if (child.isMesh) {
    child.castShadow = true;
    child.receiveShadow = true;
  }
});

const exporter = new GLTFExporter();
const json = await new Promise((resolveJson, reject) => {
  exporter.parse(
    root,
    (result) => resolveJson(result),
    reject,
    { binary: false, onlyVisible: true, trs: true },
  );
});

await mkdir(resolve(here, "../public/models"), { recursive: true });
const target = resolve(here, "../public/models/astronaut.gltf");
await writeFile(target, JSON.stringify(json));
console.log(`wrote ${target} (${(JSON.stringify(json).length / 1024).toFixed(1)} kB)`);
