# Tonsu Drive Architecture

## Overview

Tonsu Drive is an Android head unit launcher built with React Native, TypeScript, and Kotlin.

The application aims to provide a modular and customizable infotainment interface for compatible Android head units.

This document describes the intended architecture. Some modules have not yet been implemented.

## Design Principles

1. Functional-first UI
2. Clear separation of responsibilities
3. Minimal unnecessary dependencies
4. Offline-first behavior
5. Hardware-aware performance
6. Graceful degradation
7. Safe and reversible installation

## Technology

### React Native

Responsible for:

- Dashboard rendering
- Application navigation and interaction
- Vehicle visualizations
- Themes and design system
- Settings interfaces
- Application state

### Kotlin / Android

Responsible for:

- Android Activity lifecycle
- HOME intent integration
- Native application discovery
- Launching external applications
- Android-specific permissions
- System integration where supported

Native functionality should be exposed through focused interfaces when JavaScript requires access.

## Planned Architecture

```text
Android OS / Head Unit Firmware
              |
              v
      Android MainActivity
              |
              v
        React Native
              |
              v
        Application Shell
              |
      +-------+-------+
      |       |       |
      v       v       v
 Dashboard  Garage  Settings
      |       |       |
      +-------+-------+
              |
              v
       Shared Services
              |
      +-------+-------+
      |       |       |
      v       v       v
   Themes   Storage  Native APIs
```

The diagram represents planned module boundaries, not completed implementations.

## Module Responsibilities

### Application Shell

After the preferences provider hydrates storage, the application shell opens either [setup](onboarding.md) or the dashboard. Setup owns step navigation and shares the theme, vehicle registry, and Android status controls with the launcher.

It should remain independent of individual vehicle skins.

### Dashboard

Responsible for:

- Vehicle panel
- Application shortcuts
- Clock and relevant status information
- Media interface
- Responsive landscape layout

### Garage

Responsible for vehicle skin selection and future vehicle packs.

Vehicle skins should primarily contain presentation assets and metadata.

They must not imply access to actual vehicle telemetry.

### Design System

Responsible for:

- Color tokens
- Typography
- Spacing
- Layout primitives
- Reusable components
- Theme variants

### Settings

Responsible for local preferences, including:

- Theme selection
- Vehicle skin selection
- Startup animation preferences

A typed preferences provider hydrates a versioned snapshot from Android
SharedPreferences before the theme and dashboard mount. The launcher shares
the snapshot across setup, the dashboard, app drawer, and [Settings](settings.md).
The dashboard continues to own startup and scene lifecycles.

Vehicle profiles declare the startup transition. BMW cinematic playback
uses the resolved dashboard theme and Decorative Vehicle Lighting preference
to select a local Android resource for the run. A dedicated Media3 view
supplies playback timing to the existing dashboard controller and hands its
final frame off to Showroom. Typography and widgets use the dashboard’s
native animation timeline. See the [cinematic startup implementation and
verification](verification/bmw-cinematic-startup.md).

### ACC sleep and startup

`MainApplication` owns Lifecycle Diagnostics and its screen broadcast receiver for the process lifetime. `MainActivity` supplies lifecycle and window focus events. Diagnostics records Android's interactive state, available boot count, elapsed realtime, and uptime. It serializes a bounded history of 120 observations in private app storage. The Settings screen uses the native bridge to read, copy, or clear it.

`WakeDetectionPolicy` correlates at least five seconds of estimated suspend with Android power and display evidence. `DashboardWakePolicy` limits presentation to the same eligible dashboard window. Witnessed non-interactive state before suspend can confirm a wake without waiting for a delayed screen-on broadcast. The existing Showroom artwork can stay visible with controls hidden until the startup view draws or eligibility ends. The dashboard controller owns the run, uses the same vehicle assets, and applies startup preferences, motion checks, and foreground cancellation.

`StartupRecoveryPolicy` separately allows one continuation of an interrupted run within eight seconds of a witnessed non-interactive transition. It keeps the run and position in memory for the same dashboard window. BMW releases its player and reopens the existing Media3 clip at the saved position. Toyota Rush continues its existing artwork timeline. See the physical results and pending checks in the [ACC lifecycle verification guide](verification/phase-6-acc-lifecycle.md).

### Universal Media Panel

The dashboard observes the same native playback bridge as Tonsu Music and Tonsu Video. Android's active-session APIs supply external state and controls through `ActiveMediaModule`. Session tokens stay in the native registry and the dashboard receives an opaque ID, metadata and advertised actions. The unified controller selects a provider using playback state and elapsed-realtime activity. It routes commands to the displayed provider and preserves selection during pause. Artwork processing runs independently of playback selection. See [Android media sessions](android-media-session.md).

The panel subscribes from the existing dashboard visibility and HUD readiness gates. Playback state and media provider changes do not drive the startup controller or wake eligibility.

### Native Integration

Responsible for Android-specific capabilities.

Native APIs must be accessed through explicit interfaces rather than scattered platform calls.

The shared [Media Library](media-library.md) keeps Android storage discovery, catalog persistence, and background indexing behind a native repository. Tonsu Music and Tonsu Video can consume the same catalog through its TypeScript bridge.

## Android Launcher Integration

The Android application declares an Activity with:

- `android.intent.action.MAIN`
- `android.intent.category.HOME`
- `android.intent.category.DEFAULT`

This allows Android to recognize Tonsu Drive as a candidate Home application.

An additional LAUNCHER intent filter permits opening the application from the app drawer.

Some head units also implement vendor-specific launcher or theme selection mechanisms.

Android HOME registration does not guarantee compatibility with those mechanisms.

## Initial Hardware Target

| Property        | Value          |
| --------------- | -------------- |
| Device          | ORCA G3        |
| SoC             | Allwinner T527 |
| Architecture    | ARM64          |
| Android         | 13 / API 33    |
| Memory          | 4 GB           |
| Display         | 1280 × 720     |
| Logical density | 160 dpi        |
| Refresh rate    | 60 Hz          |

An Android emulator is used for initial development.

The emulator does not reproduce the device's firmware, GPU characteristics, MCU, or vehicle-specific behavior.

## Performance Guidelines

- Prefer optimized 2D interfaces for the initial release.
- Avoid unnecessary rendering work.
- Avoid large uncompressed assets.
- Minimize expensive re-renders.
- Avoid heavyweight 3D rendering for basic vehicle visuals.
- Profile startup time and memory usage on real hardware.
- Test interactions while other applications are running.

Performance targets must be validated through measurement.

## Safety Boundaries

Tonsu Drive is a launcher, not a vehicle control system.

Do not assume access to:

- CAN bus
- ECU information
- Vehicle speed
- Door controls
- Climate controls
- Reverse camera internals

Such integrations require separate research, compatibility testing, and safety review.

## Development Strategy

1. Establish a working React Native application.
2. Validate Android HOME integration.
3. Investigate vendor-specific launcher compatibility.
4. Establish the design system.
5. Implement dashboard functionality.
6. Add native integrations incrementally.
7. Add vehicle skins and persistence.
8. Optimize startup and animation behavior.
9. Validate on physical head units.

## Current Implementation

Implemented:

- React Native bootstrap
- Android HOME intent declaration
- Basic emulator validation
- Development tooling

Planned:

- Application shell
- Dashboard components
- Design system
- Garage
- Settings
- Native application launcher bridge
- Persistence
- Startup animations

Architectural decisions should be updated as implementation progresses.
