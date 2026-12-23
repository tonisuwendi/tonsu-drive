import { useMemo } from 'react';
import {
  Animated,
  Pressable,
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
import { useStartupAnimation } from '../hooks/useStartupAnimation';

export function DashboardScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const { colors, mode, toggleTheme } = useTheme();
  const { progress, isPlaying, skip } = useStartupAnimation();

  const isWide = width >= 900;

  const styles = useMemo(() => createStyles(colors, isWide), [colors, isWide]);

  const headerOpacity = progress.interpolate({
    inputRange: [0, 0.5, 0.77],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  const leftOpacity = progress.interpolate({
    inputRange: [0, 0.56, 0.83],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  const rightOpacity = progress.interpolate({
    inputRange: [0, 0.63, 0.88],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  const dockOpacity = progress.interpolate({
    inputRange: [0, 0.78, 1],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  const leftTranslateX = progress.interpolate({
    inputRange: [0, 0.56, 0.83],
    outputRange: [-36, -36, 0],
    extrapolate: 'clamp',
  });

  const rightTranslateX = progress.interpolate({
    inputRange: [0, 0.63, 0.88],
    outputRange: [36, 36, 0],
    extrapolate: 'clamp',
  });

  const dockTranslateY = progress.interpolate({
    inputRange: [0, 0.78, 1],
    outputRange: [32, 32, 0],
    extrapolate: 'clamp',
  });

  const blackoutOpacity = progress.interpolate({
    inputRange: [0, 0.12, 0.28],
    outputRange: [1, 0.85, 0],
    extrapolate: 'clamp',
  });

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

      <Animated.View style={[styles.header, { opacity: headerOpacity }]}>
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
      </Animated.View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.dashboard}>
          <Animated.View
            style={[
              styles.leftRail,
              {
                opacity: leftOpacity,
                transform: [{ translateX: leftTranslateX }],
              },
            ]}
          >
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
          </Animated.View>

          <View style={styles.stage}>
            <VehicleStage introProgress={progress} />
          </View>

          <Animated.View
            style={[
              styles.rightRail,
              {
                opacity: rightOpacity,
                transform: [{ translateX: rightTranslateX }],
              },
            ]}
          >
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
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.dock,
            {
              opacity: dockOpacity,
              transform: [{ translateY: dockTranslateY }],
            },
          ]}
        >
          <DockBar />
        </Animated.View>

        <Animated.View style={[styles.footer, { opacity: dockOpacity }]}>
          <AppText variant="caption" muted>
            PHASE 2.12A · SCENE STATE FOUNDATION
          </AppText>

          <AppText variant="caption" muted>
            TONSU DRIVE / DESIGN SYSTEM
          </AppText>
        </Animated.View>
      </ScrollView>

      {/* Temporary full-screen blackout effect. */}
      <Animated.View
        pointerEvents={isPlaying ? 'auto' : 'none'}
        style={[styles.blackout, { opacity: blackoutOpacity }]}
      />

      {isPlaying ? (
        <Pressable
          testID="skip-startup"
          accessibilityRole="button"
          accessibilityLabel="Skip startup animation"
          onPress={skip}
          style={[
            styles.skipButton,
            {
              top: Math.max(insets.top, spacing.sm) + spacing.sm,
            },
          ]}
        >
          <AppText variant="label" style={styles.skipText}>
            Skip intro
          </AppText>
        </Pressable>
      ) : null}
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

    blackout: {
      ...StyleSheet.absoluteFill,
      backgroundColor: '#03070E',
    },

    skipButton: {
      position: 'absolute',
      right: spacing.lg,
      minHeight: touchTarget.minimum,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: 999,
      backgroundColor: 'rgba(95, 152, 210, 0.26)',
      borderWidth: 1,
      borderColor: 'rgba(160, 205, 255, 0.4)',
    },

    skipText: {
      color: '#EAF4FF',
    },
  });
}
