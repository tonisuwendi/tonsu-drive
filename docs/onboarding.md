# First-time setup

On a fresh Android installation, Tonsu Drive opens setup after reading launcher preferences. The six steps cover welcome, supported vehicles, theme and clock format, optional permissions, Android's default home app, and the handoff to the dashboard. Toyota Rush is the default vehicle. Auto theme follows local time and uses Light from 06:00 until 18:00.

Location access is optional and precise location enables the GPS speedometer and automatic driving scene transitions. Notification access is optional and enables active media details and playback controls. Setup checks current Android access and refreshes it when the app returns to the foreground. Permission requests are user initiated. After Android blocks the location prompt, the action opens the app's system settings.

**Choose home app** opens the Android Home settings, with Default apps and main Settings as fallbacks. Tonsu Drive reports Android's resolved home app. Head units with their own launcher selector may require a change through the vendor's menu. Use **Skip for now** to finish without changing the Android default.

## Progress and preferences

The current step and setup completion are saved in the existing versioned launcher snapshot in private Android SharedPreferences. Vehicle, theme, and clock changes save as they are made. Android Back moves to the preceding step, and relaunching resumes from the last saved step. An existing preference snapshot without setup progress opens the dashboard directly.

**Let's drive** saves the preferences and completion in one write before the dashboard opens. The dashboard runs its existing startup animation when enabled and continues to manage the GPS and scene lifecycle.

Open **Settings → System → Run setup again** and confirm to revisit setup with current selections. **Exit setup** returns to the dashboard and keeps any selections already made during the rerun. The dock uses its own storage throughout setup.

## Android verification

Use an emulator or a test Android user at 1280 × 720 to check the following.

1. Start with fresh app data and confirm setup opens before the dashboard. Select a different theme and clock format, stop the app, and relaunch to check that the last step and selections return.
2. Deny location, open notification access, and return to verify the status. Continue with either permission denied.
3. Open Home settings and return to verify the status. Skip Home setup, finish, and check that the configured startup animation runs. Relaunch to verify setup has been completed.
4. Open System settings and confirm a setup rerun. Check that selections are prepopulated, then exit and verify the dock and driving preferences. Also check that a legacy preference snapshot opens the dashboard directly.
