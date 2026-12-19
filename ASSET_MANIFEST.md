# Solaris Coast v1.0 — 3D Asset Manifest & Licenses

Every external 3D asset bundled inside `/public/models/` (copied to `/dist/models/` and packaged offline inside `Payload/App.app/public/models/` in the iOS `.ipa`) is legally licensed under **CC0 1.0 Public Domain** or **CC-BY 4.0**. Zero copyrighted GTA assets or unverified models are included.

## 1. Bundled GLB Models (`public/models/`)

| Local File | Role in Game | Original Source | Author / Maintainer | License (SPDX) | Attribution Required |
| --- | --- | --- | --- | --- | --- |
| `car/sedan-sports.glb` | Sports car (`Apex GT`) | [Kenney Car Kit](https://kenney.nl/assets/car-kit) via [shorepine/kenney](https://github.com/shorepine/kenney/tree/main/3d/car) | Kenney (`www.kenney.nl`) | `CC0-1.0` | No (credited voluntarily) |
| `car/suv-luxury.glb` | SUV (`Coastline X`) | Kenney Car Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `car/truck.glb` | Pickup truck (`Hauler 4x4`) | Kenney Car Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `car/police.glb` | Police interceptor (`SC-PD Cruiser`) | Kenney Car Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `car/taxi.glb` | Bundled reserve vehicle | Kenney Car Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `car/van.glb` | Bundled reserve vehicle | Kenney Car Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `car/Textures/colormap.png` | Vehicle colormap texture | Kenney Car Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `watercraft/boat-speed-a.glb` | Driveable speedboat (`KeyRunner`) | [Kenney Watercraft Pack](https://kenney.nl/assets/watercraft-pack) via `shorepine/kenney` | Kenney | `CC0-1.0` | No |
| `watercraft/boat-sail-a.glb` | Moored harbor sailboats | Kenney Watercraft Pack (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `watercraft/Textures/colormap.png` | Watercraft colormap texture | Kenney Watercraft Pack (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `commercial/skyscraper-a.glb` | Downtown accent skyscraper | [Kenney City Kit Commercial](https://kenney.nl/assets/city-kit-commercial) via `shorepine/kenney` | Kenney | `CC0-1.0` | No |
| `commercial/skyscraper-c.glb` | Downtown accent skyscraper | Kenney City Kit Commercial (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `commercial/Textures/colormap.png` | Commercial building colormap | Kenney City Kit Commercial (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `suburban/house-a.glb` | Suburban coastal villa | [Kenney City Kit Suburban](https://kenney.nl/assets/city-kit-suburban) via `shorepine/kenney` | Kenney | `CC0-1.0` | No |
| `suburban/house-f.glb` | Suburban coastal villa | Kenney City Kit Suburban (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `suburban/Textures/colormap.png` | Suburban house colormap | Kenney City Kit Suburban (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `palm-tall.glb` | Tall coastal palm tree | [Kenney Nature Kit](https://kenney.nl/assets/nature-kit) via `shorepine/kenney` | Kenney | `CC0-1.0` | No |
| `palm-bend.glb` | Bent beach palm tree | Kenney Nature Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `pine-tree.glb` | Pine Ridge & Canyon Bluffs pine | Kenney Nature Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `rock-large.glb` | Shoreline & bluff boulders | Kenney Nature Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `sofa-corner.glb` | Casa Solis patio sectional sofa | [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) via `shorepine/kenney` | Kenney | `CC0-1.0` | No |
| `pool-lounger.glb` | Casa Solis poolside loungers | Kenney Furniture Kit (`shorepine/kenney`) | Kenney | `CC0-1.0` | No |
| `cesium-man.glb` | Rigged walking pedestrian (`AnimationClip`) | [KhronosGroup/glTF-Sample-Assets — CesiumMan](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan) | Cesium | `CC-BY-4.0` | **Yes** — "CesiumMan" by Cesium, licensed under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) (Cesium trademark/logo excluded) |

## 2. Original Procedural Assets Generated in Code

The following assets are generated locally in TypeScript/WebGL/Web Audio so they stay customizable, ultra-low-memory for iPhone XR (3 GB RAM), and free of external licensing restrictions:

- **Playable protagonists** (`Lucas Vega` & `Maya Brooks`): custom capsule rigs with live jacket/hair/sunglasses customization, facial expression textures, ragdoll physics, and 7 composite 3D weapon models (`Hands`, `Solis 9mm`, `Viper SMG`, `Breacher 12G`, `Apex Carbine`, `Longshot .50`, `RPG-7 Breaker`).
- **Helicopter & Motorcycle** (`SkyHawk`, `Viper R`), **Aircraft prop**, and **Wildlife** (`Seagull`, `Alligator`, `Deer`): multi-part PBR meshes (no free CC0 match in the bundled Kenney Car Kit).
- **Casa Solis (Safehouse villa), Airport, Bridges, Art Deco Strip & PBR Textures**: high-resolution canvas PBR textures (asphalt albedo/roughness/bump, skyscraper glass/emissive night windows, marble travertine deck, turquoise pool tile, water normals, fireball, rain, smoke, skid marks).
- **Audio & Radio**: original Web Audio API procedural synthesizers (engine tones, tire screech, 7 weapon gunshots, reload, RPG explosion, sirens, weather, 3 radio stations).
- **App Icon** (`public/app-icon.png`): original 1024×1024 opaque sRGB PNG generated specifically for Solaris Coast v1.0.

## 3. Honest Scope Note

Photogrammetry-grade AAA human facial rigs, licensed real-world supercar brands, and pre-recorded voice acting tracks are **not** bundled because they are either copyrighted or exceed safe memory limits for iPhone XR (3 GB RAM). The included loader (`src/game/gltfLoader.ts`) supports dropping in additional licensed CC0 `.glb` packs from Poly Pizza, Quaternius, or Kenney at any time.
