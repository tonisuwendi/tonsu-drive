import { accentOptions, resolveThemeColors } from '../src/design-system/themes';
import {
  dashboardComposition,
  dashboardLayouts,
  dockIconSizes,
  speedometerStyles,
} from '../src/features/dashboard/personalization';
import { dockAppearance } from '../src/features/dock/appearance';
import {
  decodePreferences,
  defaultPreferences,
  encodePreferences,
  resolveTheme,
  themeOptions,
} from '../src/features/settings/preferences';

test.each([
  [640, 360],
  [800, 480],
  [1024, 600],
  [1280, 720],
  [1920, 1080],
])(
  'dashboard and dock geometry fits %i × %i across personalization settings',
  (width, height) => {
    for (const { value: layout } of dashboardLayouts) {
      const composition = dashboardComposition(layout, width, height);
      const hudWidth = width - 2 * composition.margin;
      expect(composition.mediaWidth + composition.speedWidth).toBeLessThan(
        hudWidth,
      );
      for (const { value: dockSize } of dockIconSizes) {
        for (const labels of [false, true]) {
          for (const itemCount of [7, 8]) {
            const dock = dockAppearance(
              dockSize,
              composition.compact,
              labels,
              hudWidth,
              itemCount,
            );
            expect(
              dock.width * itemCount + (composition.compact ? 11 : 21),
            ).toBeLessThanOrEqual(hudWidth);
            expect(dock.width).toBeGreaterThanOrEqual(48);
            expect(dock.height).toBeGreaterThanOrEqual(48);
            expect(dock.height).toBeGreaterThanOrEqual(
              dock.icon + (labels ? 16 : 0),
            );
          }
        }
      }
    }
  },
);

function luminance(hex: string) {
  const rgb = [1, 3, 5].map(
    start => parseInt(hex.slice(start, start + 2), 16) / 255,
  );
  const linear = rgb.map(v =>
    v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

test('each accent supports readable buttons and active text under all theme choices', () => {
  for (const theme of themeOptions) {
    for (const hour of [12, 21]) {
      const mode = resolveTheme(theme, new Date(2026, 0, 1, hour));
      for (const { value } of accentOptions) {
        const colors = resolveThemeColors(mode, value);
        const accent = luminance(colors.accent);
        for (const textOrSurface of [
          colors.accentContrast,
          colors.surfaceElevated,
        ]) {
          const other = luminance(textOrSurface);
          expect(
            (Math.max(accent, other) + 0.05) / (Math.min(accent, other) + 0.05),
          ).toBeGreaterThanOrEqual(4.5);
        }
        expect(colors.positive).toBe(resolveThemeColors(mode, 'blue').positive);
      }
    }
  }
});

test.each(speedometerStyles.map(option => option.value))(
  'a saved %s speedometer style remains independent of layout selection',
  speedometerStyle => {
    for (const { value: dashboardLayout } of dashboardLayouts) {
      const saved = JSON.stringify({
        version: 1,
        speedometerStyle,
        dashboardLayout,
      });
      expect(decodePreferences(saved)).toMatchObject({
        speedometerStyle,
        dashboardLayout,
      });
    }
  },
);

test('missing showAppPairsDockShortcut defaults to true without resetting other preferences', () => {
  const legacy = JSON.stringify({
    version: 1,
    theme: 'light',
    dockIconSize: 'large',
    dockLabelsVisible: true,
    accentColor: 'cyan',
  });
  const decoded = decodePreferences(legacy);
  expect(decoded.showAppPairsDockShortcut).toBe(true);
  expect(decoded.theme).toBe('light');
  expect(decoded.dockIconSize).toBe('large');
  expect(decoded.dockLabelsVisible).toBe(true);
  expect(decoded.accentColor).toBe('cyan');

  const disabled = encodePreferences({
    ...defaultPreferences,
    showAppPairsDockShortcut: false,
  });
  expect(decodePreferences(disabled).showAppPairsDockShortcut).toBe(false);
});
