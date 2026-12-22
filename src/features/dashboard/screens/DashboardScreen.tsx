import { useMemo } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '../../../components/ui/AppText';
import { InfoCard } from '../../../components/ui/InfoCard';
import { useTheme } from '../../../design-system/ThemeProvider';
import { spacing, touchTarget } from '../../../design-system/tokens';
import type { ThemeColors } from '../../../design-system/themes';

import { DockBar } from '../components/DockBar';
import { VehicleStage } from '../components/VehicleStage';

export function DashboardScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors, mode, toggleTheme } = useTheme();

  const isWide = width >= 900;
  const styles = useMemo(() => createStyles(colors, isWide), [colors, isWide]);

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: Math.max(insets.top, spacing.sm),
          paddingBottom: Math.max(insets.bottom, spacing.sm),
          paddingLeft: Math.max(insets.left, spacing.lg),
          paddingRight: Math.max(insets.right, spacing.lg),
        },
      ]}
    >
      <StatusBar
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
      />

      <View style={styles.header}>
        <View>
          <AppText variant="heading">TONSU DRIVE</AppText>
          <AppText variant="caption" muted>
            Automotive dashboard preview
          </AppText>
        </View>

        <AppText
          variant="label"
          accessibilityRole="button"
          accessibilityLabel="Change theme"
          onPress={toggleTheme}
          style={[styles.themeToggle, { color: colors.accent }]}
        >
          {mode === 'dark' ? 'Light mode' : 'Dark mode'}
        </AppText>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.dashboard}>
          <View style={styles.leftRail}>
            <InfoCard title="SYSTEM" subtitle="Tonsu Drive">
              <AppText variant="caption" muted>
                Launcher interface preview
              </AppText>
            </InfoCard>

            <InfoCard title="CONNECTIVITY" subtitle="Device status">
              <AppText variant="caption" muted>
                Native data not connected
              </AppText>
            </InfoCard>
          </View>

          <View style={styles.stage}>
            <VehicleStage />
          </View>

          <View style={styles.rightRail}>
            <InfoCard title="MEDIA" subtitle="Now Playing">
              <AppText variant="caption" muted>
                Media integration pending
              </AppText>
            </InfoCard>

            <InfoCard title="NAVIGATION" subtitle="Maps">
              <AppText variant="caption" muted>
                Shortcut integration pending
              </AppText>
            </InfoCard>
          </View>
        </View>

        <View style={styles.dock}>
          <DockBar />
        </View>

        <View style={styles.footer}>
          <AppText variant="caption" muted>
            PHASE 2.3 · VEHICLE SCENE PREVIEW
          </AppText>

          <AppText variant="caption" muted>
            TONSU DRIVE / DESIGN SYSTEM
          </AppText>
        </View>
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, isWide: boolean) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.md,
      paddingBottom: spacing.sm,
    },
    themeToggle: {
      minHeight: touchTarget.minimum,
      textAlignVertical: 'center',
      paddingHorizontal: spacing.md,
    },
    scroll: {
      flex: 1,
    },
    content: {
      flexGrow: 1,
      maxWidth: 1500,
      width: '100%',
      alignSelf: 'center',
      paddingBottom: spacing.sm,
    },
    dashboard: {
      flexDirection: isWide ? 'row' : 'column',
      alignItems: 'stretch',
      gap: spacing.sm,
      flexGrow: 1,
    },
    leftRail: {
      flex: isWide ? 22 : undefined,
      flexDirection: isWide ? 'column' : 'row',
      flexWrap: isWide ? 'nowrap' : 'wrap',
      gap: spacing.sm,
    },
    stage: {
      flex: isWide ? 56 : undefined,
      minWidth: 0,
      minHeight: 340,
    },
    rightRail: {
      flex: isWide ? 22 : undefined,
      flexDirection: isWide ? 'column' : 'row',
      flexWrap: isWide ? 'nowrap' : 'wrap',
      gap: spacing.sm,
    },
    dock: {
      marginTop: spacing.sm,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
  });
}
