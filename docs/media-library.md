# Media Library and USB Storage

Phase 1 adds a shared local catalog for Tonsu Music and Tonsu Video. In Android debug builds, open **Settings → System → Media Library Test**. The catalog opens on demand and scans when you choose a source. The launcher’s external media controls use the existing MediaSession integration.

## Storage and permissions

| Source                             | Discovery and access                                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Primary shared storage             | Android StorageManager and MediaStore. MediaStore provides the audio and video rows exposed to the app.                                                                        |
| Removable and other shared volumes | StorageVolume and MediaStore volume names where the firmware supplies them. Use **Add folder** when a volume is missing from MediaStore or Android reports it as inaccessible. |
| Authorized directory               | The Android system folder picker grants read access to the chosen tree. Tonsu Drive persists the read grant and enumerates that tree through DocumentsContract.                |

Android 13 and later grant audio and video access separately. Android 14 and later can grant access to selected videos. The app queries the current MediaStore selection when reading cached video entries under a partial grant. For Android 12 and earlier the app requests shared storage read access. Permission requests start from the diagnostic screen. A denied or revoked MediaStore permission leaves authorized folders available. Use **Android app settings** when Android stops offering the permission prompt. [Android selected media access](https://developer.android.com/about/versions/14/changes/partial-photo-video-access)

Use **Add folder** to grant or restore access. Choose a subfolder when Android disables the volume root or another restricted location. Cancelling the picker keeps the existing configuration. The picker and provider on the device decide which folders are offered. Removing a configured folder clears its catalog rows and releases its persisted read grant. Original files are opened read-only. [Android Storage Access Framework](https://developer.android.com/training/data-storage/shared/documents-files)

## Implementation

- `MediaSources.kt` resolves Android volumes, grants, and tree availability. Source configuration and the last successful scan timestamp live in the source table of the private SQLite database. Android maintains the URI grants separately.
- `MediaIndexer.kt` discovers MIME- and extension-based candidates through cursor queries. It prefers MediaStore metadata and uses one MediaMetadataRetriever at a time for SAF files and MediaStore entries missing duration. Known size and modification time allow metadata reuse on subsequent scans. Corrupt files can appear as candidates with unknown metadata.
- `MediaCatalog.kt` indexes folder relationships and media occurrences. A source scan writes one transaction in write-ahead logging mode. Successful scans reconcile deletions. Cancellation, process interruption, or a scan error rolls back the transaction. A child folder that the provider refuses to enumerate is skipped and reported in the scan summary.
- `MediaLibrary.kt` revalidates source access before serving catalog pages, filters, counts, and stable-ID lookups. Offline sources retain their configuration and last successful catalog, and their rows are hidden. The debug screen refreshes status when the app returns to the foreground or receives a storage mount event. Rescan after reconnecting or when files have changed.
- `MediaLibraryModule.kt` bridges catalog access through separate read and write workers. One scan runs at a time. Progress is throttled, and bridge pages are capped at 100 items. The TypeScript contract in `src/features/media-library/mediaLibrary.ts` is shared. The diagnostic hooks own the screen session, paging, and native event subscription.

An exact volume and relative path can correlate Android’s external-storage document provider and MediaStore. Other document providers are deduplicated by authority and document ID. MediaStore entries without a reliable relative path use their volume, collection, database version where available, and row ID. The catalog keeps each source occurrence so an authorized URI remains usable when another route becomes unavailable. The source-wide list deduplicates within that source. The combined list picks one accessible occurrence per identity.

## Phase 2 integration

The shared audio engine uses this repository for its queue and source recovery. [Shared audio playback](audio-playback.md)

Use `getSources`, `getFolders`, and `getMedia` for paged browsing. Request no media-kind filter for mixed candidates. A folder ID is scoped to a source, with an empty string for its root. Store the stable media ID for queues and future playlists. Use `getEntry(id, sourceId)` to resolve a browsed occurrence, or `getEntry(id, null)` to resolve any currently accessible occurrence. Handle a missing entry and an open failure because Android access can change between catalog lookup and playback.

Use the original content URI for both experiences. For audio-only playback of a video, Phase 2 should validate its audio tracks when opening it and disable video rendering. A video’s audio-track status can be unknown at indexing time. Keep playback capability separate from discovery classification. Load artwork on demand with a size-bounded cache keyed by media identity and file modification data. Use embedded artwork or a provider thumbnail when supported and a local UI fallback otherwise.

## Known limits

- On API 24–28, Android exposes a legacy aggregate MediaStore, without per-volume relative folder paths used by this catalog. Use a system-authorized directory for folder browsing or removable storage on those versions.
- Some firmware does not expose USB to MediaStore or the system picker. Available roots depend on Android’s directory restrictions and the document provider. A provider can also report an offline root when a directory is moved or removed.
- An ID based on a path can change when a file moves or is renamed. Replacing a file at the same path can reuse that ID. An opaque provider identity cannot safely be matched to MediaStore by name alone. Provider support and file metadata vary.
- Catalog additions and deletions are reconciled on scan. Folder and file changes made while a scan is in progress can require another scan. A provider or codec may delay cancellation until the current native call returns.
- MediaStore search uses SQLite’s built-in case-insensitive matching. Unicode case folding and search relevance ranking are outside this phase. Artwork availability usually remains unknown until lazy loading is added.

## Android 13 landscape verification

Run `npm run android:orca` with the existing ORCA-profile Android 13 emulator. Use a folder such as `/sdcard/Movies/TonsuPhaseOne` with a silent WAV in a nested directory and a black MP4 with no audio. A zero-byte `.mp3` exercises corrupt metadata, and a `.txt` file exercises exclusion. The following commands use ffmpeg on the host.

```sh
mkdir -p /tmp/tonsu-fixtures/Nested
ffmpeg -f lavfi -i anullsrc=r=8000:cl=mono -t 1 /tmp/tonsu-fixtures/Nested/silence.wav
ffmpeg -f lavfi -i color=c=black:s=160x90:r=12 -t 1 -an /tmp/tonsu-fixtures/black.mp4
touch /tmp/tonsu-fixtures/broken.mp3
printf 'Excluded fixture\n' > /tmp/tonsu-fixtures/notes.txt
adb shell mkdir -p /sdcard/Movies/TonsuPhaseOne
adb push /tmp/tonsu-fixtures/. /sdcard/Movies/TonsuPhaseOne/
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Movies/TonsuPhaseOne/Nested/silence.wav
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Movies/TonsuPhaseOne/black.mp4
```

1. Open **Media Library Test** with media permissions denied. Cancel the picker once, then add **Movies → TonsuPhaseOne**. Select the configured folder and scan. Check the nested WAV, silent video, corrupt candidate with unknown metadata, and absence of the text file.
2. Open a folder and return one level. Search by filename, switch between Audio and Video, change sort order, and open the metadata for a file.
3. Grant MediaStore access and scan internal shared storage. Search for the fixture name in **All sources** and verify that overlapping files appear once. Revoke broad access and verify the SAF folder still works.
4. Force-stop and relaunch. Reopen the test and rescan the authorized folder without using the picker. Temporarily rename the fixture root and refresh storage to verify its Offline state and hidden rows. Rename it back and refresh again. Remove the source and verify its files are still on the device.
5. For cancellation, add several hundred copies of the silent or corrupt fixtures, start a scan, and select **Cancel scan**. Check that the previous catalog is still available. Review both themes and verify the dashboard and external media panel still open. Install the release APK and check **Settings → System** for the absence of the diagnostic entry.

## Physical ORCA G3 USB checklist

- Open the diagnostic screen with a known USB disk attached at boot. Record which Android volume or authorized folder it exposes and whether MediaStore supplies its audio and video rows.
- Use the system picker on a USB subfolder if MediaStore is unavailable. Scan nested folders with several hundred representative files and verify counts, metadata, responsiveness, and cancellation.
- Disconnect mid-scan, reconnect, then reboot with the disk attached. Confirm the source stays configured, offline files are hidden, and the retained grant lets you rescan when the disk is available again.
- Add and delete a test fixture on the disk and rescan. Verify deduplication if both APIs expose the same directory and confirm removing a source leaves its files intact.
- Confirm the dashboard, dock, GPS, trip recording, and external media controls remain usable during and after a scan. Repeat with the disk attached to the vehicle’s intended USB port.
