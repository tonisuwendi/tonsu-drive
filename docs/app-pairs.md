# App Pairs

Open **App Pairs** from the dashboard dock or from **All Apps → App Pairs**. Save up to five pairs. The dock shortcut is on by default and can be hidden under **Settings → Appearance → Show App Pairs shortcut**.

## Manage and launch pairs

1. Open the pair editor and select two apps from different packages. You can pair Tonsu Music with an eligible installed app. Tonsu Video and apps identified as video-restricted are excluded.
2. Give the pair a name or use the suggested name. Use **Swap applications** to reverse the launch order, then save.
3. Tap a saved pair to launch it. Use **Edit** to rename the pair or change its apps, **Move Up** and **Move Down** to change the order in the list, or **Delete** to remove it. If an app becomes unavailable or restricted, edit the pair and replace that app.

## Android split-screen behavior

Launching a pair requires Android 12L or newer and device support for multi-window. Tonsu Drive starts the first app and requests that Android launch the second app next to it. Android chooses the window placement. A launch request can succeed even if one app opens fullscreen.

Both tested pairs opened in split-screen from a cold start on the Android 13 emulator. Reopening either pair after returning Home sometimes showed Maps fullscreen, even though Android delivered both launch intents to the existing tasks. Verify cold and warm behavior on the physical ORCA G3 with its installed firmware. [Android 13 warm relaunch results](verification/app-pair-warm-relaunch.md)
