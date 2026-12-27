# Tonsu Drive Roadmap

This roadmap describes the planned development direction.

Features and milestones may change based on hardware testing, feedback, and technical findings.

## Phase 1 — Foundation

- [x] Initialize React Native with TypeScript
- [x] Configure Android emulator
- [x] Complete first Android build
- [x] Register Android HOME intent
- [x] Validate HOME behavior on emulator
- [x] Create public GitHub repository
- [x] Configure ESLint and Prettier
- [x] Configure Git hooks and Conventional Commits
- [x] Configure VS Code formatting
- [x] Publish project documentation
- [x] Configure continuous integration

## Phase 2 — Design Foundation

- [ ] Establish design tokens
- [ ] Build reusable UI primitives
- [ ] Implement responsive landscape layout
- [ ] Create application shell
- [ ] Establish theme architecture

## Phase 3 — Dashboard

- [ ] Vehicle visualization panel
- [ ] Clock and system information
- [ ] Application dock
- [ ] Application shortcuts
- [ ] Media interface
- [ ] Dashboard interaction states

## Phase 4 — Android Integration

- [ ] Discover installed applications
- [ ] Launch external applications
- [ ] Implement native Android bridge where needed
- [ ] Handle app lifecycle and resume
- [ ] Validate launcher behavior on physical hardware

## Phase 5 — Customization

- [ ] Garage screen
- [ ] Vehicle skin metadata
- [ ] Toyota Rush initial visual pack
- [ ] Persistent local settings
- [ ] Theme switching

## Phase 6 — Experience and Performance

- [ ] Optional startup animations
- [ ] Optimize startup performance
- [ ] Measure memory usage
- [ ] Profile animation performance
- [ ] Test background and foreground transitions

## Phase 7 — Physical Device Validation

- [ ] Install Tonsu Drive on ORCA G3
- [ ] Check vendor Default Theme selection
- [ ] Validate hardware Home button
- [ ] Test ACC OFF/ON behavior
- [ ] Test cold boot
- [ ] Verify reverse camera compatibility
- [ ] Test rollback to stock launcher
- [ ] Document compatibility results

## Phase 8 — Open-Source Release

- [ ] Prepare screenshots and demo videos
- [ ] Review third-party asset licenses
- [ ] Publish contribution guidelines
- [ ] Publish compatibility documentation
- [ ] Establish release versioning
- [ ] Publish first experimental release

## Status Notes

The Android HOME launcher behavior has been tested successfully on an emulator.

Physical ORCA G3 compatibility has not yet been validated with the Tonsu Drive APK.

The initial physical device is an ORCA G3 based on the Allwinner T527 platform.

Tonsu Drive is not yet intended for production use.

### M6.4.1 video background playback

Tonsu Video can continue its audio in the background on the shared player. See [video controls and verification](video-controls.md#m641-background-playback).

### M7.1 performance and diagnostics

- [x] Implement targeted dashboard, playback bridge, catalog and artwork changes.
- [x] Add Android debug Performance Diagnostics.
- [ ] Complete the 60-minute emulator and physical ORCA G3 validation matrix.

See the [performance and diagnostics guide](performance.md) for measurements and reproduction steps.
