import { useCallback, useReducer } from 'react';
import {
  Animated,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { DockBar } from '../components/DockBar';
import { GlassPanel } from '../components/GlassPanel';
import { HudIcon } from '../components/HudIcon';
import { MediaPanel, SceneControls } from '../components/SceneControls';
import { StartupOverlay } from '../components/StartupOverlay';
import { VehicleStage } from '../components/VehicleStage';
import { useClock } from '../hooks/useClock';
import { useStartupAnimation, keyframes } from '../hooks/useStartupAnimation';
import { initialSceneState, sceneReducer } from '../state/sceneMachine';
import { hudAt } from '../scene/startupTiming';

const ticks = Array.from({ length: 49 }, (_, i) => i);

function Clock({ compact }: { compact: boolean }) {
  const clock = useClock();
  const { colors } = useTheme();
  return (
    <View style={[styles.clock, compact && styles.smallClock]}>
      <AppText
        variant="display"
        style={[styles.time, compact && styles.smallTime]}
        numberOfLines={1}
        allowFontScaling={false}
      >
        {clock.time}
      </AppText>
      {!compact && (
        <View style={styles.scale} accessible={false}>
          {ticks.map(i => (
            <View
              key={i}
              style={[
                styles.tick,
                i % 6 === 0 && styles.majorTick,
                {
                  backgroundColor:
                    i / 48 <= clock.dayProgress
                      ? colors.accent
                      : colors.textMuted,
                },
              ]}
            />
          ))}
          <View
            style={[
              styles.indicator,
              {
                left: `${clock.dayProgress * 100}%`,
                backgroundColor: colors.accent,
              },
            ]}
          />
        </View>
      )}
      <AppText
        style={[styles.date, compact && styles.smallDate]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {clock.date}
      </AppText>
    </View>
  );
}

export function DashboardScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors, mode, toggleTheme } = useTheme();
  const { progress, isPlaying, skip, replay } = useStartupAnimation();
  const [scene, dispatch] = useReducer(sceneReducer, initialSceneState);
  const onTransitionComplete = useCallback(
    () => dispatch({ type: 'TRANSITION_COMPLETED' }),
    [],
  );
  const available = width - insets.left - insets.right;
  const compact = available < 1050 || height < 540 || available / height < 1.48;
  const margin = compact ? 16 : Math.round(available * 0.038);
  // Allow for the horizontal crop of 16:9 art on taller head units.
  const panelWidth = compact
    ? Math.round(available * (available / height < 1.48 ? 0.2 : 0.234))
    : Math.min(264, Math.max(244, Math.round(available * 0.21)));
  function activate(start: number, offset: number) {
    const range = [start, start + 155, start + 340];
    return {
      opacity: keyframes(progress, range, [0, 0.76, 1]),
      transform: [
        { translateY: keyframes(progress, range, [offset, offset * 0.21, 0]) },
      ],
    };
  }

  function changeMotion() {
    if (scene.phase === 'showroom') dispatch({ type: 'START_DRIVING' });
    if (scene.phase === 'driving')
      dispatch({
        type: scene.motion === 'moving' ? 'STOP_MOTION' : 'RESUME_MOTION',
      });
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.canvasBase }]}>
      <StatusBar hidden />
      <VehicleStage
        scene={scene}
        introProgress={progress}
        revealing={isPlaying}
        onTransitionComplete={onTransitionComplete}
      />
      <Animated.View
        importantForAccessibility={isPlaying ? 'no-hide-descendants' : 'auto'}
        pointerEvents={isPlaying ? 'none' : 'auto'}
        style={[
          styles.hud,
          {
            left: margin + insets.left,
            right: margin + insets.right,
            top: insets.top + (compact ? 12 : 32),
            bottom: insets.bottom + (compact ? 8 : 22),
          },
        ]}
      >
        <View style={styles.top}>
          <Animated.View style={activate(hudAt, -12)}>
            <Clock compact={compact} />
          </Animated.View>
          <Animated.View style={[styles.actions, activate(hudAt + 100, -12)]}>
            {!compact && (
              <GlassPanel style={styles.navigation}>
                <HudIcon name="navigate" color={colors.accent} size={22} />
                <AppText style={styles.maps}>Google Maps</AppText>
              </GlassPanel>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change theme"
              onPress={toggleTheme}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <GlassPanel style={styles.theme}>
                <HudIcon
                  name={mode === 'dark' ? 'moon' : 'sun'}
                  color={colors.textPrimary}
                  size={24}
                />
              </GlassPanel>
            </Pressable>
          </Animated.View>
        </View>
        {available >= 680 && (
          <Animated.View
            style={[styles.brandPosition, activate(hudAt + 100, -12)]}
            pointerEvents="box-none"
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Replay startup intro"
              disabled={scene.phase !== 'showroom' || isPlaying}
              onPress={replay}
              style={({ pressed }) => [styles.brand, pressed && styles.pressed]}
            >
              <HudIcon
                name="mark"
                color={colors.accent}
                size={compact ? 30 : 38}
              />
              <AppText variant="overline" style={styles.wordmark}>
                TONSU DRIVE
              </AppText>
            </Pressable>
          </Animated.View>
        )}
        <View style={styles.panels}>
          <Animated.View
            style={[
              { width: Math.max(panelWidth, 140) },
              activate(hudAt + 250, 16),
            ]}
          >
            <SceneControls
              compact={compact}
              scene={scene}
              onPress={changeMotion}
            />
          </Animated.View>
          {available >= 640 && (
            <Animated.View
              style={[{ width: panelWidth }, activate(hudAt + 370, 16)]}
            >
              <MediaPanel compact={compact} />
            </Animated.View>
          )}
        </View>
        <Animated.View style={activate(hudAt + 560, 24)}>
          <DockBar compact={compact} />
        </Animated.View>
      </Animated.View>
      <StartupOverlay progress={progress} isPlaying={isPlaying} />
      {isPlaying && (
        <Pressable
          testID="skip-startup"
          accessibilityRole="button"
          accessibilityLabel="Skip startup animation"
          onPress={skip}
          style={[
            styles.skip,
            {
              right: margin + insets.right,
              bottom: insets.bottom + (compact ? 10 : 32),
            },
          ]}
        >
          <AppText variant="label" style={styles.skipText}>
            Skip intro
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  hud: { position: 'absolute', justifyContent: 'space-between' },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 6,
  },
  brandPosition: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  brand: { alignItems: 'center', minHeight: 48, gap: 3 },
  wordmark: {
    letterSpacing: 4,
    fontSize: 12,
    fontWeight: '600',
    paddingLeft: 4,
  },
  pressed: { opacity: 0.65 },
  navigation: {
    height: 54,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 28,
  },
  maps: { fontWeight: '500' },
  theme: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
  },
  clock: { width: 244 },
  smallClock: { width: 180 },
  time: {
    fontSize: 94,
    lineHeight: 102,
    fontWeight: '200',
    letterSpacing: -3,
    marginLeft: -4,
    fontVariant: ['tabular-nums'],
  },
  smallTime: { fontSize: 54, lineHeight: 62, letterSpacing: -1.4 },
  scale: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 18,
    justifyContent: 'space-between',
    width: 218,
    marginTop: 4,
    marginBottom: 8,
  },
  tick: { width: 1, height: 5 },
  majorTick: { height: 10 },
  indicator: {
    position: 'absolute',
    width: 3,
    height: 16,
    borderRadius: 2,
    marginLeft: -1,
    boxShadow: '0 0 8px #419BFF',
  },
  date: { fontSize: 18, fontWeight: '400', letterSpacing: 0.25 },
  smallDate: { fontSize: 14, lineHeight: 18 },
  panels: {
    position: 'absolute',
    top: '36%',
    bottom: '25%',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skip: {
    position: 'absolute',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 26,
    backgroundColor: 'rgba(15,28,48,0.68)',
  },
  skipText: { color: '#F5F8FF' },
});
