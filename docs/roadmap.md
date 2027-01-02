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

- [x] Discover installed applications
- [x] Launch external applications
- [x] Implement native Android bridge for application discovery and launch
- [x] Handle app lifecycle and resume
- [x] Implement native Android split-screen launch requests for App Pairs
- [x] Manage up to five saved App Pairs from the dashboard dock or All Apps
- [x] Add a configurable App Pairs dock shortcut
- [x] Adapt Tonsu Music layouts to fullscreen and split-screen while retaining playback and UI state during resizing

Phase 4 implementation is complete in beta.6. Physical validation continues in Phase 7. See the [App Pairs guide](app-pairs.md) and [Android 13 warm relaunch results](verification/app-pair-warm-relaunch.md).

## Phase 5 — Customization

- [ ] Garage screen
- [ ] Vehicle skin metadata
- [ ] Toyota Rush initial visual pack
- [ ] Persistent local settings
- [ ] Theme switching
- [x] BMW M4 advanced Showroom lighting visual approval
- [ ] BMW M4 cinematic startup
- [ ] Continuous BMW M4 Showroom rotation

Phase 5 is ongoing. The BMW profile and approved Day/Night scenes are the
foundation for the idle lighting, cinematic startup, and rotation milestones.

## Phase 6 — Experience and Performance

### Milestone 1 — ACC lifecycle and startup

- [x] M1.1 Add on-device lifecycle diagnostics.
- [x] M1.2 Assess wake evidence and dashboard presentation feasibility using ORCA traces.
- [x] M1.3 Add opt-in dashboard wake startup.
- [x] M1.3.2 Reuse accumulated foreground focus and shorten BMW wake preparation.
- [x] M1.3.3 Verify seamless dashboard wake on ORCA G3.
- [x] M1.3.4 Add bounded startup recovery. BMW passed two physical cranking trials. Toyota Rush passed on emulator and is pending physical verification.

The five-second estimated suspend threshold remains in place for new wake startups. See the [verification record](verification/phase-6-acc-lifecycle.md).

### Milestone 2 — Media and driving

- [x] M2.1 Integrate the Universal Media Panel with internal playback and compatible Android media sessions.
- [x] M2.2 Apply the approved vehicle-specific road motion calibration.

Phase 6 implementation closes with the Beta 8 candidate. Physical validation and signed upgrade acceptance continue in Phase 7. See the [Beta 8 readiness record](verification/phase-6-release-readiness.md).

## Phase 7 — Physical Device Validation

- [ ] Install Tonsu Drive on ORCA G3
- [ ] Check vendor Default Theme selection
- [ ] Validate hardware Home button
- [ ] Test ACC OFF/ON behavior
- [ ] Test cold boot
- [ ] Verify reverse camera compatibility
- [ ] Test rollback to stock launcher
- [ ] Install the same-key signed Beta 8 update over Beta 7 and verify data retention
- [ ] Verify Toyota Rush startup recovery, external media handoff and BMW road motion on ORCA G3
- [ ] Measure startup timing, memory use, animation performance and task transitions on hardware
- [ ] Verify cold and warm App Pair launches and Tonsu Music resizing and playback on the ORCA G3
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

Remaining physical ORCA G3 checks are tracked in the [Beta 8 readiness record](verification/phase-6-release-readiness.md).

The initial physical device is an ORCA G3 based on the Allwinner T527 platform.

Tonsu Drive is not yet intended for production use.

### M6.4.1 video background playback

Tonsu Video can continue its audio in the background on the shared player. See [video controls and verification](video-controls.md#m641-background-playback).

### M7.1 performance and diagnostics

- [x] Implement targeted dashboard, playback bridge, catalog and artwork changes.
- [x] Add Android debug Performance Diagnostics.
- [ ] Complete the 60-minute emulator and physical ORCA G3 validation matrix.

See the [performance and diagnostics guide](performance.md) for measurements and reproduction steps.
