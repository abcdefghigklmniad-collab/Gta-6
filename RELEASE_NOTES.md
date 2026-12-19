# Solaris Coast — Version 1.1 Release Notes

**Version:** `1.1.0` (Build `2`)  
**Bundle ID:** `com.solariscoast.game`  
**Artifact Name:** `SOLARISCOAST-iOS-IPA-v1.1`  
**IPA File:** `SOLARISCOAST-iOS-IPA-v1.1.ipa`  
**Minimum iOS:** iOS 15.0+ (`arm64`) — tuned for **iPhone XR (A12 Bionic / 3 GB RAM)**  
**Signing Status:** **Unsigned** — must be signed with **KSign** using your `.p12` certificate and `.mobileprovision` profile before installing.

## Major Realism & iPhone XR Performance Overhaul (v1.1)

1. **Eliminated ~48 Per-Car Dynamic Lights**: Replaced every vehicle's `SpotLight` and every police car's twin `PointLight`s with **1 shared active-vehicle headlight `SpotLight`** and **1 shared closest-cruiser red/blue strobe `PointLight` pair**, dramatically reducing PBR fragment shader cost on Metal WebGL.
2. **Sector Streaming, Frustum Culling, Occlusion & 4-Tier LOD (`worldStreaming.ts`)**: 180 m sector streaming, camera frustum culling, 2D skyscraper occlusion culling, 4-tier distance LOD (`0/1/2/culled`), and distance throttling for traffic AI (`> 115 m`) and pedestrian animations (`> 95 m`).
3. **High-Only Bloom & Adaptive Auto-Quality Governor**: Multi-pass `EffectComposer` + `UnrealBloomPass` now runs on **High** only (off on **Low** and **Medium** — the iPhone XR default). An adaptive governor scales resolution (`0.55×` floor), tightens LOD distance, and disables bloom automatically if rolling FPS drops below `23`.
4. **Synchronized Wave Water Physics**: GPU animated vertex waves on the ocean surface (`onBeforeCompile`) share the exact `waveHeightAt(x, z, time, storm)` math used by boat buoyancy/pitch/roll, moored harbor sailboats, swimming characters, and expanding water ripple rings.
5. **Sand, Mud & Surface Physics + Footprints**: Real surface detection (`asphalt`, `sand`, `mud`, `grass`, `water`, `interior`) drives vehicle grip/drag/off-road suspension bounce, sand/mud tire tracks, dust puffs, alternating beach footprints, and surface-specific footsteps + interior acoustic muffling.
6. **Full Walk-In Interiors & Upgraded Casa Solis**:
   - **Casa Solis (Our House)**: Open-plan walk-in interior with hardwood flooring, woven rug, glowing TV wall, sofa, kitchen island & stools, bedroom suite, tactical weapon locker, infinity pool, poolside loungers, and driveway fleet.
   - **Club Mirage** (Sunset Deco Strip): Open east entrance, neon dancefloor, DJ booth, and bar counter.
   - **Palms Diner** (Palm Suburbs): Checkered tile floor, red vinyl booths, and marble counter.
7. **Camera Collision Pushback**: Third-person chase camera samples against `STATIC_COLLIDERS` and terrain height so it avoids clipping through walls or hills.
8. **One-Tap Fast Teleport (`T` key or Pin Icon)**: Jump directly between Our House, Club Mirage, Palms Diner, Downtown, Beach, Airport, Port, Marina Island, Palm Key South, Cypress Bayou, and Pine Ridge.

## Known Limitations & Honest Notes

- Built inside a Linux container without macOS/Xcode, so `.ipa` compilation runs on GitHub Actions' `macos-latest` runner. Check the **Actions** tab and **Releases → v1.1** after pushing to verify the live run and exact SHA-256 checksum.
- **Unsigned build**: Sign and install with **KSign** (`.p12` + `.mobileprovision`).
- **Recommended iPhone XR settings**: **Medium** graphics preset, **30 FPS (Thermal)** target, **Dynamic Resolution ON**.
- Physical iPhone XR runtime FPS should be verified on device after installing the signed `.ipa`.
