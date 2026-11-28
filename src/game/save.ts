import type { PlanetId } from "./planets";
import { PLANETS } from "./planets";

export type Quality = "low" | "medium" | "high";

export interface Settings {
  quality: Quality;
  bloom: boolean;
  shadows: boolean;
  sensitivity: number;
  invertY: boolean;
  volume: number;
  fov: number;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: "high",
  bloom: true,
  shadows: true,
  sensitivity: 1,
  invertY: false,
  volume: 0.55,
  fov: 70,
};

export interface PlanetProgress {
  fragments: boolean[];
  nodes: boolean[];
  checkpoint: boolean;
  challenge: boolean;
}

export interface OrbitSave {
  version: 1;
  createdAt: number;
  updatedAt: number;
  playtime: number;
  planet: PlanetId;
  position: [number, number, number];
  unlocked: PlanetId[];
  progress: Record<PlanetId, PlanetProgress>;
  tutorialSeen: boolean;
  settings: Settings;
}

const KEY = "orbit.save.v1";
export const FRAGMENTS_PER_PLANET = 6;
export const NODES_PER_PLANET = 3;

export function emptyProgress(): PlanetProgress {
  return {
    fragments: Array.from({ length: FRAGMENTS_PER_PLANET }, () => false),
    nodes: Array.from({ length: NODES_PER_PLANET }, () => false),
    checkpoint: false,
    challenge: false,
  };
}

export function newSave(settings: Settings = DEFAULT_SETTINGS): OrbitSave {
  const progress = {} as Record<PlanetId, PlanetProgress>;
  for (const p of PLANETS) progress[p.id] = emptyProgress();
  return {
    version: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    playtime: 0,
    planet: "verdant",
    position: [0, 0, 0],
    unlocked: ["verdant"],
    progress,
    tutorialSeen: false,
    settings: { ...settings },
  };
}

export function loadSave(): OrbitSave | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OrbitSave>;
    if (!parsed || parsed.version !== 1) return null;
    const save = newSave();
    save.createdAt = parsed.createdAt ?? save.createdAt;
    save.updatedAt = parsed.updatedAt ?? save.updatedAt;
    save.playtime = parsed.playtime ?? 0;
    save.planet = (parsed.planet as PlanetId) ?? "verdant";
    save.position = Array.isArray(parsed.position) ? (parsed.position as [number, number, number]) : save.position;
    save.unlocked = Array.isArray(parsed.unlocked) && parsed.unlocked.length ? (parsed.unlocked as PlanetId[]) : ["verdant"];
    save.tutorialSeen = Boolean(parsed.tutorialSeen);
    save.settings = { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) };
    for (const p of PLANETS) {
      const entry = parsed.progress?.[p.id];
      save.progress[p.id] = entry
        ? {
            fragments: Array.from({ length: FRAGMENTS_PER_PLANET }, (_, i) => Boolean(entry.fragments?.[i])),
            nodes: Array.from({ length: NODES_PER_PLANET }, (_, i) => Boolean(entry.nodes?.[i])),
            checkpoint: Boolean(entry.checkpoint),
            challenge: Boolean(entry.challenge),
          }
        : emptyProgress();
    }
    return save;
  } catch {
    return null;
  }
}

export function writeSave(save: OrbitSave) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage can be unavailable in private modes */
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function hasSave(): boolean {
  return loadSave() !== null;
}

export function completion(save: OrbitSave): number {
  let done = 0;
  let total = 0;
  for (const p of PLANETS) {
    const progress = save.progress[p.id];
    done += progress.fragments.filter(Boolean).length;
    total += FRAGMENTS_PER_PLANET;
    done += progress.nodes.filter(Boolean).length;
    total += NODES_PER_PLANET;
  }
  total += PLANETS.length;
  done += PLANETS.filter((p) => save.progress[p.id].challenge).length;
  return Math.round((done / total) * 100);
}
