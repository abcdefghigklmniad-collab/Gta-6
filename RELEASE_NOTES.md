# Solaris Coast — Version 1.0 Release Notes

**Bundle ID:** `com.solariscoast.game`  
**Artifact Name:** `SolarisCoast-iOS-IPA-v1.0`  
**IPA File:** `SolarisCoast-iOS-IPA-v1.0.ipa`  
**Minimum iOS:** iOS 15.0+ (`arm64`) — tuned for **iPhone XR (A12 Bionic / 3 GB RAM)**  
**Signing Status:** **Unsigned** — must be signed with **KSign** using your `.p12` certificate and `.mobileprovision` profile before installing.

## Why the Previous 957 KB Artifact Failed on iPhone

1. **GitHub Actions Artifacts vs. iPhone Safari**: Workflow artifacts are auth-gated double-ZIP streams that iOS Safari routinely fails to download directly. Version 1.0 now publishes the **raw unwrapped `SolarisCoast-iOS-IPA-v1.0.ipa`** directly to this **GitHub Release (`v1.0`)**, which downloads cleanly on iPhone Safari and imports straight into KSign.
2. **Real 3D Assets Now Bundled Offline**: The previous build contained only procedural TypeScript code (~1 MB zipped). Version 1.0 bundles **19 verified CC0-1.0 / CC-BY-4.0 `.glb` 3D models**, **4 texture colormaps**, and a **1024×1024 opaque iOS AppIcon** directly inside `Payload/App.app/public/`.

## What's New in Version 1.0

- **19 Bundled Real `.glb` 3D Models**: Sports cars, luxury SUVs, pickup trucks, police cruisers, speedboats, moored bobbing harbor sailboats, downtown skyscrapers, suburban villas, palm & pine trees, boulders, Casa Solis sofa & pool loungers, and rigged skeletal walking pedestrians (`CesiumMan`, `AnimationMixer`).
- **Glossy PBR & Reflections**: Custom coastal sunset `PMREM` environment reflections, `MeshPhysicalMaterial` automotive clearcoat on loaded `.glb` vehicles, wet-road speculars, dynamic headlight `SpotLight` beams, and GPU bloom (auto-skipped on software WebGL).
- **Interior / Cockpit & First-Person Camera (`V` key or Eye HUD button)**: Switch smoothly between third-person chase and cockpit/first-person views while driving, boating, flying, or walking.
- **Expanded 1.5 km Coastal Map & Casa Solis**: Downtown Skyline, Sunset Deco Strip, Bayfront Beach, Palm Suburbs, **Casa Solis** (walk-in oceanfront house with infinity pool, real GLB patio furniture, weapon locker, and driveway fleet), Canyon Bluffs, Pine Ridge Forest, Cypress Bayou, Solaris Airport, Harbor Port, South Industrial Docks, Marina Island, and Palm Key South.
- **Full 7-Weapon Arsenal & Ragdoll Physics**: Hands, 9mm, SMG, Shotgun, Carbine, Sniper Rifle, and RPG-7 Launcher with rockets, fireballs, tracers, hitmarkers, aiming zoom, and ragdoll physics on pedestrians and close-range player blasts.
- **Fixed Pause Menu Map**: Corrected airport runway coordinate scaling on the full-state map.
- **Strict CI Verification**: Workflow verifies `arm64` Mach-O executable, `plutil -lint Info.plist`, `unzip -t`, `> 1.5 MB` size check, embedded `.glb` count, and publishes a SHA-256 checksum (`SolarisCoast-iOS-IPA-v1.0.ipa.sha256`).

## Known Limitations & Honest Notes

- This project is built inside a Linux web container without macOS/Xcode, so `.ipa` compilation runs on GitHub Actions' `macos-latest` runner. Check the **Actions** tab and **Releases → v1.0** after pushing to verify the live run and exact SHA-256 checksum.
- **Unsigned build**: Requires KSign (or AltStore / Sideloadly) signing on device.
- **Recommended iPhone XR settings**: **Medium** graphics preset, **30 FPS (Thermal)** target, **Dynamic Resolution ON**.
- Physical iPhone XR runtime FPS testing must be performed after installing the signed `.ipa`.
