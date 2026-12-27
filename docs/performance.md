# Performance and diagnostics

M7.1 keeps the launcher dashboard, SQLite catalog, and single Media3 player and session. This guide records the implementation, measurement scope, and procedures for repeating the checks on Android 13 and the ORCA G3.

## Dashboard and playback

| Finding                                                                                                                                                                            | M7.1 change                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A GPS fix updates the launcher shell to drive automatic scene decisions. Rendering from that shell rebuilt the static dock, vehicle stage, clock and media boundaries on each fix. | Memoized those children and the two library screens with stable inputs. Speed and driving information still receive live data. Native trip recording and the scene policy continue while an in-app screen covers the dashboard.                                                                                                                                                                                                                                            |
| The dashboard remained mounted under Settings, Music, Video, and Trip Computer. Status, clock, external media subscriptions and native road work could continue while covered.     | Covered dashboard visuals stop polling and animating. Visual subscriptions resume on return. Android’s started state and screen interactivity drive visual visibility so a paused but visible split-screen Activity keeps its visuals. The video surface follows Activity and window visibility. Pause still restores brightness and immersive navigation. The background playback preference and selected-audio policy continue to govern playback after surface removal. |
| A playing observer received a full snapshot on each 1.5-second tick. The engine rebuilt the media summary and included video track details even for position-only updates.         | A periodic event now carries the queue occurrence ID and authoritative position. JavaScript applies it to the matching playing occurrence while retaining metadata and track references. State changes, seeks, duration changes, buffering, track changes and speed changes continue to deliver authoritative snapshots. Queue pages remain separate from the state channel.                                                                                               |
| Media library startup queried storage discovery twice. The first visit to Tonsu Video also initialized a folder browse underneath its active tab.                                  | Source status and counts use one native call and one discovery pass. Counting selects only the fields used to rank identity and aggregate kind. Video loads Folders on first visit and keeps that tab’s state thereafter.                                                                                                                                                                                                                                                  |

The clock already skipped unchanged minutes and now also stops polling when hidden. Its existing time-of-day scale uses the formatted minute. There is no per-second dashboard clock ticker in this revision. The native wave, vinyl and preview paths and native-driver vehicle transitions keep their cadence. Trip tracking, playback, audio focus, scans and checkpointing retain their existing responsibilities.

Music and Video already use separate session and progress contexts, debounced search, bounded native pages, and virtualized lists with stable per-source identities. Opening the catalog already reused its index. Storage discovery and metadata extraction run on workers. Scans reconcile additions, metadata changes and deletions atomically. Identity ranking, MediaStore and SAF access checks, partial video permission filtering, and queue scope are preserved. The external MediaSession observer remains separate from internal transport and validates the selected session.

## Artwork and thumbnails

Visible Songs, Folders, and Video rows request artwork through one JavaScript queue. It prioritizes recent requests, coalesces matching clients, and removes queued requests when their clients leave. Two native workers service artwork, independently of the playback player and scan worker. An already-running provider call can finish after its row leaves. The native pipeline reuses 240, 512 and 640 px JPEGs across applicable screens. Palette extraction can reuse the same JPEG. Video retains representative frame selection and the established fallback.

The key includes the source, URI, identity, modification time, size, duration and representation size. Native access is checked before serving a cached result. Storage or catalog changes and foreground return revalidate mounted artwork. Providers that omit useful modification time and size limit detection of in-place edits. Unavailable or unreadable artwork falls back to the existing presentation.

The memory tier retains 160 lightweight URI and palette records. React Native’s Android image loader controls decoded image memory. Native extraction uses bounded output, recycles temporary bitmaps, and samples large embedded pictures before decoding. Older platforms without the scaled frame API can briefly allocate a full source frame in each worker. Android 13 supports scaled extraction.

The persistent JPEG and palette cache uses a 64 MiB budget and a cap of 1,536 images. It accommodates a larger grid working set than the previous 240-entry cap while reserving less space than the proposed 256 MiB. It indexes once per native cache instance, then tracks bytes and recency on reuse and writes. Crossing either limit prunes oldest entries to seven-eighths of both limits. JPEG publication uses an atomic rename. Disk lookups detect missing files and incomplete JPEG boundaries. Cache working-set size, codec cost and eviction behavior still need head-unit measurements.

