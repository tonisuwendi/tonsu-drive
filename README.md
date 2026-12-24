# Tonsu Drive

[![CI](https://github.com/tonisuwendi/tonsu-drive/actions/workflows/ci.yml/badge.svg)](https://github.com/tonisuwendi/tonsu-drive/actions/workflows/ci.yml)

**An open-source Android head unit launcher built for a better driving experience.**

Tonsu Drive aims to bring a modern, customizable, and elegant dashboard experience to compatible Android-based car head units.

Inspired by modern automotive interfaces, Tonsu Drive focuses on usability, performance, privacy, and extensibility.

> [!IMPORTANT]
> Tonsu Drive is in early development. It is not production-ready, and compatibility with physical head units is not yet established.

## Vision

A beautiful, functional car launcher that puts drivers in control of their infotainment experience.

Our principles:

- **Functional first:** Controls should perform real actions.
- **Performance:** Lightweight interfaces and smooth transitions.
- **Customization:** Vehicle skins, themes, and preferences.
- **Privacy:** Offline-first, no advertising or unnecessary tracking.
- **Open source:** Transparent and community-driven development.
- **Safety:** Important vehicle functions must remain accessible.

## Planned Features

- [ ] Modern landscape dashboard
- [ ] Customizable vehicle visualization
- [ ] Application dock and shortcuts
- [ ] Music and media controls
- [ ] Garage and vehicle skins
- [x] Local settings and preferences ([Settings guide](docs/settings.md))
- [ ] Lightweight startup animations
- [ ] Support for compatible Android head units

## Current Development Status

The following milestones have been completed:

- React Native project initialized.
- Android emulator configured.
- Initial Android build successful.
- Android HOME intent registered.
- HOME launcher behavior tested successfully on an emulator.
- Development tooling configured.

**Physical device compatibility remains unverified.**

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
