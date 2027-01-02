# Changelog

## Unreleased

- Added production Lifecycle Diagnostics under **Settings > System** with a bounded history of Android lifecycle, power, and startup events, plus local copy and clear actions.
- Added **Startup Animation on Wake**, off by default. Eligible dashboard wakes reuse the selected vehicle's existing startup, with staged Showroom artwork while the display returns.
- Added one bounded continuation when an active startup is interrupted by a witnessed power transition and the same dashboard returns to foreground. BMW recovery passed two ORCA G3 cranking trials. Toyota Rush recovery passed on emulator, with a physical trial pending.

See the [Phase 6 physical verification record](docs/verification/phase-6-acc-lifecycle.md).
