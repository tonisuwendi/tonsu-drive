# Security Policy

Security and user safety are important to Tonsu Drive.

Tonsu Drive is an experimental open-source Android head unit launcher.

It does not replace vehicle firmware, safety systems, or manufacturer-provided controls.

## Supported Versions

Tonsu Drive is currently in early development.

No stable production releases are available yet.

Security fixes will be prioritized for the active development branch.

## Reporting a Vulnerability

Please do not publicly disclose security vulnerabilities before they can be investigated.

If private vulnerability reporting is enabled, use:

[GitHub Security Advisories](https://github.com/tonisuwendi/tonsu-drive/security/advisories/new)

Otherwise, open a GitHub issue requesting a private reporting channel without including exploit details.

Do not publish secrets, credentials, personal information, or sensitive exploit instructions in public issues.

## Security Guidelines

- Do not hardcode secrets or credentials.
- Request only necessary Android permissions.
- Avoid unnecessary background services.
- Validate data received from external Android intents.
- Treat external application data as untrusted.
- Avoid privileged operations without a clear need.
- Keep third-party dependencies updated.
- Do not bypass manufacturer safety restrictions.
- Do not modify vehicle firmware or MCU behavior as part of normal launcher functionality.

## Physical Device Safety

When testing on a real head unit:

- Keep the vehicle parked.
- Preserve access to the original launcher.
- Maintain a documented rollback procedure.
- Verify that reverse camera and essential controls remain functional.
- Do not use distracting features while driving.

## Disclaimer

This software is provided without warranty.

Users are responsible for verifying compatibility with their devices and applicable laws.
