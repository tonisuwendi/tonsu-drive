import { useState } from 'react';
import { Image, Pressable, StyleSheet, ToastAndroid, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { touchTarget } from '../../../design-system/tokens';
import { useForegroundRefresh } from '../hooks/useForegroundRefresh';
import { dashboardDevice, type AppShortcut } from '../native/dashboardDevice';
import { GlassPanel } from './GlassPanel';
import { HudIcon, type HudIconName } from './HudIcon';

const items = [
  { name: 'home', label: 'Home' },
  {
    name: 'maps',
    label: 'Google Maps',
    packageName: 'com.google.android.apps.maps',
  },
  { name: 'media', label: 'Music', packageName: null },
  {
    name: 'youtube',
    label: 'YouTube',
    packageName: 'com.google.android.youtube',
  },
  { name: 'apps', label: 'All Apps' },
  { name: 'settings', label: 'Settings' },
] as const;

function loadShortcuts() {
  if (!dashboardDevice) return;
  const device = dashboardDevice;
  return Promise.all(
    items.map(item =>
      'packageName' in item
        ? device.getShortcut(item.packageName).catch(() => null)
        : null,
    ),
  );
}

function ShortcutIcon({
  name,
  size,
  appSize,
  color,
  shortcut,
}: {
  name: HudIconName;
  size: number;
  appSize: number;
  color: string;
  shortcut?: AppShortcut | null;
}) {
  const [failedUri, setFailedUri] = useState<string>();
  const uri = shortcut?.iconUri;
  if (!uri || uri === failedUri) {
    return <HudIcon name={name} size={size} color={color} />;
  }
  return (
    <Image
      accessible={false}
      fadeDuration={0}
      source={{ uri }}
      onError={() => setFailedUri(uri)}
      style={{ width: appSize, height: appSize }}
    />
  );
}

export function DockBar({
  compact,
  ready,
}: {
  compact: boolean;
  ready: boolean;
}) {
  const { colors } = useTheme();
  const shortcuts = useForegroundRefresh(loadShortcuts, ready);
  const size = compact ? 25 : 29;

  async function launch(shortcut: AppShortcut, label: string) {
    const launched = await dashboardDevice
      ?.launchShortcut(shortcut.packageName)
      .catch(() => false);
    if (!launched)
      ToastAndroid.show(`${label} is unavailable`, ToastAndroid.SHORT);
  }

  return (
    <GlassPanel
      style={[
        styles.dock,
        compact && styles.compact,
        { backgroundColor: colors.dockSurface },
      ]}
    >
      {items.map(({ name, label }, index) => {
        const active = name === 'home';
        const shortcut = shortcuts?.[index];
        const icon = (
          <>
            {name === 'apps' && (
              <View
                style={[
                  styles.divider,
                  { backgroundColor: colors.glassBorder },
                ]}
              />
            )}
            <View
              style={[
                styles.icon,
                active && styles.selected,
                compact && styles.smallIcon,
              ]}
            >
              <ShortcutIcon
                name={name === 'youtube' ? 'play' : name}
                size={size}
                appSize={compact ? 38 : 46}
                color={active ? '#FFFFFF' : colors.textPrimary}
                shortcut={shortcut}
              />
            </View>
          </>
        );
        const itemStyle = [styles.item, compact && styles.smallItem];
        return shortcut ? (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => launch(shortcut, label)}
            style={({ pressed }) => [...itemStyle, pressed && styles.pressed]}
          >
            {icon}
          </Pressable>
        ) : (
          <View
            key={name}
            accessible
            accessibilityLabel={label}
            style={itemStyle}
          >
            {icon}
          </View>
        );
      })}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  dock: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 44,
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  compact: { paddingVertical: 4, paddingHorizontal: 4 },
  item: {
    width: 76,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallItem: { width: touchTarget.minimum + 2, height: touchTarget.minimum },
  icon: {
    height: 57,
    width: 57,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIcon: { width: 45, height: 45 },
  selected: {
    backgroundColor: '#3976FF',
    experimental_backgroundImage:
      'linear-gradient(145deg, #6AC6FF, #3986FF 45%, #3657EE)',
    boxShadow: '0 1px 14px rgba(60,140,255,0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  pressed: { opacity: 0.7 },
  divider: { position: 'absolute', left: 0, width: 1, height: 24 },
});
