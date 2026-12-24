import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { DockStrip } from '../../dock/DockStrip';
import { DockScreens, openApplication } from '../../dock/DockScreens';
import { availablePins, systemShortcuts } from '../../dock/model';
import { useDock } from '../../dock/useDock';
import { GlassPanel } from './GlassPanel';
import { HudIcon } from './HudIcon';

export function DockBar({
  compact,
  ready,
  onOpenSettings,
}: {
  compact: boolean;
  ready: boolean;
  onOpenSettings: () => void;
}) {
  const { colors } = useTheme();
  const dock = useDock(ready);
  const [screen, setScreen] = useState<'apps' | null>(null);
  const apps = availablePins(dock.pins, dock.apps);
  const itemStyle = [styles.item, compact && styles.smallItem];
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
            launch={openApplication}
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
