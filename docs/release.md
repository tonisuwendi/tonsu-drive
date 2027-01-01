# Android release guide

The working-tree candidate is `1.0.0-beta.7` with Android `versionCode`
`1000007`. The latest published prerelease is beta.6. Keep the npm version,
Android version, release notes, and eventual tag aligned. [Published releases](https://github.com/tonisuwendi/tonsu-drive/releases).

## Commit the candidate and trigger CI

From the repository root on `main`, review the exact files before
committing. The branch push triggers CI independently of the release
workflow.

```bash
git status --short --branch
git add -- .github/workflows/ci.yml README.md android/app/build.gradle \
  docs/release.md docs/releases/v1.0.0-beta.7.md \
  docs/verification/phase-5-release-readiness.md package.json package-lock.json
git diff --cached --check
git diff --cached --stat
git commit -m "chore(release): prepare 1.0.0-beta.7"
git push origin main
```

Confirm the push run succeeds in [GitHub Actions](https://github.com/tonisuwendi/tonsu-drive/actions).
The Jest step uses the existing test command with `--runInBand`.

## Build a production-signed owner QA APK

Use the existing production keystore and the same alias that signed
beta.6. The build reads four local environment variables. On macOS,
run the following in Bash from the repository root. Password prompts
suppress input and the subshell keeps signing variables scoped to the build.

```bash
(
  set -e
  read -r -p 'Absolute path to existing production keystore: ' TONSU_RELEASE_STORE_FILE
  read -r -p 'Production key alias: ' TONSU_RELEASE_KEY_ALIAS
  read -r -s -p 'Keystore password: ' TONSU_RELEASE_STORE_PASSWORD
  printf '\n'
  read -r -s -p 'Key password: ' TONSU_RELEASE_KEY_PASSWORD
  printf '\n'
  export TONSU_RELEASE_STORE_FILE TONSU_RELEASE_KEY_ALIAS
  export TONSU_RELEASE_STORE_PASSWORD TONSU_RELEASE_KEY_PASSWORD
  cd android
  ./gradlew :app:assembleRelease --no-daemon
)
```

Use `app-release.apk` for the signed candidate. Gradle produces
`app-release-unsigned.apk` for unsigned verification. Keep credentials
and keystores outside the repository and out of logs.

## Verify the signature and test the update

Keep the downloaded beta.6 APK and its checksum in the repository root
for this check, or adjust the two paths. Run in Bash with
`ANDROID_HOME` set and Android Build Tools 37.0.0 available.

```bash
(
  set -euo pipefail
  apk=android/app/build/outputs/apk/release/app-release.apk
  previous=TonsuDrive-v1.0.0-beta.6.apk
  signer="$ANDROID_HOME/build-tools/37.0.0/apksigner"
  aapt2="$ANDROID_HOME/build-tools/37.0.0/aapt2"

  shasum -a 256 -c "$previous.sha256"
  "$signer" verify --verbose "$apk"
  cert_sha() {
    "$signer" verify --print-certs "$1" |
      awk -F ': ' '/^Signer #[0-9]+ certificate SHA-256 digest:/ {print $2}' |
      LC_ALL=C sort
  }
  published_cert=$(cert_sha "$previous")
  candidate_cert=$(cert_sha "$apk")
  test -n "$published_cert"
  test "$candidate_cert" = "$published_cert"
  "$aapt2" dump badging "$apk" |
    grep -F "package: name='com.tonsudrive' versionCode='1000007' versionName='1.0.0-beta.7'"
  shasum -a 256 "$apk" > "$apk.sha256"
  shasum -a 256 -c "$apk.sha256"
)
```

On the parked ORCA G3, identify the device with `adb devices -l`, set
`ORCA_SERIAL` to its serial, and test the in-place update over the
published beta.6 installation.

```bash
adb -s "$ORCA_SERIAL" install -r android/app/build/outputs/apk/release/app-release.apk
```

If installation reports a signature mismatch, keep the existing install
and compare the certificates again. Follow the
[parked owner test checklist](verification/phase-5-release-readiness.md#owner-orca-g3-checkpoint).

## Public release gates

A future approved tag push invokes the
[Android Release workflow](../.github/workflows/release.yml). It checks
version alignment and release notes, decodes the existing production
keystore on the runner, builds the signed APK, verifies its signature,
and publishes the APK and checksum as a prerelease. The repository
secrets it uses are `TONSU_RELEASE_KEYSTORE_BASE64`,
`TONSU_RELEASE_STORE_PASSWORD`, `TONSU_RELEASE_KEY_ALIAS`, and
`TONSU_RELEASE_KEY_PASSWORD`.

Confirm passing main-branch CI, signed upgrade and physical ORCA G3
acceptance, and asset distribution provenance before requesting
publication approval.
