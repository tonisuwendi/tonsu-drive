# Tonsu Drive

[![CI](https://github.com/tonisuwendi/tonsu-drive/actions/workflows/ci.yml/badge.svg)](https://github.com/tonisuwendi/tonsu-drive/actions/workflows/ci.yml)

**An open-source Android head unit launcher built for a better driving experience.**

Tonsu Drive aims to bring a modern, customizable, and elegant dashboard experience to compatible Android-based car head units.

Inspired by modern automotive interfaces, Tonsu Drive focuses on usability, performance, privacy, and extensibility.

> [!IMPORTANT]
> This branch targets the `1.0.0-beta.8` Android prerelease candidate. Phase 6 implementation is complete. The production-signed update and remaining ORCA G3 checks are listed in the [Beta 8 readiness record](docs/verification/phase-6-release-readiness.md).

## Vision

A beautiful, functional car launcher that puts drivers in control of their infotainment experience.

Our principles:

- **Functional first:** Controls should perform real actions.
- **Performance:** Lightweight interfaces and smooth transitions.
- **Customization:** Vehicle skins, themes, and preferences.
- **Privacy:** Offline-first, no advertising or unnecessary tracking.
- **Open source:** Transparent and community-driven development.
- **Safety:** Important vehicle functions must remain accessible.

## Current Features

- Landscape dashboard with vehicle visualization, speed-responsive driving road animation, speed and trip information, and automatic GPS scene switching.
- Customizable app dock, app drawer, and Android HOME launcher integration.
- Native Android split-screen requests for up to five saved App Pairs, with an optional dashboard dock shortcut and management from All Apps.
- Garage vehicle scene and persistent launcher settings.
- Local audio and video library with shared Media3 playback, queue, media controls, and recovery from unavailable sources.
- Adaptive Tonsu Music layouts that preserve playback and UI state while resizing between fullscreen and split-screen.
- Universal Media Panel for local playback and compatible Android media sessions. External sessions require user-granted Notification Access.
- Lifecycle Diagnostics for ACC sleep and wake, optional dashboard startup on wake, and bounded startup recovery during a witnessed interruption.

See the [settings](docs/settings.md), [media library](docs/media-library.md), [audio playback](docs/audio-playback.md), and [video controls](docs/video-controls.md) guides for details and limits.

## Current Development Status

Beta 8 closes Phase 6 implementation. The ORCA G3 showed seamless dashboard wake in the owner trial and BMW startup recovered in two engine-crank trials. Toyota Rush cranking, external media behavior, and BMW road calibration still have physical checks pending. See the [Beta 8 release notes](docs/releases/v1.0.0-beta.8.md).

App Pairs require Android 12L or newer to launch. Android controls split-screen placement and may open an app fullscreen when reopening a pair with both tasks already running. See the [App Pairs guide](docs/app-pairs.md).

## Install the beta APK

Get the signed APK and matching `.sha256` file from [GitHub Releases](https://github.com/tonisuwendi/tonsu-drive/releases). The published baseline for this candidate is [Beta 7](https://github.com/tonisuwendi/tonsu-drive/releases/tag/v1.0.0-beta.7). On macOS, verify the download with `shasum -a 256 -c <apk-filename>.sha256`. On Linux, use `sha256sum -c <apk-filename>.sha256`. Open the APK on the device while parked, or install it with `adb install -r <apk-filename>`. Use the same production signing key for in-place updates so Android can keep the current app data.

To set Tonsu Drive as the default launcher, open **Settings → Apps → Default apps → Home app** and select **Tonsu Drive**. The exact menu name may vary by head unit. Press Home to open it. You can return to the stock launcher through the same default Home app setting. If Android reports a signing mismatch, keep the existing installation and obtain a matching build. Uninstalling clears its local data.

Release signing and publishing instructions are in [Release guide](docs/release.md).

## Technology Stack

| Technology          | Purpose                    |
| ------------------- | -------------------------- |
| React Native 0.89.1 | Application framework      |
| TypeScript          | Application logic and UI   |
| Kotlin              | Native Android integration |
| Android SDK         | Building and debugging     |
| Jest                | JavaScript testing         |
| ESLint              | Static analysis            |
| Prettier            | Code formatting            |
| Husky               | Git hooks                  |
| Commitlint          | Commit message validation  |

## Getting Started

### Requirements

- Node.js 22 or newer compatible version
- JDK 17
- Android Studio
- Android SDK and Platform Tools
- Android emulator or compatible Android device
- npm

Follow the official [React Native environment setup guide](https://reactnative.dev/docs/set-up-your-environment) to prepare your development machine.

### Installation

Clone the repository:

```bash
git clone https://github.com/tonisuwendi/tonsu-drive.git
cd tonsu-drive
```

Install dependencies:

```bash
npm ci
```

Start Metro:

```bash
npm start
```

In another terminal:

```bash
npm run android
```

### Quality Checks

```bash
npm run lint
npm run typecheck
npm run format:check
npm test -- --watch=false
```

## Hardware Compatibility

Our initial development target is an ORCA G3 head unit featuring:

- Android 13 (API 33)
- Allwinner T527, ARM64
- 4 GB RAM
- 1280 × 720 landscape display
- 160 dpi logical density

The Android emulator is configured to approximate this environment.

**Emulator success does not guarantee physical head unit compatibility.**

See [Architecture](docs/architecture.md) for technical details.

## Roadmap

See [Development Roadmap](docs/roadmap.md).

## Contributing

Contributions are welcome.

Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting changes.

## Security

Please read [SECURITY.md](SECURITY.md) for responsible vulnerability reporting.

## License

Tonsu Drive is licensed under the MIT License.

See [LICENSE](LICENSE) for details.

Vehicle trademarks, logos, and third-party assets are not covered by this license unless explicitly stated.

## Disclaimer

Tonsu Drive is an independent community project.

It is not affiliated with Tesla, Toyota, ORCA, or other vehicle or head unit manufacturers.

Do not operate distracting infotainment features while driving.

Tonsu Drive does not replace the vehicle's safety systems, firmware, or essential controls.
