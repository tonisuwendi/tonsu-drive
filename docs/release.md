# Android release guide

The Android and npm versions are `1.0.0-beta.6`. Android `versionCode` is `1000006`. Increase `versionCode` for every later APK update. Keep `package.json`, `package-lock.json`, Android `versionName`, release notes filename, and tag aligned. The existing CI workflow remains independent of the tag release workflow.

## One-time owner setup

Generate a dedicated production signing key outside this repository. Back up the keystore, alias, and passwords securely: every future update to this Android package must use the same key. Do not commit or share the keystore or passwords.

```bash
keytool -genkeypair -v -keystore "$HOME/tonsu-drive-release.jks" -alias tonsu-drive -keyalg RSA -keysize 3072 -validity 10000
```

Create these GitHub Actions repository secrets in **Settings → Secrets and variables → Actions**:

| Secret                          | Value                                                   |
| ------------------------------- | ------------------------------------------------------- |
| `TONSU_RELEASE_KEYSTORE_BASE64` | Single-line base64 encoding of the complete `.jks` file |
| `TONSU_RELEASE_STORE_PASSWORD`  | Keystore password                                       |
| `TONSU_RELEASE_KEY_ALIAS`       | Alias used at key creation                              |
| `TONSU_RELEASE_KEY_PASSWORD`    | Key password                                            |

On macOS, create the base64 value with `base64 < "$HOME/tonsu-drive-release.jks" | tr -d '\n'`; paste the output directly into the GitHub secret field. Keep it out of terminal history and repository files. The workflow decodes it into the runner's temporary directory. GitHub's `GITHUB_TOKEN` publishes the release; no personal access token is needed.

For a signed local release build, set `TONSU_RELEASE_STORE_FILE` to the absolute path of that keystore and set the other three `TONSU_RELEASE_*` variables above in your local environment, then run:

```bash
cd android
./gradlew :app:assembleRelease
```

The APK is `android/app/build/outputs/apk/release/app-release.apk` relative to the repository root. With no release signing variables, Gradle can produce an **unsigned** APK for build verification; do not distribute it. A partial set of signing variables fails configuration. Never use the checked-in `debug.keystore` for the public beta.

## Publish beta.6

After reviewing the changes and confirming that the four GitHub Actions secrets are configured, run from the repository root on `main`:

```bash
git add -- README.md android/app/build.gradle docs/app-pairs.md docs/audio-playback.md docs/customizable-dock.md docs/release.md docs/releases/v1.0.0-beta.6.md docs/roadmap.md docs/settings.md package.json package-lock.json &&
git commit -m "chore(release): prepare 1.0.0-beta.6" &&
git push origin main &&
git tag -a v1.0.0-beta.6 -m "Tonsu Drive 1.0.0-beta.6" &&
git push origin v1.0.0-beta.6
```

The tag triggers [Android Release](../.github/workflows/release.yml). It validates the tag against `package.json` and Android `versionName`, builds a signed APK, checks its signature, writes a SHA-256 checksum, and uploads both files to GitHub Releases with [these notes](releases/v1.0.0-beta.6.md). Beta tags are marked as pre-releases. Check the workflow result and download the published APK for installation before sharing the release link.

Keep the earlier beta tags and release notes intact. The [beta.6 notes](releases/v1.0.0-beta.6.md#orca-g3-checklist) list the remaining physical checks.
