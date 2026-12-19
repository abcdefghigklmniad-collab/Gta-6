# Solaris Coast v1.2 — iOS (.ipa) Build & KSign Guide

> **Honest Build Note:** This development container runs Linux without macOS, Xcode, the iOS SDK, an iPhone XR, or a physical DualShock 4 controller, so it **cannot compile/sign an `.ipa` locally** or verify hardware Bluetooth pairing/FPS. The included GitHub Actions macOS workflow (**`.github/workflows/build-ios-ipa.yml`**) builds the real `arm64` iOS app on `macos-latest`, verifies all **51 bundled `.glb` models**, checks Mach-O `arm64`, computes its SHA-256 digest, and publishes the **unsigned `.ipa`** both as a workflow artifact and as a direct-download **GitHub Release (`v1.2`)**.

## Option 1 — Download & Install Unsigned `.ipa` via KSign (Recommended)

1. Sync/push this project to your GitHub repository (ensure **Settings → Actions → General → Workflow permissions** allows **Read and write permissions** so the Release uploads automatically).
2. Open the **Actions** tab and run **Build iOS IPA v1.2 (Unsigned for KSign)** (or push to `main`).
3. When the job turns green, inspect the run summary for the verified file size, `arm64` Mach-O check, bundled GLB count (`>= 50`), and SHA-256 checksum.
4. **On your iPhone XR**, open **Releases → v1.2** (NOT the Actions Artifacts zip!) and tap **`SolarisCoast-iOS-IPA-v1.2.ipa`** to download directly.
   - *(Desktop alternative)*: Download the **`SolarisCoast-iOS-IPA-v1.2`** artifact from the Actions tab and unzip it to get `SolarisCoast-iOS-IPA-v1.2.ipa`, `SolarisCoast-iOS-IPA-v1.2.ipa.sha256`, and `BUILD_INFO.txt`.
5. *(Optional checksum check)* On Mac/Linux: `shasum -a 256 -c SolarisCoast-iOS-IPA-v1.2.ipa.sha256`
6. Open **KSign** on your iPhone XR → import `SolarisCoast-iOS-IPA-v1.2.ipa` → sign using your `.p12` certificate + `.mobileprovision` profile → tap **Install**.
7. Recommended iPhone XR settings (A12 Bionic / 3 GB RAM): **Medium** graphics preset (bloom disabled, 1024 shadows), **30 FPS (Thermal)** target, **Dynamic Resolution ON**.

## DualShock 4 Controller Notes (iOS)

- Pair your DualShock 4 via **iPhone Settings → Bluetooth**, launch Solaris Coast, and open **Pause → Settings → DualShock 4 / Gamepad Controller** to verify detection, adjust **Aim Sensitivity** / **Deadzone** / **Invert Y**, or remap buttons.
- With **Touch Controls: Auto**, on-screen touch buttons hide automatically once a controller is detected.
- Standard Web Gamepad API mapping is implemented, though physical DualShock 4 pairing/mapping inside WKWebView must be confirmed directly on an iPhone XR.

## Option 2 — Build Locally on a Mac (Xcode 15+)

```bash
npm install --legacy-peer-deps
npx vite build

npm install --legacy-peer-deps @capacitor/core@6 @capacitor/cli@6 @capacitor/ios@6
npx cap add ios
npx cap sync ios
# Copy public/app-icon.png into ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png
cd ios/App
xcodebuild -workspace App.xcworkspace -scheme App -configuration Release \
  -sdk iphoneos -destination "generic/platform=iOS" -derivedDataPath "$PWD/DerivedData" \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=NO CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" IPHONEOS_DEPLOYMENT_TARGET=15.0 clean build
cd ../..
mkdir -p Payload
cp -R ios/App/DerivedData/Build/Products/Release-iphoneos/App.app Payload/
zip -qry SolarisCoast-iOS-IPA-v1.2.ipa Payload
shasum -a 256 SolarisCoast-iOS-IPA-v1.2.ipa > SolarisCoast-iOS-IPA-v1.2.ipa.sha256
```

## Assets & Attribution

All **51 bundled `.glb` models**, **6 colormaps**, source URLs, and licenses (`CC0-1.0` / `CC-BY-4.0`) are documented in **`ASSET_MANIFEST.md`**.
