import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { AppIcon } from '../../dock/AppIcon';
import { DockScreens, openApplication } from '../../dock/DockScreens';
import {
  availablePins,
  removeApp,
  systemShortcuts,
  type InstalledApp,
} from '../../dock/model';
import { useDock } from '../../dock/useDock';
import { GlassPanel } from './GlassPanel';
import { HudIcon } from './HudIcon';

export function DockBar({
  compact,
  ready,
}: {
  compact: boolean;
  ready: boolean;
}) {
  const { colors } = useTheme();
  const dock = useDock(ready);
  const [screen, setScreen] = useState<'apps' | 'settings' | null>(null);
  const apps = availablePins(dock.pins, dock.apps);
  const itemStyle = [styles.item, compact && styles.smallItem];
  function customize(app: InstalledApp) {
    Alert.alert(app.label, 'Customize dock', [
      {
        text: 'Remove from Dock',
        onPress: () => dock.update(pins => removeApp(pins, app.componentName)),
      },
      { text: 'Move', onPress: () => setScreen('settings') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }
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
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={apps.length > 6}
            style={[
              styles.scroll,
              { width: Math.min(apps.length, 6) * (compact ? 50 : 76) },
            ]}
            contentContainerStyle={styles.items}
          >
            {apps.map(app => (
              <Pressable
                key={app.componentName}
                accessibilityRole="button"
                accessibilityLabel={app.label}
                accessibilityHint="Long-press to remove or move"
                onPress={() => openApplication(app)}
                onLongPress={() => customize(app)}
                style={({ pressed }) => [
                  ...itemStyle,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon app={app} size={compact ? 38 : 46} />
              </Pressable>
            ))}
          </ScrollView>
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
              onPress={() => {
                dock.refresh();
                setScreen(item.id);
              }}
              style={({ pressed }) => [...itemStyle, pressed && styles.pressed]}
            >
              <HudIcon
                name={item.id}
                size={compact ? 25 : 29}
                color={colors.textPrimary}
              />
            </Pressable>
          ))}
        </View>
      </GlassPanel>
      <DockScreens screen={screen} close={() => setScreen(null)} dock={dock} />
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
  scroll: { flexGrow: 0, flexShrink: 1, maxWidth: 456 },
  items: { alignItems: 'center' },
  system: { flexDirection: 'row', flexShrink: 0, alignItems: 'center' },
  item: {
    width: 76,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallItem: { width: 50, height: 48 },
  divider: { borderLeftWidth: 1 },
  pressed: { opacity: 0.7 },
});
