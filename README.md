# Genesis Engine 3D — Planetary & Evolutionary Sandbox

A zero-dependency, browser-based **3D planetary simulator and evolutionary sandbox** built with pure HTML5 Canvas, custom software 3D raytracing/projection, procedural Web Audio synthesis, and a modular 13,000+ part 3D creature engine (**Genisles**).

Runs 100% locally in your browser at **$0** — no build step, no backend server, and no paid APIs.

---

## Game Modes

On launch, a live **rotating 3D split-planet screen** (accompanied by procedural ambient space music) lets you choose between two modes:

- **Genesis Sandbox 1.0 (Creative God Mode)**
  - Sculpt continents, mountains, oceans, rivers, and craters, and paint custom biomes (Forest, Sakura, Crystal, Alien, Lava, Basalt, Desert, Snow, and more).
  - **3D Planet Cut & Shatter**: Slice the 3D planet apart into drifting segments to expose its glowing white-gold inner core, molten outer core, and convective magma mantle.
  - Trigger meteors, volcanic eruptions, Ice Ages, wildfires, and mass extinctions.
  - Build custom Genisles in the **13,000-Part Creature Lab**, replicate real-world animals via the keyless Wikipedia lookup, mutate species, and possess any creature directly.
- **Simulation Mode (Living Nature Engine)**
  - Watch a pure, untouched living world evolve naturally without god/editing tools.
  - Adjust live difficulty presets, explore freely across Globe, Map, and Street View, or enable **Documentary Go To Mode** for automated close-up wildlife framing with live natural-history narration.

---

## Key Features

- **12-Stage Evolutionary Timeline**:
  - **4–6B yr**: First microscopic cells appear at hydrothermal vents and reproduce via mitosis.
  - **7–9B yr**: Cells cluster into multicellular colonies.
  - **9–11B yr**: Translucent pre-animals and cells dominate the oceans.
  - **14–32B yr (Stages 1–8)**: Progressive fish evolution, early amphibians, insects, land megafauna, and flyers.
  - **32B+ yr (Infinite Adaptation Era)**: Endless biome adaptation and natural evolution of giant & colossal creatures.
  - Mass extinctions set the biosphere back a stage; corpses rot into species-accurate anatomical bone skeletons that persist for 500M years of in-game time.
- **Modular 3D Genisle Engine (`animal_models.js`)**:
  - Over 13,000 parametric modular parts (bodies, necks, heads, ears, horns, eyes, legs, arms, wings, tails) across `cell`, `cell_cluster`, `pre_animal`, `fish`, `insect`, and `land` forms.
  - Automatic 3D **`GapFiller`** mesh stitching eliminates gaps across limb, neck, and tail joints.
  - 10 hierarchical skeletal animations (`idle`, `walk`, `run`, `dig`, `burrow`, `attack`, `eat`, `sleep`, `fly`, `glide`), realistic swimming & over-water flight, and `.OBJ` mesh export.
- **Multiple 3D Viewports & Weather**:
  - **Globe View** (raytraced 3D sphere + multi-segment cut raytracer, clouds, rings, and moons), **Map View**, **Street View** (first-person exploration, 3D volumetric trees, crystal caves, and dynamic weather including rain, storms, lightning, blizzards, fog, and dust storms), plus an interactive **Solar System Sandbox** (`Shift + S` or zoom all the way out from Globe View).
- **100% Procedural Web Audio**:
  - Real-time synthesized ambient space music, loading screen theme, dynamic day/night soundscape, weather audio, and creature vocalizations scaled by size and archetype.

---

## Play Online (GitHub Pages)

- **Main Game**: https://jamiephutchins.github.io/Planet/
- **Standalone 3D Creature Studio**: https://jamiephutchins.github.io/Planet/animal_models_viewer.html

---

## Quick Start

### Option 1 — Run Locally (Recommended)
Start any static HTTP server in this folder so the browser loads all scripts cleanly:

```bash
# Python 3
python -m http.server 8765
```

Then open:
- **Main Game**: `http://127.0.0.1:8765/genesis_engine_3d_planetary_evolutionary_sandbox.html`
- **Standalone 3D Creature Studio**: `http://127.0.0.1:8765/animal_models_viewer.html`

### Option 2 — Open Directly
Double-click `genesis_engine_3d_planetary_evolutionary_sandbox.html` (or `animal_models_viewer.html`) to open it directly in any modern browser.

---

## Controls Quick Reference

| Context | Controls |
| --- | --- |
| **Globe / Map View** | Drag to orbit/pan · Scroll or `+` / `-` (or right Zoom Rail) to zoom |
| **Street View** | `W` `A` `S` `D` to move · Drag to look · `Space` jump/surface · `Shift` sprint/dive |
| **Possessed Creature** | `W` `A` `S` `D` steer · `Shift` sprint · `Space` jump · `Q` attack · `E` eat/drink · `R` recruit pack · `B` burrow |
| **Global Shortcuts** | `H` hide/show HUD · `Shift + S` open Solar System Sandbox |

---

## Project Structure

```text
Planet/
├── genesis_engine_3d_planetary_evolutionary_sandbox.html  # Main 3D game, simulation, renderers, audio & UI
├── animal_models.js                                       # 13,000+ part modular 3D Genisle mesh & animation engine
├── animal_models_viewer.html                              # Standalone 3D Genisle Studio & .OBJ exporter
├── genesis_engine_3d_planetary_evolutionary_sandbox_copy.html # Snapshot backup of the main game
└── README.md
```

---

## Privacy & Cost
- **Zero paid dependencies or API keys**: All rendering, AI creature synthesis, audio, and persistence (`localStorage`) run locally on your device.
- **Optional free Wikipedia lookup**: The Wiki Creature Replicator optionally queries the free, keyless public Wikipedia API (`en.wikipedia.org`) when you search for a real animal, and falls back offline automatically if unavailable.
