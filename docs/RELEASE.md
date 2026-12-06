# Build, verification and release

## Browser and macOS

Use Node 24+ for development. Run the following in the checkout. The HTML build itself uses Node built-ins only.

```sh
npm ci
npm run build
npm run check
npx playwright install chromium firefox webkit
npm run test:browser
node scripts/profile.cjs
```

The browser download is editor.html. The Pages directory is build/pages (index.html and .nojekyll). It can be staged as static files on an approved Pages deployment. Publishing or enabling Pages is a separate owner action.

On a Mac with Xcode Command Line Tools, run `bash scripts/smoke-mac.sh` and `bash build.sh "build/Flowchart Editor Dev.app"`. The smoke build uses a temporary autosave, its own bundle identifier and a synthetic project. build.sh refuses an existing destination. Release packaging uses `bash scripts/package-mac.sh` and writes arm64, x86_64 and Universal DMGs to build/artifacts. The corresponding SDK and Swift compatibility archives must contain the target architecture. On an Apple Silicon toolchain with arm64-only compatibility archives, point FLOWCHART_INTEL_SDK at a compatible Apple SDK and FLOWCHART_INTEL_SWIFT_LIB at the macosx library directory from an Apple-notarized Swift.org toolchain containing x86_64. The official Swift 6.1.2 archives worked with the 26.5 SDK for this release candidate. Verify the package signature with pkgutil before extracting it.

## Tauri

Install Rust, the native platform prerequisites for Tauri 2, then run the common build. Windows needs the MSVC C++ build tools and WebView2. Linux needs GTK3, WebKitGTK 4.1, appindicator development files and packaging tools. The workflow lists Ubuntu package names. [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --manifest-path src-tauri/Cargo.toml --locked
cargo clippy --manifest-path src-tauri/Cargo.toml --locked -- -D warnings
cargo build --manifest-path src-tauri/Cargo.toml --locked --features desktop-smoke
node scripts/desktop-smoke.mjs
```

Use xvfb-run for the X11 smoke on a headless Linux runner. With Weston installed, run `dbus-run-session -- bash scripts/test-wayland.sh` for the Wayland smoke. On Windows run `npx tauri build --bundles nsis,msi -- --locked`. On Linux run `npx tauri build --bundles deb,rpm,appimage -- --locked`. Run `node scripts/collect-bundles.mjs` on the respective platform to collect the outputs. The Windows installer embeds WebView2 for offline setup. Building packages for the first time requires network access for tooling. [Windows bundling](https://v2.tauri.app/distribute/windows-installer/).

## Release

1. Use package.json as the release version. Keep the package lock, Cargo manifest and Cargo lock aligned. The shared check fails on discrepancies. AppKit and Tauri bundle metadata read the package version during build.
2. Push the feature branch with permission. The **Verify and package** workflow runs on push/PR. A manual workflow dispatch checks packages without publishing a release. GitHub normally requires the workflow to exist on the default branch before it can be dispatched from the Actions UI.
3. Inspect the editor, mac, desktop, distro-install and checksums jobs. The workflow exercises MSI and NSIS installation, opens packaged applications on Ubuntu and checks distribution package installation and removal inside disposable Debian and Fedora containers. Download the artifacts and validate their contents against SHA256SUMS. Install and launch the platform packages on representative target systems. Verify a synthetic edit/save/reopen, restart, both languages, print-to-PDF and A4 dimensions. Verify signatures and checksums.
4. Signing is optional. On approved tags the workflow reads MAC_CERT_P12 (base64), MAC_CERT_PASSWORD and MAC_SIGN_IDENTITY, plus APPLE_ID, APPLE_TEAM_ID and APPLE_APP_PASSWORD for notarization. Windows uses WINDOWS_CERT_PFX (base64) and WINDOWS_CERT_PASSWORD. Without those secrets the macOS builds are ad-hoc and Windows builds unsigned. Keep the normal OS security controls enabled.
5. After owner approval and successful verification, merge the reviewed changes and create the exact tag matching package.json. The release job requires every build job, the expected artifact set, a matching version and SHA-256 sums. It uses gh release create with generated notes. Keep the candidate unpublished while platform checks remain outstanding.

A successful build is evidence for its specific runner and architecture. Record manual installer and hardware results separately.
