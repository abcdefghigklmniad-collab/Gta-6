# Solaris Coast — iOS (.ipa) Build & KSign Guide

> **Note:** This web development container runs Linux without macOS, Xcode, the iOS SDK, or Apple code-signing certificates, so it **cannot directly compile or sign a native `.ipa` binary**. The complete, playable web source project (`src/`, `dist/`) is ready to run immediately and can be packaged into a genuine iOS `.ipa` using Capacitor on macOS or a cloud macOS CI runner (such as GitHub Actions `macos-latest`).

## Option 1 — Instant Mobile Play on iPhone XR (Safari PWA)

1. Open the deployed Solaris Coast URL in Safari on your iPhone XR.
2. Tap **Share → Add to Home Screen**.
3. Launch from the Home Screen for a full-screen, notch-safe, touch-controlled experience.
4. Recommended Settings on iPhone XR (A12 Bionic / 3 GB RAM): **Medium** graphics preset, **30 FPS (Thermal)** target, **Dynamic Resolution Scaling ON**.

## Option 2 — Automated Unsigned `.ipa` via GitHub Actions (No Mac Required)

This repository includes a ready-to-run macOS workflow at **`.github/workflows/build-ios-ipa.yml`**.

1. Export/push this project to your own GitHub repository.
2. Open the **Actions** tab on GitHub and select **Build Solaris Coast iOS IPA**.
3. Click **Run workflow** (or push to `main`).
4. On the `macos-latest` runner, GitHub automatically runs `npm install`, `npm run build`, initializes/syncs Capacitor iOS (`com.solariscoast.game`), compiles an unsigned `arm64` `.app`, and packages **`SolarisCoast.ipa`**.
5. Download the **`SolarisCoast-iOS-IPA`** workflow artifact, unzip it to get `SolarisCoast.ipa`, transfer it to your iPhone XR, and sign/install it with **KSign** using your certificate and provisioning profile.

## Option 3 — Build an Actual `.ipa` Locally via Capacitor + Xcode (for KSign)

On a Mac with Xcode 15+ installed:

```bash
npm install
npm run build

npm install @capacitor/core @capacitor/cli @capacitor/ios
npx cap init "Solaris Coast" "com.solariscoast.game" --web-dir dist
npx cap add ios
npx cap sync ios
npx cap open ios
```

In Xcode:
1. Select the **App** target → set Deployment Target to **iOS 15.0+**.
2. Choose **Any iOS Device (arm64)**.
3. **Product → Archive** (or build unsigned `.app` via `xcodebuild -scheme App -configuration Release -sdk iphoneos CODE_SIGNING_ALLOWED=NO`).
4. Package the unsigned `.app` into an `.ipa`:
   ```bash
   mkdir -p Payload
   cp -r build/Release-iphoneos/App.app Payload/
   zip -r SolarisCoast.ipa Payload
   ```
5. Transfer `SolarisCoast.ipa` to your iPhone XR, open **KSign**, import your signing certificate + provisioning profile (`.p12` + `.mobileprovision`), sign `SolarisCoast.ipa`, and install.

## Verified CC0 3D Asset Libraries (Optional GLB Drop-In)

Out of the box, all 3D models, PBR textures, coastal sunset reflections, sky/ocean shaders, vehicles, characters, wildlife, and Web Audio radio/SFX synthesizers are **100% original procedural assets generated in code** (zero broken links or copyrighted assets).

To swap in external CC0 `.glb`/`.gltf` models for cars, buildings, or NPCs, download legally licensed public-domain files into `public/models/` and load them through the included helper **`src/game/gltfLoader.ts`** (`loadOptionalGlb('/models/car.glb', 1.4)`):

- **Poly Pizza** (`https://poly.pizza`) — filter by **CC0 / Public Domain** for lightweight low-poly vehicles, buildings, props, and NPCs.
- **Quaternius** (`https://quaternius.com`) — free CC0 rigged characters, modular city buildings, vehicles, and nature packs in `.glb`/`.gltf`.
- **Kenney** (`https://kenney.nl/assets`) — free CC0 3D City, Car, Character, and Waterfront kits optimized for mobile performance.

