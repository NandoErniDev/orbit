import * as THREE from "three";

export type PlanetId = "verdant" | "dune" | "nivalis" | "vulcan" | "machina";

export type FeatureKind =
  | "forest"
  | "rocks"
  | "water"
  | "lava"
  | "spires"
  | "crystals"
  | "pillars"
  | "ruins"
  | "panels"
  | "pylons";

export interface Feature {
  kind: FeatureKind;
  lat: number;
  lon: number;
  /** Angular radius in radians. */
  size: number;
  count?: number;
  depth?: number;
}

export interface PlanetDef {
  id: PlanetId;
  name: string;
  epithet: string;
  biome: string;
  lore: string;
  objective: string;
  radius: number;
  gravity: number;
  relief: number;
  ridges: number;
  friction: number;
  /** Slippery worlds keep momentum. */
  slippery: boolean;
  hazard: "heat" | null;
  colors: {
    low: number;
    mid: number;
    high: number;
    rock: number;
    accent: number;
    atmosphere: number;
    water: number;
  };
  center: [number, number, number];
  seed: number;
  features: Feature[];
  spawn: [number, number];
  pad: [number, number];
  checkpoint: [number, number];
  fragments: [number, number][];
  secret: [number, number];
  nodes: [number, number][];
}

export const dirFromLatLon = (lat: number, lon: number, out = new THREE.Vector3()) => {
  const phi = (lat * Math.PI) / 180;
  const theta = (lon * Math.PI) / 180;
  const c = Math.cos(phi);
  return out.set(c * Math.cos(theta), Math.sin(phi), c * Math.sin(theta)).normalize();
};

const feature = (kind: FeatureKind, lat: number, lon: number, size: number, extra: Partial<Feature> = {}): Feature => ({
  kind,
  lat,
  lon,
  size,
  ...extra,
});

