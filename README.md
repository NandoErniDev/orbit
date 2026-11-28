# ORBIT

**A planetary gravity adventure.** Walk over the entire surface of five small worlds — across the horizon, down the far side, and back again — collect energy fragments, wake ancient machinery and open the launch gates.

**Live:** https://orbit.naerdev.ch

![ORBIT title screen](./docs/screenshots/title.jpg)

---

## What it is

ORBIT is a browser 3D adventure built around one idea: **gravity is local, and it points wherever the nearest world is.**

There is no fixed "down". The astronaut is held to each planet by an inverse-square field, and their body, camera and movement plane rotate continuously as they cross the surface. Jump high enough and the field of another world can take over — the launch gates turn that into a deliberate travel mechanic.

The game is a complete loop, not a physics demo:

1. Land on a world and orient yourself.
2. Recover energy fragments (five visible, one deliberately hidden).
3. Activate three challenge nodes scattered across the planet.
4. The launch gate opens; a beam of light marks it from anywhere on the horizon.
5. Fly to the next world and repeat.
6. Optional: reach 100% survey completion by finding every fragment, node, challenge and secret.

---

## Screenshots

| | |
|---|---|
| ![Verdant](./docs/screenshots/verdant.jpg) | ![Dune](./docs/screenshots/dune.jpg) |
| **Verdant** — forest, hills, a lit launch gate | **Dune** — sun-dials, pillars and open dunes |
| ![Machina](./docs/screenshots/machina.jpg) | ![Title screen](./docs/screenshots/title.jpg) |
| **Machina** — artificial crust, orbital rings | The animated title system |

---

## Controls

| Input | Action |
| --- | --- |
| **W A S D** | Move relative to the surface under your feet |
| **Mouse** | Look (click the canvas to lock the pointer; dragging also works) |
| **Space** | Jump |
| **Shift** | Run |
| **E** | Interact — nodes, checkpoints, launch gate |
| **Esc** | Pause / resume |
| **J** | Journal (worlds, fragments, secrets) |
| **M** | World chart |
| **Wheel** | Camera distance |

**Controller:** left stick moves, right stick looks, **A** jumps, **X** interacts, **Start** pauses.

---

## The five worlds

| World | Character | Gravity | Signature |
| --- | --- | --- | --- |
| **Verdant** — *The Overgrown* | Forest world | 16 m/s² | Pine forests, lakes, sunken ruins, seed shrines |
| **Dune** — *The Patient* | Desert world | 14 m/s² | Dunes, ancient pillars, sun-dial nodes |
| **Nivalis** — *The Quiet* | Ice world | 10 m/s² | Slippery ice, crystal fields, low gravity |
| **Vulcan** — *The Unfinished* | Volcanic world | 18 m/s² | Glowing lava seas that drain suit energy |
| **Machina** — *The Remembering* | Artificial world | 12 m/s² | Metal crust, panel fields, three orbital rings |

Each world has its own palette, atmosphere colour, terrain relief, prop set, ambience and challenge. Nivalis keeps momentum (low friction); Vulcan burns you if you walk into a lava basin.

---

## Systems

### Spherical gravity

Every frame the engine sums the pull of all five worlds:

```
g(p) = Σ  Gᵢ · Rᵢ² / |p − Cᵢ|²  ·  (Cᵢ − p) / |Cᵢ − p|
```

The dominant term defines "up". The player is snapped to the analytic surface while grounded, and the camera's up-vector is smoothed separately so crossing a ridge never flips the view. Jumps are integrated in the combined field, which means a running jump from a small moon can genuinely be captured by a neighbouring planet.

### Analytic terrain, one source of truth

Each planet is an icosphere (detail 5) displaced by a shared height function built from fractal value noise and ridged noise, with basins carved for lakes and lava. The **same function** is used for the rendered mesh and for collision: `surfaceRadius(dir)` is exact everywhere, so there are no raycasts per frame and no mismatch between what you see and what you stand on.

### Movement and camera

Movement is built in a tangent basis derived from the local up-vector. Input is projected onto the surface plane, acceleration is friction-based (lower on Nivalis), and the character's orientation is a basis matrix from `(right, up, forward)` slerped toward the target. The chase camera samples the terrain between the player and the desired position and pulls in before it can enter a hill.

### Interplanetary travel

The launch gate computes a velocity toward the destination, then a gentle navigation-thruster curve keeps the arc readable while planetary gravity still bends it. Landing uses a swept test against every planet's surface, so a fast descent cannot tunnel through a crust. Flights take roughly 5–6 seconds and end with a landing, a suit top-up and a new ambience.

### Physical props

