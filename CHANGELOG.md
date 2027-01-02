# Changelog

## 1.0.0-beta.8

- Added **Settings → System → Lifecycle Diagnostics** with a local history of power, window and startup events.
- Added opt-in **Startup Animation on Wake** for eligible Showroom dashboard wakes. Staged Showroom presentation covers startup preparation while the display returns.
- Added one bounded recovery for a startup interrupted by a witnessed power transition. BMW recovered twice during physical ORCA G3 cranking. Toyota Rush screen-cycle recovery passed on the emulator.
- Updated the dashboard media panel to prioritize playing sessions, retain paused sources, and route commands to the displayed internal or external session. External discovery uses user-granted Notification Access.
- Applied the approved BMW road motion multiplier of 1.75× and cap of 3.5× at 80 km/h. Toyota Rush retains its original calibration.

See the [Beta 8 release notes](docs/releases/v1.0.0-beta.8.md) and [release verification record](docs/verification/phase-6-release-readiness.md).
