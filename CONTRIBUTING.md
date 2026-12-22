# Contributing to Tonsu Drive

Thank you for your interest in contributing to Tonsu Drive!

We welcome bug reports, documentation improvements, performance optimizations, UI enhancements, and new features.

## Before You Start

Please review:

- [README](README.md)
- [Architecture](docs/architecture.md)
- [Roadmap](docs/roadmap.md)

For major architectural changes, please open an issue before starting implementation.

## Development Setup

Fork and clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/tonsu-drive.git
cd tonsu-drive
```

Install dependencies:

```bash
npm ci
```

Start the development server:

```bash
npm start
```

Run the Android application:

```bash
npm run android
```

## Branch Naming

Use descriptive branch names:

- `feat/dashboard-layout`
- `feat/vehicle-garage`
- `fix/android-home-intent`
- `docs/installation-guide`
- `refactor/theme-system`

Avoid implementing unrelated changes in one branch.

## Coding Guidelines

- Use TypeScript for React Native application code.
- Use Kotlin for new native Android functionality.
- Keep components focused and reusable.
- Prefer clear names over unnecessary abstractions.
- Separate UI, business logic, and native integrations.
- Avoid unnecessary dependencies.
- Consider performance on lower-powered head units.
- Keep functionality usable without internet access when possible.
- Never add vehicle-control functionality without proper hardware integration and safety review.

## Formatting and Linting

The project uses ESLint and Prettier.

Run:

```bash
npm run lint
npm run typecheck
npm run format:check
```

To format the codebase:

```bash
npm run format
```

## Testing

Before submitting a pull request, run:

```bash
npm test -- --watch=false
```

Add or update tests when changing behavior.

Native Android changes should also be tested on an Android emulator.

Hardware-specific features require explicit physical-device validation.

## Commit Messages

We follow Conventional Commits.

Format:

```text
type(scope): description
```

Examples:

```text
feat(dashboard): add responsive vehicle panel
fix(launcher): handle home intent correctly
docs: update contribution guide
refactor(theme): extract color tokens
test(settings): add preference tests
chore(tooling): update formatting configuration
```

Common types:

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `refactor`: Code restructuring
- `test`: Tests
- `chore`: Maintenance
- `ci`: CI configuration
- `perf`: Performance improvement

Git hooks automatically check staged files and validate commit messages.

## Pull Request Process

1. Fork the repository.
2. Create a feature branch.
3. Implement a focused change.
4. Add or update tests and documentation.
5. Run the quality checks.
6. Push your branch.
7. Open a pull request against `main`.

A pull request should explain:

- What changed
- Why the change is necessary
- How it was tested
- Any compatibility implications
- Screenshots or recordings for visual changes

Maintainers may request revisions before merging.

## Dependencies

Before adding a new dependency, consider:

- Is it necessary?
- Is it actively maintained?
- Is its license compatible?
- Does it support the target Android version?
- What is its impact on APK size, startup time, and memory?

## Safety

Do not introduce features that disable essential vehicle safety systems or circumvent driving restrictions.

Avoid changes to vehicle firmware, MCU configurations, or safety-related integrations without explicit scope and review.

## Community

Be respectful and constructive when discussing technical decisions.

Focus feedback on code, behavior, accessibility, performance, and maintainability.

## License

By contributing, you agree that your contributions may be distributed under the project's MIT License.

Only submit code and assets that you have the right to contribute.
