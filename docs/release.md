# Android release guide

The candidate is `1.0.0-beta.8` with Android `versionCode` `1000008`. Use the published Beta 7 APK as the production upgrade baseline. Keep the npm package and lockfile versions, Android metadata, release notes and tag aligned. [Published Beta 7](https://github.com/tonisuwendi/tonsu-drive/releases/tag/v1.0.0-beta.7) · [Beta 8 readiness record](verification/phase-6-release-readiness.md)

## Commit the candidate and trigger CI

From the repository root on `main`, review the exact files before
committing. The branch push triggers CI independently of the release
workflow.

```bash
git status --short --branch
git add -- README.md CHANGELOG.md android/app/build.gradle package.json package-lock.json \
  docs/release.md docs/roadmap.md docs/releases/v1.0.0-beta.8.md \
  docs/verification/phase-6-release-readiness.md
git diff --cached --check
git diff --cached --stat
git commit -m "chore(release): prepare 1.0.0-beta.8"
git push origin main
```

Confirm the push run succeeds in [GitHub Actions](https://github.com/tonisuwendi/tonsu-drive/actions).
The Jest step uses the existing test command with `--runInBand`.

## Build a production-signed owner QA APK

Use the existing production keystore and the same alias that signed
beta.7. The build reads four local environment variables. On macOS,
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

Keep the downloaded beta.7 APK and its checksum in the repository root
for this check, or adjust the two paths. Run in Bash with
`ANDROID_HOME` set and Android Build Tools 37.0.0 available.

```bash
(
  set -euo pipefail
  apk=android/app/build/outputs/apk/release/app-release.apk
  previous=TonsuDrive-v1.0.0-beta.7.apk
  signer="$ANDROID_HOME/build-tools/37.0.0/apksigner"
  aapt2="$ANDROID_HOME/build-tools/37.0.0/aapt2"

  shasum -a 256 -c "$previous.sha256"
  "$signer" verify --verbose "$apk"
  cert_sha() {
    "$signer" verify --print-certs "$1" |
      awk -F 'certificate SHA-256 digest: ' 'NF == 2 && $1 ~ /Signer/ {print tolower($2)}' |
      LC_ALL=C sort -u
  }
  published_cert=$(cert_sha "$previous")
  candidate_cert=$(cert_sha "$apk")
  test -n "$published_cert"
  test "$candidate_cert" = "$published_cert"
  "$aapt2" dump badging "$apk" |
    grep -F "package: name='com.tonsudrive' versionCode='1000008' versionName='1.0.0-beta.8'"
  shasum -a 256 "$apk" > "$apk.sha256"
  shasum -a 256 -c "$apk.sha256"
)
```

On the parked ORCA G3, identify the device with `adb devices -l`, set
`ORCA_SERIAL` to its serial, and test the in-place update over the published
Beta 7 installation. Record a baseline of settings and user data before the
update.

```bash
adb -s "$ORCA_SERIAL" install -r android/app/build/outputs/apk/release/app-release.apk
```

If installation reports a signature mismatch, keep the existing install
and compare the certificates again. Follow the
[parked owner test checklist](verification/phase-6-release-readiness.md#remaining-owner-checks).

## Public release gates

A future approved tag push invokes the
[Android Release workflow](../.github/workflows/release.yml). It checks
version alignment and release notes, decodes the existing production
keystore on the runner, builds the signed APK, verifies its signature,
and publishes the APK and checksum as a prerelease. The repository
secrets it uses are `TONSU_RELEASE_KEYSTORE_BASE64`,
`TONSU_RELEASE_STORE_PASSWORD`, `TONSU_RELEASE_KEY_ALIAS`, and
`TONSU_RELEASE_KEY_PASSWORD`.

Confirm passing main-branch CI, the production-signed Beta 7 upgrade and
owner acceptance of the remaining physical checks. Resolve the open
[asset distribution provenance](assets.md) before publication. After explicit
publication approval, tag the reviewed commit already present on `origin/main`
and push the tag. The tag push publishes the prerelease through the workflow.

```bash
git status --short --branch
git fetch origin main
approved_commit=$(git rev-parse origin/main)
git show --no-patch --oneline "$approved_commit"
git tag -a v1.0.0-beta.8 -m "Tonsu Drive v1.0.0-beta.8" "$approved_commit"
git push origin refs/tags/v1.0.0-beta.8
```

Confirm the displayed SHA is the approved candidate before running the
tag commands. Verify the signed APK and checksum on GitHub after the
workflow completes.
