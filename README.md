# Tonsu Drive

[![CI](https://github.com/tonisuwendi/tonsu-drive/actions/workflows/ci.yml/badge.svg)](https://github.com/tonisuwendi/tonsu-drive/actions/workflows/ci.yml)

**An open-source Android head unit launcher built for a better driving experience.**

Tonsu Drive aims to bring a modern, customizable, and elegant dashboard experience to compatible Android-based car head units.

Inspired by modern automotive interfaces, Tonsu Drive focuses on usability, performance, privacy, and extensibility.

> [!IMPORTANT]
> This branch targets beta `1.0.0-beta.6`. Physical ORCA G3 verification of these updates is pending. Use the launcher while parked and keep access to the stock launcher.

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
- Android media session and external media controls.

See the [settings](docs/settings.md), [media library](docs/media-library.md), [audio playback](docs/audio-playback.md), and [video controls](docs/video-controls.md) guides for details and limits.

## Current Development Status

Phase 4 Android integration implementation is complete. App Pairs require Android 12L or newer to launch. Android controls split-screen placement and may open an app fullscreen when reopening a pair with both tasks already running. See the [App Pairs guide](docs/app-pairs.md) and [beta.6 release notes](docs/releases/v1.0.0-beta.6.md) for behavior and remaining ORCA G3 checks.

## Install the beta APK

Download `TonsuDrive-v1.0.0-beta.6.apk` and its `.sha256` file from the [GitHub Releases page](https://github.com/tonisuwendi/tonsu-drive/releases) once published. Check the download with `sha256sum -c TonsuDrive-v1.0.0-beta.6.apk.sha256` (on macOS, use `shasum -a 256 -c`). Transfer the APK to the device and open it, allowing installs from that source when prompted. With Android Platform Tools, use `adb install -r TonsuDrive-v1.0.0-beta.6.apk` to update an existing beta.5 installation signed with the same key without clearing its data.

To set Tonsu Drive as the default launcher, open **Settings → Apps → Default apps → Home app** and select **Tonsu Drive**. The exact menu name may vary by head unit. Press Home to open it. You can return to the stock launcher through the same default Home app setting. An existing debug install signed with the development key may need to be uninstalled before installing the beta; uninstalling clears its local data.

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