## Performance Diagnostics

In an Android debug build, open **Settings → System → Performance Diagnostics**. Start monitoring to collect a sample about every two seconds. Pause preserves the latest reading and charts. Reset clears the displayed samples. Copy summary writes aggregate readings and enum values to the clipboard and excludes titles, paths, URIs, source identifiers, accounts and device identifiers. Monitoring sends no telemetry.

| Reading             | Scope                                                                                                                                                                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Process memory      | Total proportional set size (PSS), in MiB. This includes proportional shared pages and differs from Java heap and RSS.                                                                                                                                                                                              |
| Process CPU         | Delta of Android process CPU time divided by elapsed realtime. 100% equals one fully occupied core during the sample.                                                                                                                                                                                               |
| Process uptime      | Elapsed realtime since Android started the process.                                                                                                                                                                                                                                                                 |
| Window frame timing | Mean Android FrameMetrics total duration for rendered frames of the Settings dialog during the interval. An idle window may render zero frames. Frame deadline misses are available on API 31 and later. Dropped measurement callbacks are a separate count.                                                        |
| Media engine        | Local service, session, ExoPlayer count, queue occupancy, playback mode and state, sanitized source kind, surface attachment, and audio/video selection. Native playback event rate counts bridge emissions during the interval. Background audio can continue with no playback UI observer and zero bridge events. |
| Media library       | Accessible deduplicated catalog totals and discovered source count refresh about every 10 seconds. Cache figures cover JPEG/sidecar files and lightweight memory records. Hits and misses count native cache lookups since initialization. Pending jobs count distinct representations resolving natively.          |
| Unavailable         | Reliable React Native JS FPS, decoded image-cache bytes, decoder identity, and confirmed hardware decoder activity. Track selection is observable independently of decoder activity.                                                                                                                                |

Monitoring owns one window frame listener, one sampling loop and at most 30 points per chart. It stops when paused or unmounted. Visibility checks also prevent background sampling. PSS collection runs on a worker. Its scan of the process memory map, per-rendered-frame callbacks, periodic catalog reads and chart redraws add overhead. Compare application performance with monitoring disabled using release APKs. Android includes the diagnostics implementation only in the debug source set. The release source set registers no native module, and the React screen follows the existing development-only route pattern.

## Reproduce the measurements

1. Use an Android 13 arm64 emulator with 4 GB RAM, 1280 × 720 at 160 dpi, the same theme, display, launcher preferences, catalog and fixtures for both APKs. Set the display with the existing ORCA npm script. Record the revision and build variant of each APK. To build and install the arm64 release variant and launch it, use:

   ```sh
   npm run android:orca:screen
   cd android
   ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
   adb install -r app/build/outputs/apk/release/app-release.apk
   cd ..
   adb shell am force-stop com.tonsudrive
   adb shell am start -W -n com.tonsudrive/.MainActivity
   ```

2. After startup, open Tonsu Music → Songs. Start the same synthetic audio clip at the beginning and return to the Showroom dashboard. Wait three seconds, then run the capture script. Pause from the dashboard, wait three seconds and run it again into a separate directory. Repeat on both APKs. Compare the last eight process CPU observations in the top log, excluding its first observation. Read TOTAL PSS from the memory log and frame counts, deadline jank and percentiles from the graphics log. A window that renders no frames yields no useful percentile. Capture system-wide CPU separately as context.

   ```sh
   sh docs/verification/capture_performance.sh /tmp/tonsudrive-playing
   # Pause from the dashboard, then wait three seconds.
   sh docs/verification/capture_performance.sh /tmp/tonsudrive-paused
   adb shell dumpsys cpuinfo
   ```

