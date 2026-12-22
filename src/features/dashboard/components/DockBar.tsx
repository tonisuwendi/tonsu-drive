import { useMemo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';

const dockItems = [
  { id: 'home', label: 'Home', symbol: '⌂' },
  { id: 'maps', label: 'Maps', symbol: '⌖' },
  { id: 'media', label: 'Media', symbol: '♫' },
  { id: 'apps', label: 'Apps', symbol: '▦' },
  { id: 'settings', label: 'Settings', symbol: '⚙' },
] as const;

export function DockBar() {
  const { colors } = useTheme();

  const containerStyle = useMemo<ViewStyle>(
    () => ({
      backgroundColor: colors.surface,
      borderColor: colors.border,
    }),
    [colors],
  );

  return (
    <View style={[styles.container, containerStyle]}>
      {dockItems.map(item => (
        <View key={item.id} style={styles.item}>
          <AppText variant="heading" style={{ color: colors.accent }}>
            {item.symbol}
          </AppText>

          <AppText variant="caption">{item.label}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: radius.lg,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  item: {
    flex: 1,
    minHeight: touchTarget.comfortable,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xxs,
  },
});
