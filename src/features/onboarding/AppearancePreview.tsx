import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { useTheme } from '../../design-system/ThemeProvider';
import { themes, type ThemeMode } from '../../design-system/themes';
import { HudIcon } from '../dashboard/components/HudIcon';
import { useClock } from '../dashboard/hooks/useClock';
import { getVehicle } from '../dashboard/scene/sceneArtwork';
import { useLauncherPreferences } from '../settings/LauncherPreferencesProvider';
import { clockFormats, themeOptions } from '../settings/preferences';
import { Options } from '../settings/SettingsControls';

function DashboardPreview({
  mode,
  source,
  clock,
}: {
  mode: ThemeMode;
  source: ImageSourcePropType;
  clock: string;
}) {
  const colors = themes[mode];

  return (
    <View style={styles.preview}>
      <Image
        source={source}
        style={styles.previewImage}
        resizeMode="cover"
        fadeDuration={0}
      />
      <AppText
        variant="label"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.clock,
          {
            color: colors.textPrimary,
            backgroundColor: colors.glassSurfaceStrong,
          },
        ]}
      >
        {clock}
      </AppText>
      <View style={[styles.dock, { backgroundColor: colors.dockSurface }]}>
        <HudIcon name="navigate" size={11} color={colors.textPrimary} />
        <HudIcon name="apps" size={11} color={colors.textPrimary} />
        <HudIcon name="media" size={11} color={colors.textPrimary} />
      </View>
    </View>
  );
}

export function AppearancePreview() {
  const { colors } = useTheme();
  const { preferences, setPreference } = useLauncherPreferences();
  const { time, period } = useClock();
  const showroom = getVehicle(preferences.vehicle).showroom;
  const clock = period ? `${time} ${period}` : time;

  return (
    <View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Theme"
        style={styles.choices}
      >
        {themeOptions.map(theme => {
          const checked = preferences.theme === theme;
          const label = theme[0].toUpperCase() + theme.slice(1);
          return (
            <Pressable
              key={theme}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityHint={
                theme === 'auto' ? 'Light by day, dark at night' : undefined
              }
              accessibilityState={{ checked }}
              onPress={() => setPreference('theme', theme)}
              style={({ pressed }) => [
                styles.choice,
                {
                  borderColor: checked ? colors.accent : colors.border,
                  backgroundColor: checked
                    ? colors.surfaceElevated
                    : colors.surface,
                  opacity: pressed ? 0.76 : 1,
                },
              ]}
            >
              <View
                style={styles.previewFrame}
                importantForAccessibility="no-hide-descendants"
              >
                {theme === 'auto' ? (
                  <>
                    <DashboardPreview
                      mode="light"
                      source={showroom.light}
                      clock={clock}
                    />
                    <DashboardPreview
                      mode="dark"
                      source={showroom.dark}
                      clock={clock}
                    />
                  </>
                ) : (
                  <DashboardPreview
                    mode={theme}
                    source={showroom[theme]}
                    clock={clock}
                  />
                )}
              </View>
              <View style={styles.choiceLabel}>
                <HudIcon
                  name={
                    theme === 'dark'
                      ? 'moon'
                      : theme === 'light'
                      ? 'sun'
                      : 'settings'
                  }
                  size={16}
                  color={checked ? colors.accent : colors.textSecondary}
                />
                <AppText
                  variant="label"
                  style={checked && { color: colors.accent }}
                >
                  {label}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Options
        label="Clock format"
        options={clockFormats.map(value => ({ value, label: value }))}
        value={preferences.clockFormat}
        onChange={value => setPreference('clockFormat', value)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  choice: {
    flex: 1,
    minWidth: 104,
    minHeight: touchTarget.comfortable,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.xxs,
  },
  previewFrame: {
    overflow: 'hidden',
    aspectRatio: 1.65,
    flexDirection: 'row',
    borderRadius: radius.sm,
  },
  previewImage: { width: '100%', height: '100%' },
  preview: { flex: 1, overflow: 'hidden' },
  clock: {
    position: 'absolute',
    left: 4,
    top: 4,
    maxWidth: '92%',
    paddingHorizontal: 4,
    borderRadius: 4,
    fontSize: 10,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  dock: {
    position: 'absolute',
    bottom: 4,
    alignSelf: 'center',
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 4,
    flexDirection: 'row',
    gap: 3,
  },
  choiceLabel: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
  },
});
