# App Pair warm relaunch on Android 13

## Result

The Phase 4 M1 launch sequence stays in place. The launcher submits both requests from one foreground callback and returns `requested` when both calls return. The Android 13 emulator reproduced fullscreen fallback with both pairs even when both existing activities received their intents. Public Android APIs provide an adjacency request. Restoring two existing tasks to specific split stages is owned by the system. [Android multi-window guide](https://developer.android.com/develop/adaptive-apps/guides/support-multi-window-mode#launch-adjacent)

## Reproduction

Tests used the Android 13 Google Play ARM64 emulator image (API 33, build `TE1A.240213.009`) in landscape at 1280 × 720 and 160 dpi. Tonsu Drive was the default Home app. A fresh emulator instance for each pair established the cold baseline, with neither target task present before launch. Warm trials returned to Home between requests and retained the target tasks. Split outcomes were verified from visible task windowing modes and WindowManager Shell state.

| Pair                        | Cold launch                                                                | First five warm requests on the fresh instance                                      |
| --------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Google Maps + YouTube Music | Both tasks in split. YouTube Music showed its first-run permission prompt. | Three split, two Maps fullscreen. The permission prompt was pending in this series. |
| Google Maps + Tonsu Music   | Both tasks in split.                                                       | Two split, three Maps fullscreen.                                                   |

Both pairs also reproduced the fallback on the existing emulator with previously opened splits. In those failures, the task IDs and activity instances were reused. Home brought back Tonsu Drive. The tasks remained in Recents, and Back could return to Home.

On the Tonsu Music instance, a local audio fixture kept the same playback entry and advanced through three more warm requests, including two visible splits and one Maps fullscreen fallback. Playback was still advancing after Home. The focused App Pair, launcher, media-task, and playback unit suites passed all 12 tests.

## Task and lifecycle traces

1. Tonsu Drive had window focus when it submitted Maps with `NEW_TASK` (`0x10000000`) and the second target with `NEW_TASK | LAUNCH_ADJACENT` (`0x10001000`).
2. ActivityTaskManager logged both starts in order. Successful and failed warm launches both logged `wm_task_to_front` and `wm_new_intent` for the existing targets. The launcher pause and target resumes varied with the system transition.
3. In representative fullscreen failures, System UI logged `StageCoordinator: applyExitSplitScreen, reason = APP_FINISHED` around the second request. The target activities still existed. Android 13 uses this exit reason when a visible split loses a stage child, including during task movement. The traces are consistent with split teardown overlapping the task relaunch. [Android 13 task reuse](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-13.0.0_r1/services/core/java/com/android/server/wm/ActivityStarter.java#L2682-L2727) · [Android 13 split-stage handling](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-13.0.0_r1/libs/WindowManager/Shell/src/com/android/wm/shell/splitscreen/StageCoordinator.java#L1161-L1181)

## Public API review

- `startActivities()` batches start requests under a system lock, then executes each start separately. It provides no transaction for assigning both existing tasks to split stages and gives the caller less information about which request failed. Android 13 also logs a diagnostic for batches targeting different apps. [Android 13 ActivityStartController](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-13.0.0_r1/services/core/java/com/android/server/wm/ActivityStartController.java#L442-L491)
- `MULTIPLE_TASK` can create another task instead of reusing an existing one and still leaves split placement to Android. Reordering an activity within a task can change its stack without controlling its split stage. [Android intent flags](https://developer.android.com/reference/android/content/Intent#FLAG_ACTIVITY_LAUNCH_ADJACENT)
- Android's shell can start two existing tasks in one split transaction. That path belongs to the system. The app's lifecycle callbacks provide no signal that the system has finished reparenting both external tasks, so a delayed retry would be speculative. [Android 13 split transaction](https://github.com/aosp-mirror/platform_frameworks_base/blob/android-13.0.0_r1/libs/WindowManager/Shell/src/com/android/wm/shell/splitscreen/StageCoordinator.java#L360-L383)

Physical ORCA G3 verification remains open, especially relaunching after Home or Recents with both tasks warm and local audio already playing. OEM split-stage behavior may differ from this emulator image.
