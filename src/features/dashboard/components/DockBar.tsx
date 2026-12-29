import { useEffect, useState } from 'react';
import {
  DeviceEventEmitter,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { dockAppearance } from '../../dock/appearance';
import { useLauncherPreferences } from '../../settings/LauncherPreferencesProvider';
import { useTheme } from '../../../design-system/ThemeProvider';
import { DockStrip } from '../../dock/DockStrip';
import { DockScreens, openApplication } from '../../dock/DockScreens';
import {
  availablePins,
  dockSlots,
  systemShortcuts,
  type BuiltInAppId,
  type InstalledApp,
} from '../../dock/model';
import { useDock } from '../../dock/useDock';
import { GlassPanel } from './GlassPanel';
import { HudIcon } from './HudIcon';

export function DockBar({
  compact,
  availableWidth,
  ready,
  onOpenSettings,
  onDrawerVisibilityChange,
  onOpenBuiltIn,
  onOpenAppPairs,
}: {
  compact: boolean;
  availableWidth?: number;
  ready: boolean;
  onDrawerVisibilityChange?: (visible: boolean) => void;
  onOpenSettings: () => void;
  onOpenBuiltIn?: (id: BuiltInAppId) => void;
  onOpenAppPairs?: (apps: InstalledApp[]) => void;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { preferences } = useLauncherPreferences();
  const dock = useDock(ready);
  const [screen, setScreen] = useState<'apps' | null>(null);
  useEffect(() => {
    const home = DeviceEventEmitter.addListener('TonsuLauncherHome', () =>
      setScreen(null),
    );
    return () => home.remove();
  }, []);
  useEffect(
    () => onDrawerVisibilityChange?.(screen === 'apps'),
    [onDrawerVisibilityChange, screen],
  );
  const apps = availablePins(dock.pins, dock.apps);
  const appearance = dockAppearance(
    preferences.dockIconSize,
    compact,
    preferences.dockLabelsVisible,
    availableWidth ?? width,
    Math.min(apps.length, dockSlots) + systemShortcuts.length,
  );
  const itemStyle = [
    styles.item,
    {
      width: appearance.width,
      height: appearance.height,
      rowGap: appearance.labelGap,
    },
  ];
  return (
    <>
      <GlassPanel
        style={[
          styles.dock,
          compact && styles.compact,
          { backgroundColor: colors.dockSurface },
        ]}
      >
        {apps.length > 0 && (
          <DockStrip
            apps={apps}
            dock={dock}
            compact={compact}
            appearance={appearance}
            launch={app => openApplication(app, onOpenBuiltIn)}
          />
        )}
        <View
          style={[
            styles.system,
            apps.length > 0 && styles.divider,
            {
              borderLeftColor: colors.glassBorder,
            },
          ]}
        >
          {systemShortcuts.map(item => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={
                item.id === 'apps' ? 'All Apps' : 'Tonsu Drive Settings'
              }
              onPress={
                item.id === 'settings'
                  ? onOpenSettings
                  : () => {
                      dock.refresh();
                      setScreen('apps');
                    }
              }
              style={({ pressed }) => [...itemStyle, pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.icon,
                  appearance.showLabels && { height: appearance.icon },
                ]}
              >
                <HudIcon
                  name={item.id}
                  size={appearance.systemIcon}
                  color={colors.textPrimary}
                />
              </View>
              {appearance.showLabels && (
                <AppText
                  variant="caption"
                  style={styles.label}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {item.id === 'apps' ? 'All Apps' : 'Settings'}
                </AppText>
              )}
            </Pressable>
          ))}
        </View>
      </GlassPanel>
      <DockScreens
        screen={screen}
        close={() => setScreen(null)}
        dock={dock}
        onOpenBuiltIn={onOpenBuiltIn}
        onOpenAppPairs={
          onOpenAppPairs ? () => onOpenAppPairs(dock.apps) : undefined
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  dock: {
    alignSelf: 'center',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 44,
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  compact: { paddingVertical: 4, paddingHorizontal: 4 },
  system: { flexDirection: 'row', flexShrink: 0, alignItems: 'center' },
  item: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { justifyContent: 'center' },
  label: {
    fontSize: 11,
    lineHeight: 16,
    maxWidth: '100%',
    paddingHorizontal: 2,
  },
  divider: { borderLeftWidth: 1 },
  pressed: { opacity: 0.7 },
});
