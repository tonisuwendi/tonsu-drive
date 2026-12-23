import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { GlassPanel } from './GlassPanel';
import { HudIcon } from './HudIcon';

const items = ['home', 'maps', 'media', 'youtube', 'apps', 'settings'] as const;

export function DockBar({ compact }: { compact: boolean }) {
  const { colors } = useTheme();
  return (
    <GlassPanel
      style={[
        styles.dock,
        compact && styles.compact,
        { backgroundColor: colors.dockSurface },
      ]}
    >
      {items.map(name => {
        const active = name === 'home';
        return (
          <View
            key={name}
            accessible
            accessibilityLabel={name}
            style={[styles.item, compact && styles.smallItem]}
          >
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
              <HudIcon
                name={name}
                size={compact ? 22 : 26}
                color={active ? '#FFFFFF' : colors.textPrimary}
              />
            </View>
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
    paddingHorizontal: 7,
    paddingVertical: 8,
  },
  compact: { paddingVertical: 3, paddingHorizontal: 3 },
  item: {
    width: 72,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallItem: { width: 48, height: 48 },
  icon: {
    height: 54,
    width: 54,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIcon: { width: 44, height: 44 },
  selected: {
    backgroundColor: '#3976FF',
    experimental_backgroundImage:
      'linear-gradient(145deg, #6AC6FF, #3986FF 45%, #3657EE)',
    boxShadow: '0 1px 14px rgba(60,140,255,0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  divider: { position: 'absolute', left: 0, width: 1, height: 24 },
});