3. For real scan and thumbnail measurements, use the [synthetic media files](video-controls.md#synthetic-emulator-fixtures) or a new authorized folder. **Media Library Test** reports native scan elapsed time. Use newly indexed fixture URIs for a cold cache and reopen with the disk cache intact for warm measurements. Record the screen at a fixed frame rate and measure the first usable library row and first visible thumbnail from the tap that opens the screen or changes the filter. Repeat scrolling in Grid and List and compare cache hit/miss deltas. Record media permissions and source and cache status.
4. For the synthetic catalog, run the SQLite harness below on the same host for both revisions. It generates 5,000 audio and 1,000 video identities, 1,500 overlapping occurrences, nested folder paths, long names and missing metadata. It runs 10 warm-ups then 101 samples per query and checks combined counts and page identity. The JavaScript fixture separately verifies paging, search cancellation and sort changes. Neither fixture runs a filesystem scan or codec or measures Android scrolling.

   ```sh
   catalog=android/app/src/main/java/com/tonsudrive/library/MediaCatalog.kt
   git show "aaf7852:$catalog" > /tmp/MediaCatalog.before.kt
   python3 docs/verification/catalog_performance.py /tmp/MediaCatalog.before.kt
   python3 docs/verification/catalog_performance.py "$catalog"
   ```

5. For invalidation, display a fixture thumbnail, replace the file with modified bytes, size and timestamp, and rescan. Confirm the new thumbnail and test source disconnect and reconnect. On a disposable emulator, exceed either the 1,536-entry or 64 MiB cache limit and repeat with a truncated cached JPEG. Confirm recent entries survive, evicted sidecars follow their images, and the truncated entry regenerates or falls back.

### Extended playback and ORCA G3 checklist

Run the long session while parked or on a bench. Start an audible video, enable **Background Playback** and use Repeat One or a fixture longer than 60 minutes. Save PSS, CPU, graphics and session state at the start and every ten minutes through minute 60. Spend ten minutes each on Showroom with playback, Driving preview, Music browsing, fullscreen Video, split queue and video audio while another app is foregrounded or the screen is off. Use Android’s SurfaceFlinger layer list and MediaSession state together to check that the video layer disappears and the audio continues. Return to Watch Video and verify position, video, captions, track, and speed. Repeat the transition while paused and with Background Playback off.

Between intervals, repeat the Dashboard → Music → Dashboard and Dashboard → Video → Dashboard routes ten times. Scroll and search both layouts, change source and sort, open nested Folders, repeat the dashboard queue popup, and switch themes. Stabilize on the same screen before comparing PSS and verify the process ID. Switch between an authorized external MediaSession and Tonsu Drive and verify dashboard transport routing. Start, pause and reset diagnostics, copy its summary, and leave the tool to check sampling cleanup. On devices with multi-window support, check that a paused visible pane keeps its video and an invisible pane releases it.

On the physical ORCA G3, repeat with internal storage and removable media, GPS and trip recording, and Google Maps, YouTube, YouTube Music or Android Auto as appropriate. Record panel refresh rate, frame deadlines, decoder behavior, volume routing, brightness and Extra Dim restoration, ACC and screen-off transitions. Verify trip continuity, resume and fallback, cache behavior, and OEM launcher lifecycle alongside the [video regression procedure](video-controls.md).

## M7.1 implementation report

### Comparable measurements

The Android comparison used signed arm64 Hermes release APKs from baseline aaf7852 and the M7.1 working tree on the same API 33 emulator. It used the same synthetic local audio clip and paused viewport, 1280 × 720 at 160 dpi, one 16-second CPU capture per state, and post-window PSS. Process CPU is the median of eight two-second samples, with 100% representing one core.

| Scenario and metric                    |        Baseline |            M7.1 |
| -------------------------------------- | --------------: | --------------: |
| Showroom playing, process CPU          |          20.75% |          20.00% |
| Showroom playing, PSS                  |       151.9 MiB |       154.7 MiB |
| Showroom playing, p50 / p95 frame time |      18 / 20 ms |      18 / 20 ms |
| Showroom playing, deadline jank        | 2 of 974 frames | 1 of 977 frames |
| Showroom paused, process CPU           |           4.50% |           5.50% |
| Showroom paused, PSS                   |       154.1 MiB |       156.4 MiB |
| Showroom paused, frames rendered       |               1 |               0 |

These short samples showed similar playing frame timing and slightly higher PSS on M7.1. The paused window lacked enough frames for frame timing comparison. An earlier trial had materially higher jank on the baseline while the host was busy, so the quieter runs above are the comparison. The capture does not establish sustained CPU or frame improvement. A release navigation pass opened and closed both libraries five times each. PSS rose from 155.5 to 202.1 MiB three seconds after the last return. In a second pass with the same APK and a single process, PSS started at 136.7 MiB and was 208.6, 202.1, and 207.4 MiB after cumulative blocks of five, ten, and fifteen visits to each library, sampled six seconds after returning. The warm readings stayed within a 6.5 MiB range over those blocks. This covers short-term navigation with warmed image and library caches, and prolonged retention remains unverified.

| Host SQLite 3.55.0, synthetic 6,000-identity catalog | Baseline median / p95 |  M7.1 median / p95 |
| ---------------------------------------------------- | --------------------: | -----------------: |
| Accessible audio and video counts                    |      8.212 / 8.590 ms |   4.769 / 5.170 ms |
| Audio page 1 sorted by title                         |      8.157 / 8.591 ms |   8.134 / 8.581 ms |
| Audio page 30 sorted by title                        |    10.720 / 11.421 ms | 10.839 / 11.429 ms |
| Video page 1 sorted by date                          |      7.800 / 8.270 ms |   7.912 / 8.535 ms |
| Video search sorted by duration                      |      7.765 / 8.173 ms |   7.768 / 8.300 ms |

The counts query saved about 42% of median time in this host fixture and returned the same deduplicated totals. Page queries use the same SQL and their small timing differences are run variation. The playback event change removes the current metadata, tracks and queue state from periodic events. It keeps the 1.5-second position cadence for visible listeners and skips those bridge emissions when the Activity is hidden. The benchmark did not measure bridge byte totals, catalog opening latency, or search keystroke-to-render latency.

### Real media and cache checks

On the API 33 debug build, a SAF source containing one synthetic 640 × 360 MP4 reported 0.1 s for both the initial scan and a rescan. A source filter revealing the 8-second fixture first showed its thumbnail in the 1,000 ms screenshot sample on a cold cache and in the 794 ms sample on a warm cache. The previous samples at 652 ms and 469 ms respectively lacked the thumbnail. Timing started before the ADB tap and includes input dispatch, React rendering, and screenshot polling. These coarse intervals overlap and establish successful cold and warm display without quantifying the cache speedup.

Replacing the same URI with a 9-second red fixture and rescanning updated the catalog duration and generated a different JPEG. Grid and List rendered the fixture. Truncating the new grid JPEG on a stopped process caused reopening the grid to regenerate a valid thumbnail at the same cache key. A temporary cache seeded with 1,600 sparse 64 KiB files pruned to 896 records and 56 MiB of logical file sizes. The oldest JPEG and its sidecar were removed and the newest survived. The original cache was restored after that check.

### Verification and limits

- TypeScript, Prettier, 187 Jest tests, 60 Kotlin tests, and arm64 debug and release APK builds passed. ESLint retained two existing Music inline-style warnings. Tests exercise visibility across navigation, occurrence-aware position updates, artwork queue coalescing and cancellation, cache identity and large catalog paging.
- On API 33, fullscreen and split-queue playback rendered the synthetic 120-second video. Background audio continued across screen-off and while Chrome was foregrounded. The video layer disappeared after the transition. Repeat One kept the same player process and active session across samples at minutes 0 through 3 and on a later observation about 15 minutes into Android elapsed time. The video surface reattached on return. PSS during the background observations ranged from 193.7 to 217.0 MiB. The host was interrupted between observations, so this was a shorter playback check with a sampling gap.
- The debug route reported live PSS, CPU, process uptime, rendered window frames and indexed counts. Start, copy, pause, reset and return to System were exercised on the installed debug APK. The release Settings System route showed no entry, and the release APK excluded the diagnostics module identifier from its DEX and bundled JavaScript.
- Remaining validation includes sustained warm-navigation memory, the 60-minute scenario matrix, GPS and trip continuity on hardware, external MediaSession switching, multi-window behavior across OEM firmware, and realistic mixed-storage cache and codec load. For M7.2, use deliberately damaged fixtures to measure scan and playback recovery independently from cache and indexing throughput.
