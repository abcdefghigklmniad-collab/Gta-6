# Solaris Coast — Version 1.2 Release Notes

**Version:** `1.2.0` (Build `3`)  
**Bundle ID:** `com.solariscoast.game`  
**Artifact Name:** `SolarisCoast-iOS-IPA-v1.2`  
**IPA File:** `SolarisCoast-iOS-IPA-v1.2.ipa`  
**Minimum iOS:** iOS 15.0+ (`arm64`) — tuned for **iPhone XR (A12 Bionic / 3 GB RAM)**  
**Signing Status:** **Unsigned** — must be signed with **KSign** using your `.p12` certificate and `.mobileprovision` profile before installing.

## AAA Realism Overhaul (v1.2)

1. **51 Real Bundled 3D GLB Models (+34 New CC0-1.0 Files)**: Expanded `/public/models/` with commercial skyscrapers (`skyscraper-b/d/e`), strip shops & awnings (`shop-a/b`, `awning`), suburban villas & planters (`house-b/d/k`, `planter`), industrial warehouses, tanks & chimneys (`warehouse-a/b`, `tank`, `chimney`), road lamps, barriers & highway signs (`lamp-curved/double`, `barrier`, `sign-highway`), oak trees & bushes (`tree-oak`, `bush-large`), and a full 12-piece interior furniture suite (`bed-double`, `kitchen-fridge`, `kitchen-stove`, `kitchen-cabinet`, `table-coffee`, `table-dining`, `chair-modern`, `tv-modern`, `toilet`, `bathtub`, `potted-plant`, `lamp-floor`).
2. **Single-Source-of-Truth Collision Audit**: Rebuilt `STATIC_COLLIDERS` directly from the same placement tables driving the rendered GLB buildings, shipping containers, Club Mirage, Palms Diner, Lucas's Home, Maya's Home, airport structures, and bridge guardrails. Added height-aware box collision resolution with nearest-face push-out and sub-stepped land vehicle collision detection.
3. **Overhauled Character Animation**: Displacement-synced walking cadence to eliminate foot sliding, turn banking lean, landing squash compression, slope pitch alignment, resting pose at home, and ADS arm positioning.
4. **Reworked Police AI & Escalating Arrest System**: Contact alone never triggers an instant arrest. Police now use flanking/intercept steering, last-known-position search mode, radio warning banners, an escalating **Detainment Meter (`0–100%`)**, and a short arrest cutscene before transitioning to `BUSTED`.
5. **Two Full Character Homes + Map Fast Travel**:
   - **Lucas's Home · Casa Solis** — Oceanfront villa with living room, kitchen, bedroom, bathroom partition, armory, infinity pool, and driveway fleet.
   - **Maya's Home · Marina Villa** — Mediterranean/Art-Deco terrace villa with living room, kitchen bar, suite partition, bathroom, plunge pool, and parked vehicles.
   - Both homes appear prominently on the Pause Map with dedicated house markers and top-of-list Fast Travel entries (plus a smooth opaque fast-travel transition overlay).
6. **Localized Vehicle Crash Deformation**: Tracks per-zone damage (`front`, `rear`, `left`, `right`, `windows`) with suspension sag, body compression, wheel camber tilt, a compact HUD damage silhouette, and full repair reset at Coastline Customs.
7. **Original Radial Weapon Wheel UI**: Replaced the permanent desktop weapon slot bar with an on-demand 7-slice radial wheel (`Tab` / `Q` / HUD button / mobile `WPN` / DualShock 4 `L1`) supporting mouse hover/click, touch drag/release, and right-stick selection with zero `backdrop-blur` over WebGL.
8. **First-Person ADS & DualShock 4 Controller Support**: Weapon-specific zoom FOV in first-person aiming (`cockpit` mode), adjustable `aimSensitivity` & `invertY`, full standard Gamepad API mapping, Settings → Controller remapping/deadzone UI, and automatic hiding of touch controls when a controller is detected.
9. **Environment Polish**: Coastal wind sway on trees/foliage and pedestrian vehicle-avoidance sidestepping.

## Known Limitations & Honest Notes

- Built inside a Linux container without macOS/Xcode, so `.ipa` compilation runs on GitHub Actions' `macos-latest` runner. After pushing to GitHub, inspect the **Actions** tab and **Releases → v1.2** for the live build status, file size, and verified SHA-256 checksum.
- **Unsigned build**: Must be signed and installed via **KSign** (`.p12` + `.mobileprovision`).
- **Physical device testing required**: Physical iPhone XR frame rates, thermal behavior, and Bluetooth DualShock 4 pairing/mapping inside iOS WebView could not be tested inside the Linux container and should be verified directly on device.
- **Recommended iPhone XR settings**: **Medium** graphics preset (bloom disabled), **30 FPS (Thermal)** target, **Dynamic Resolution ON**.
