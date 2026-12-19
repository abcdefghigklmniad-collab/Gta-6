# Solaris Coast v1.0 — iOS (.ipa) Build & KSign Guide

> **Honest Build Note:** This development container runs Linux without macOS, Xcode, the iOS SDK, or Apple signing certificates, so it **cannot compile or sign an `.ipa` locally**. Instead, the included GitHub Actions macOS workflow (**`.github/workflows/build-ios-ipa.yml`**) compiles the real `arm64` iOS app on `macos-latest`, runs strict packaging/integrity checks, computes its SHA-256 digest, and publishes the **unsigned `.ipa`** both as a workflow artifact and as a direct-download **GitHub Release**.

## Why the Previous `957 KB` Artifact Failed on iPhone

1. **GitHub Actions Artifacts vs. iPhone Safari**: Workflow artifacts are auth-gated double-ZIP streams that iOS Safari often fails to download. Version 1.0 publishes the **raw unwrapped `SolarisCoast-iOS-IPA-v1.0.ipa`** directly under **Releases → `v1.0`** so iPhone Safari downloads it cleanly with one tap.
2. **Bundled Assets Now Included**: The prior build contained only procedural TypeScript code (~1 MB zipped). Version 1.0 bundles **19 real CC0-1.0 / CC-BY-4.0 `.glb` 3D models**, **4 texture colormaps**, and a **1024×1024 opaque iOS AppIcon** inside `Payload/App.app/public/`.

## Option 1 — Download & Install Unsigned `.ipa` via KSign (Recommended)

1. Sync/push this project to your GitHub repository (make sure Actions is enabled and **Settings → Actions → General → Workflow permissions** allows **Read and write permissions** so the Release uploads automatically).
2. Open the **Actions** tab and run **Build iOS IPA v1.0 (Unsigned for KSign)** (or push to `main`).
3. When it turns green, open the run summary to inspect the verified file size, `arm64` Mach-O check, bundled GLB count, and SHA-256 checksum.
4. **On your iPhone XR**, open your repository's **Releases → v1.0** page (NOT the Actions Artifacts zip!) and tap **`SolarisCoast-iOS-IPA-v1.0.ipa`** to download directly.
   - *(Desktop alternative)*: Download the **`SolarisCoast-iOS-IPA-v1.0`** artifact from the Actions tab and unzip it to get `SolarisCoast-iOS-IPA-v1.0.ipa`, `SolarisCoast-iOS-IPA-v1.0.ipa.sha256`, and `BUILD_INFO.txt`.
5. *(Optional checksum check)* On Mac/Linux: `shasum -a 256 -c SolarisCoast-iOS-IPA-v1.0.ipa.sha256`
6. Open **KSign** on your iPhone XR → import `SolarisCoast-iOS-IPA-v1.0.ipa` → sign using your `.p12` certificate + `.mobileprovision` profile → tap **Install**.
7. Recommended iPhone XR settings (A12 Bionic / 3 GB RAM): **Medium** graphics preset, **30 FPS (Thermal)** target, **Dynamic Resolution ON**.

## Option 2 — Build Locally on a Mac (Xcode 15+)

```bash
npm install --legacy-peer-deps
npx vite build

npm install --legacy-peer-deps @capacitor/core@6 @capacitor/cli@6 @capacitor/ios@6
npx cap add ios
npx cap sync ios
# Optional: copy public/app-icon.png into AppIcon.appiconset before archiving
cd ios/App
xcodebuild -workspace App.xcworkspace -scheme App -configuration Release \
  -sdk iphoneos -destination "generic/platform=iOS" -derivedDataPath "$PWD/DerivedData" \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=NO CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" IPHONEOS_DEPLOYMENT_TARGET=15.0 clean build
cd ../..
mkdir -p Payload
cp -R ios/App/DerivedData/Build/Products/Release-iphoneos/App.app Payload/
zip -qry SolarisCoast-iOS-IPA-v1.0.ipa Payload
shasum -a 256 SolarisCoast-iOS-IPA-v1.0.ipa > SolarisCoast-iOS-IPA-v1.0.ipa.sha256
```

## Option 3 — Instant Play in iPhone Safari (PWA)

1. Open the deployed Solaris Coast URL in Safari on your iPhone XR.
2. Tap **Share → Add to Home Screen** (uses `public/manifest.json` and `public/app-icon.png`).

## Assets & Attribution

All 19 bundled `.glb` models, 4 colormaps, source URLs, and licenses (`CC0-1.0` / `CC-BY-4.0`) are documented in **`ASSET_MANIFEST.md`**.