Loose survey debris (25 shards across the system) is integrated in the same gravity field: it falls toward the nearest world, bounces, settles on the surface and can be kicked by walking into it. Energy fragments and node orbs are animated in local space.

### Rendering

- Three.js with an imperative game loop mounted inside React.
- ACES tone mapping, subtle UnrealBloom, 2048² PCF shadows.
- Flat-shaded, vertex-coloured terrain; instanced forests, rocks, crystals, pillars, panels and ground detail.
- Custom atmosphere rim shader, procedural star/nebula sky shader, distant planet sprites.
- A local "sun" key light follows the player's horizon so every hemisphere stays lit, with a camera-side fill for shape.
- Quality presets (low/medium/high) control pixel ratio, shadow map size, bloom and antialiasing.

### Audio

All sound is synthesised at runtime with WebAudio — per-world ambience drones, plus jump, landing, pickup, secret, node, launch, checkpoint, hurt and UI cues. No audio files are shipped; audio starts after the first interaction.

### GLTF assets

The astronaut is an authored GLTF with named limb pivots (`armL`, `armR`, `legL`, `legR`). It is generated by a script:

```bash
npm run models   # writes public/models/astronaut.gltf
```

The loader falls back to an equivalent procedural astronaut if the asset cannot be fetched.

---

## Progression and save

- Five fragments + one hidden fragment, three nodes and one challenge per world.
- Completing the challenge unlocks the next world and opens the gate.
- Survey percentage counts fragments, nodes, challenges and secrets across all five worlds.
- Progress persists to `localStorage` under `orbit.save.v1` on pickups, checkpoints, landings and settings changes.
- **Continue** restores planet, position, unlocks, checkpoints and settings.
- Settings cover graphics quality, pixel ratio, shadows, bloom, FOV, volume, sensitivity, invert-Y and reduced motion.

---

## Tech stack

- **TypeScript**, **Vite 8**, **React 19**
- **Three.js** (WebGL2, EffectComposer, UnrealBloomPass, GLTFLoader, GLTFExporter)
- No physics engine: the gravity field, character controller, debris and landing tests are custom, which keeps spherical orientation exact and the simulation predictable.
- Custom GLSL for the sky and atmospheres
- Procedural WebAudio
- Deployed as a static Vite build on **Vercel**, DNS on **Cloudflare**

---

## Run locally

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm run models     # regenerate the astronaut GLTF
```

Requires Node 20+ and a WebGL2 browser (Chrome, Edge, Safari 16+, Firefox).

---

## Project layout

```
orbit/
├─ public/
│  ├─ models/astronaut.gltf      # generated, named limb pivots
│  └─ favicon.svg
├─ scripts/
│  └─ make-models.mjs            # GLTF authoring pipeline
├─ src/
│  ├─ game/
│  │  ├─ engine.ts               # game loop, gravity, camera, travel, UI state
│  │  ├─ planets.ts              # all five worlds, coordinates, lore
│  │  ├─ planet.ts               # terrain, props, pickups, nodes, gates
│  │  ├─ player.ts               # spherical frame, astronaut, animation
│  │  ├─ noise.ts                # value noise, fbm, ridge, scattering
│  │  ├─ sky.ts                  # star/nebula shader, sun, distant worlds
│  │  ├─ save.ts                 # schema, settings, completion
│  │  ├─ audio.ts                # procedural WebAudio
│  │  └─ input.ts                # keyboard, mouse, pointer lock, gamepad
│  ├─ ui/                        # Title, HUD, panels, tutorial, toasts
│  ├─ App.tsx
│  └─ styles.css
└─ docs/screenshots/
```

---

## Deployment

The game is a static build — `dist/` can be hosted anywhere.

- **Vercel** builds `npm run build` and serves `dist/`.
- **Cloudflare DNS** publishes `orbit.naerdev.ch` as a CNAME to `cname.vercel-dns.com` (DNS-only), with the domain attached to the Vercel project.

To deploy your own copy:

```bash
npm run build
npx vercel --prod
```

Then add the domain in Vercel and point a CNAME at `cname.vercel-dns.com`.

---

## Notes and limitations

- Designed for desktop browsers with a keyboard and mouse; a controller works, touch does not.
- Audio requires a user gesture (browser autoplay policy).
- The astronaut GLTF is generated geometry, not a scanned or third-party asset.
- Everything else — terrain, vegetation, sky, props, audio — is procedural.
- The first frame can take a moment while the five worlds are built.

---

## Credits

Design, code, shaders, procedural art and sound: built for this project.
Engine: [Three.js](https://threejs.org). UI: [React](https://react.dev). Build: [Vite](https://vite.dev).
