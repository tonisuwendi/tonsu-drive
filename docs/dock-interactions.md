# Dock gestures and All Apps refinement

## Changed files

- `src/features/dashboard/components/DockBar.tsx`: delegates user pins to DockStrip; shows five app slots and permanent shortcuts.
- `src/features/dock/DockStrip.tsx` (new): PanResponder interaction, scrolling, drag preview, springs and edit menu.
- `src/features/dock/DockScreens.tsx`: themed drawer, local search, custom context/message/reset overlays.
- `__tests__/DockInteraction.test.tsx` (new): tap versus drag, drop order, cancellation, search and context removal.

The existing application discovery, icons, default selection, native launch validation, video restriction and versioned SharedPreferences architecture remain in use.

## Gesture architecture

Each app owns a PanResponder. A 350 ms hold starts dragging even with small finger movement; an upward pull beyond 18 points can start dragging immediately. A larger movement before the hold scrolls the strip instead. A normal release without holding or swiping launches the app. During dragging, movement updates Animated values, and neighboring icons move with native spring animations when the target slot changes. There is no React state update on each movement event. Holding near a strip edge scrolls at a controlled rate, including older saved pins beyond the five visible slots. The fixed system buttons are outside the scroll area.

Dropping queues one immutable move against the current saved identities through the existing dock controller. Its serialized write persists atomically before publishing the new order. Small motion below eight points does not reorder. Cancellation, backgrounding, inventory changes and unmount clear gesture timers; cancellation restores the original positions. Failed persistence restores the saved visual order.

A held icon floats above the dock from the start of dragging, so it remains visible outside the scrolling container. Dragging it more than 70 points upward shows a Remove label. Releasing there removes it from the saved dock; dragging back into the dock or cancelling leaves it pinned. Holding and releasing without moving opens a themed Remove / Done menu. This appears after the drag gesture finishes, so the menu cannot intercept an active drag. Tap outside the menu or Done to close it. Accessibility actions also provide move earlier/later directly on dock icons, without adding Settings ordering controls.

## Drawer

A themed full-screen drawer has a branded title, installed count, search and Close. A responsive grid presents authentic 52-point app icons, two-line labels, pressed feedback and pinned indicators. Search filters names locally and case-insensitively without opening the keyboard until focused. Empty/error/loading states are included. Long-press opens a themed Add/Remove context menu. When the five slots are occupied, Add to Dock asks which one to replace. Launch failures and reset confirmation use custom overlays instead of Android Alert. Restore defaults is a footer action in All Apps. The dock’s Settings shortcut opens [launcher settings](settings.md).

## Validation and limits

Passed both TypeScript projects, ESLint, Prettier, 49 Jest tests in 11 suites, and Android debug assembly. Tests include gesture tap/drop/cancellation, resulting persisted-order mutation, search filtering and removal, alongside existing persistence/default/duplicate/startup/dashboard tests.

On the connected 1280×720 emulator, checked the new drawer and authentic icons, Add to Dock, dragging Clock left and dragging an icon upward to Remove, the resulting SharedPreferences order, restart preservation, mixed-case search and removal. No physical ORCA G3 or 60 FPS measurement was performed. Drag tracking uses the JS thread; native springs animate neighbors. JS load can affect tracking on slower hardware. Strip swipes use controlled scrolling without fling momentum. Long inventories, edge scrolling and interrupted touch gestures should receive additional physical head-unit testing. Use visible video playback on the emulator or while parked.

Earlier v1 notes in `customizable-dock.md` describe the previous ordering controls; this document supersedes their interaction details.