export const PLANETS: PlanetDef[] = [
  {
    id: "verdant",
    name: "Verdant",
    epithet: "The Overgrown",
    biome: "Forest world",
    lore:
      "A young world that never stopped growing. The survey team planted a nursery here and left before the canopy swallowed the landing pads. Something in the soil still remembers the gate code.",
    objective: "Light the three seed shrines and recover the grove's energy.",
    radius: 24,
    gravity: 16,
    relief: 2.6,
    ridges: 0.55,
    friction: 1,
    slippery: false,
    hazard: null,
    colors: {
      low: 0x1f4630,
      mid: 0x4a8a45,
      high: 0xb9d98c,
      rock: 0x6a6a56,
      accent: 0x91f0a4,
      atmosphere: 0x8fe8c8,
      water: 0x3f9fae,
    },
    center: [0, 0, 0],
    seed: 11,
    features: [
      feature("forest", -6, 22, 0.55, { count: 120 }),
      feature("forest", 32, 150, 0.48, { count: 100 }),
      feature("forest", 48, 296, 0.4, { count: 70 }),
      feature("water", -42, 118, 0.3, { depth: 2.6 }),
      feature("water", 12, 208, 0.22, { depth: 1.8 }),
      feature("rocks", -28, 340, 0.35, { count: 40 }),
      feature("ruins", -18, 64, 0.12),
    ],
    spawn: [-24, 82],
    pad: [-2, 108],
    checkpoint: [-21, 86],
    fragments: [
      [4, 44],
      [-36, 150],
      [28, 248],
      [-54, 320],
      [46, 78],
    ],
    secret: [-68, 196],
    nodes: [
      [-58, 38],
      [18, 132],
      [58, 238],
    ],
  },
  {
    id: "dune",
    name: "Dune",
    epithet: "The Patient",
    biome: "Desert world",
    lore:
      "Wind has been editing this world for a billion years. The observatory rings are older than the sand that buried them, and the dials still point at a star that is no longer there.",
    objective: "Wake the three sun-dials beneath the dunes.",
    radius: 22,
    gravity: 14,
    relief: 2.1,
    ridges: 0.85,
    friction: 1,
    slippery: false,
    hazard: null,
    colors: {
      low: 0x6d4424,
      mid: 0xbf8646,
      high: 0xf0cf95,
      rock: 0x8a5b32,
      accent: 0xffc978,
      atmosphere: 0xf0b878,
      water: 0x2d6c7a,
    },
    center: [126, 16, 58],
    seed: 23,
    features: [
      feature("pillars", 30, 214, 0.22, { count: 14 }),
      feature("ruins", -40, 300, 0.16),
      feature("rocks", 10, 50, 0.4, { count: 55 }),
      feature("rocks", -50, 130, 0.35, { count: 40 }),
      feature("pillars", -12, 340, 0.18, { count: 9 }),
    ],
    spawn: [-22, 88],
    pad: [-10, 102],
    checkpoint: [-19, 91],
    fragments: [
      [8, 62],
      [-32, 142],
      [38, 178],
      [-2, 258],
      [-52, 18],
    ],
    secret: [72, 314],
    nodes: [
      [24, 78],
      [-36, 198],
      [54, 22],
    ],
  },
  {
    id: "nivalis",
    name: "Nivalis",
    epithet: "The Quiet",
    biome: "Ice world",
    lore:
      "Nothing here melts. The survey station's thermal vents are the only warm objects for a hundred thousand kilometres, and the ice beneath them has started to sing.",
    objective: "Thaw the three thermal vents and steady the ice.",
    radius: 20,
    gravity: 10,
    relief: 2.9,
    ridges: 0.75,
    friction: 0.16,
    slippery: true,
    hazard: null,
    colors: {
      low: 0x5b7fa6,
      mid: 0xbcd9ee,
      high: 0xf4fbff,
      rock: 0x54718f,
      accent: 0x9fe9ff,
      atmosphere: 0xcfeaff,
      water: 0x2f6f8f,
    },
    center: [38, -34, 146],
    seed: 37,
    features: [
      feature("spires", 36, 176, 0.3, { count: 32 }),
      feature("crystals", -46, 262, 0.26, { count: 24 }),
      feature("spires", 18, 318, 0.22, { count: 22 }),
      feature("rocks", -18, 40, 0.35, { count: 30 }),
      feature("ruins", 2, 140, 0.12),
    ],
    spawn: [-16, 62],
    pad: [4, 82],
    checkpoint: [-13, 66],
    fragments: [
      [12, 22],
      [44, 118],
      [-26, 202],
      [0, 282],
      [-60, 338],
    ],
    secret: [76, 142],
    nodes: [
      [28, 58],
      [-42, 158],
      [8, 258],
    ],
  },
  {
    id: "vulcan",
    name: "Vulcan",
    epithet: "The Furnace",
    biome: "Volcanic world",
    lore:
      "The colony never finished. The coolant grid still cycles, the lava still rises, and the launch gate's warning siren has been running so long it sounds like weather.",
    objective: "Open the three coolant valves before the heat climbs.",
    radius: 21,
    gravity: 18,
    relief: 3.1,
    ridges: 0.65,
    friction: 1,
    slippery: false,
    hazard: "heat",
    colors: {
      low: 0x1d1113,
      mid: 0x47241f,
      high: 0x7a3b2c,
      rock: 0x221416,
      accent: 0xff7238,
      atmosphere: 0xff7a4a,
      water: 0xff5a18,
    },
    center: [-108, 22, 96],
    seed: 51,
    features: [
      feature("lava", 2, 24, 0.26, { depth: 2.4 }),
      feature("lava", 38, 206, 0.3, { depth: 2.8 }),
      feature("lava", -48, 300, 0.2, { depth: 2 }),
      feature("pillars", -20, 130, 0.2, { count: 18 }),
      feature("rocks", 30, 70, 0.4, { count: 45 }),
      feature("ruins", -35, 246, 0.14),
    ],
    spawn: [-30, 118],
    pad: [-13, 132],
    checkpoint: [-28, 121],
    fragments: [
      [-12, 62],
      [24, 112],
      [50, 248],
      [-44, 42],
      [6, 318],
    ],
    secret: [80, 198],
    nodes: [
      [34, 42],
      [-20, 188],
      [58, 288],
    ],
  },
  {
    id: "machina",
    name: "Machina",
    epithet: "The Remembering",
    biome: "Artificial world",
    lore:
      "No one built this world. It assembled itself from the survey ship's fabricator, one instruction at a time, and has been waiting for a crew that never arrived. Its gravity is not natural. It is a decision.",
    objective: "Reconnect the three logic nodes and wake the machine.",
    radius: 19,
    gravity: 12,
    relief: 1.2,
    ridges: 0.2,
    friction: 1,
    slippery: false,
    hazard: null,
    colors: {
      low: 0x1b2129,
      mid: 0x39434f,
      high: 0x66727f,
      rock: 0x131820,
      accent: 0x5fe8f2,
      atmosphere: 0x6fd8ff,
      water: 0x1b2f3a,
    },
    center: [-124, -20, -64],
    seed: 71,
    features: [
      feature("panels", 6, 30, 0.5, { count: 90 }),
      feature("panels", -35, 220, 0.4, { count: 60 }),
      feature("pylons", 34, 92, 0.24, { count: 8 }),
      feature("pylons", -8, 308, 0.2, { count: 6 }),
      feature("ruins", 0, 0, 0.1),
      feature("rocks", 52, 160, 0.28, { count: 24 }),
    ],
    spawn: [20, 60],
    pad: [4, 74],
    checkpoint: [16, 53],
    fragments: [
      [18, 42],
      [-22, 122],
      [42, 176],
      [-44, 252],
      [4, 312],
    ],
    secret: [84, 62],
    nodes: [
      [-14, 62],
      [36, 142],
      [2, 242],
    ],
  },
];

export const PLANET_BY_ID = Object.fromEntries(PLANETS.map((p) => [p.id, p])) as Record<PlanetId, PlanetDef>;

export function nextPlanet(id: PlanetId): PlanetId | null {
  const i = PLANETS.findIndex((p) => p.id === id);
  return i >= 0 && i < PLANETS.length - 1 ? PLANETS[i + 1].id : null;
}
