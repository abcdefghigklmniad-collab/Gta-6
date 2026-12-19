# Solaris Coast v1.1 — iOS (.ipa) Build & KSign Guide

> **Honest Build Note:** This development container runs Linux without macOS, Xcode, the iOS SDK, or Apple signing certificates, so it **cannot compile or sign an `.ipa` locally**. Instead, the included GitHub Actions macOS workflow (**`.github/workflows/build-ios-ipa.yml`**) compiles the real `arm64` iOS app on `macos-latest`, runs strict packaging/integrity checks, computes its SHA-256 digest, and publishes the **unsigned `.ipa`** both as a workflow artifact and as a direct-download **GitHub Release (`v1.1`)**.

## Option 1 — Download & Install Unsigned `.ipa` via KSign (Recommended)

1. Sync/push this project to your GitHub repository (ensure **Settings → Actions → General → Workflow permissions** allows **Read and write permissions** so the Release uploads automatically).
2. Open the **Actions** tab and run **Build iOS IPA v1.1 (Unsigned for KSign)** (or push to `main`).
3. When the job turns green, inspect the run summary for the verified file size, `arm64` Mach-O check, bundled GLB count, and SHA-256 checksum.
4. **On your iPhone XR**, open **Releases → v1.1** (NOT the Actions Artifacts zip!) and tap **`SOLARISCOAST-iOS-IPA-v1.1.ipa`** to download directly.
   - *(Desktop alternative)*: Download the **`SOLARISCOAST-iOS-IPA-v1.1`** artifact from the Actions tab and unzip it to get `SOLARISCOAST-iOS-IPA-v1.1.ipa`, `SOLARISCOAST-iOS-IPA-v1.1.ipa.sha256`, and `BUILD_INFO.txt`.
5. *(Optional checksum check)* On Mac/Linux: `shasum -a 256 -c SOLARISCOAST-iOS-IPA-v1.1.ipa.sha256`
6. Open **KSign** on your iPhone XR → import `SOLARISCOAST-iOS-IPA-v1.1.ipa` → sign using your `.p12` certificate + `.mobileprovision` profile → tap **Install**.
7. Recommended iPhone XR settings (A12 Bionic / 3 GB RAM): **Medium** graphics preset (bloom disabled, 1024 shadows), **30 FPS (Thermal)** target, **Dynamic Resolution ON**.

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
zip -qry SOLARISCOAST-iOS-IPA-v1.1.ipa Payload
shasum -a 256 SOLARISCOAST-iOS-IPA-v1.1.ipa > SOLARISCOAST-iOS-IPA-v1.1.ipa.sha256
```

## Assets & Attribution

All 19 bundled `.glb` models, 4 colormaps, source URLs, and licenses (`CC0-1.0` / `CC-BY-4.0`) are documented in **`ASSET_MANIFEST.md`**.
