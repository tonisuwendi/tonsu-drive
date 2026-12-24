import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  Animated,
  AppState,
  Pressable,
  StatusBar,
  StyleSheet,
  ToastAndroid,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { themes } from '../../../design-system/themes';
import { AdaptivePanel } from '../components/AdaptivePanel';
import { DockBar } from '../components/DockBar';
import { GlassPanel } from '../components/GlassPanel';
import { HudIcon } from '../components/HudIcon';
import { ConnectedMediaPanel } from '../../media/ConnectedMediaPanel';
import { StartupOverlay } from '../components/StartupOverlay';
import { VehicleStage } from '../components/VehicleStage';
import { useGpsSpeed } from '../../speed/useGpsSpeed';
import { useAutomaticScene } from '../hooks/useAutomaticScene';
import { useClock } from '../hooks/useClock';
import { useStartupAnimation, keyframes } from '../hooks/useStartupAnimation';
import { initialSceneState, sceneReducer } from '../state/sceneMachine';
import { SettingsScreen } from '../../settings/SettingsScreen';
import { useLauncherPreferences } from '../../settings/LauncherPreferencesProvider';
import { useVehicle } from '../../settings/useVehicle';
import { hudAt } from '../scene/startupTiming';
import { dashboardDevice } from '../native/dashboardDevice';

import { dashboardComposition } from '../personalization';

const previewTrackDuration = 251;
const ticks = Array.from({ length: 49 }, (_, i) => i);

async function openMusic() {
  const device = dashboardDevice;
  if (!device) return;
  const shortcut = await device.getShortcut(null).catch(() => null);
  const opened =
    shortcut &&
    (await device.launchShortcut(shortcut.packageName).catch(() => false));
  if (!opened)
    ToastAndroid.show('Music app is unavailable', ToastAndroid.SHORT);
}

function Clock({ compact }: { compact: boolean }) {
  const clock = useClock();
  const { colors } = useTheme();
  return (
    <View style={[styles.clock, compact && styles.smallClock]}>
      <View style={styles.timeRow}>
        <AppText
          variant="display"
          style={[
            styles.time,
            compact && styles.smallTime,
            clock.period && styles.timeWithPeriod,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          allowFontScaling={false}
        >
          {clock.time}
        </AppText>
        {clock.period && (
          <AppText style={styles.period} variant="label">
            {clock.period}
          </AppText>
        )}
      </View>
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
                boxShadow: `0 0 8px ${colors.accent}`,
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

export function DashboardScreen({
  developmentMode = false,
  onRunSetup,
  startup = 'normal',
}: {
  developmentMode?: boolean;
  onRunSetup?: () => void;
  startup?: 'normal' | 'skip' | 'replay';
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors, mode, toggleTheme } = useTheme();
  const { preferences } = useLauncherPreferences();
  const vehicle = useVehicle();
  const { progress, isPlaying, skip, replay } = useStartupAnimation(
    preferences.startupAnimation && startup !== 'skip',
    startup === 'replay',
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [scene, dispatch] = useReducer(sceneReducer, initialSceneState);
  const [driveStartedAt, setDriveStartedAt] = useState<number>();
  const replayIntro = useCallback(() => {
    closeSettings();
    setDriveStartedAt(undefined);
    dispatch({ type: 'RESET_SCENE' });
    replay();
  }, [closeSettings, replay]);
  const root = useRef<ComponentRef<typeof View>>(null);
  const [mediaPreview, setMediaPreview] = useState({
    playing: false,
    elapsed: 72,
  });
  const onTransitionComplete = useCallback(() => {
    dispatch({ type: 'TRANSITION_COMPLETED' });
  }, []);
  const available = width - insets.left - insets.right;
  const layout = preferences.dashboardLayout;
  const minimal = layout === 'minimal';
  const {
    compact,
    margin,
    speedWidth,
    mediaWidth,
    featureMedia,
    showDeviceStatus,
  } = dashboardComposition(layout, available, height);
  const condensedHeader = compact || layout !== 'signature';
  const short = height < 480;
  function activate(start: number, offset: number) {
    const range = [start, start + 155, start + 340];
    return {
      opacity: keyframes(progress, range, [0, 0.76, 1]),
      transform: [
        { translateY: keyframes(progress, range, [offset, offset * 0.21, 0]) },
      ],
    };
  }

  const previewEnabled = __DEV__ && developmentMode;
  const previewActive = previewEnabled && driveStartedAt !== undefined;
  const gps = useGpsSpeed(!isPlaying && !previewActive);
  useAutomaticScene(
    preferences.automaticDriving && !isPlaying && !previewActive,
    gps.sample,
    scene,
    dispatch,
    preferences.showroomDelaySeconds * 1000,
  );
  useEffect(() => {
    if (
      !preferences.automaticDriving &&
      !previewActive &&
      (scene.phase === 'driving' || scene.phase === 'transitioning')
    ) {
      dispatch({ type: 'DISABLE_AUTOMATIC_DRIVING' });
    }
  }, [preferences.automaticDriving, previewActive, scene.phase]);
  const driving = scene.phase === 'driving' || scene.phase === 'returning';
  const previewStart =
    previewEnabled && scene.phase !== 'showroom' ? driveStartedAt : undefined;

  useEffect(() => {
    if (!previewEnabled || !mediaPreview.playing) return;
    const timer = setInterval(() => {
      if (
        AppState.currentState === 'background' ||
        AppState.currentState === 'inactive'
      )
        return;
      setMediaPreview(current => {
        const elapsed = Math.min(current.elapsed + 1, previewTrackDuration);
        return { elapsed, playing: elapsed < previewTrackDuration };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [previewEnabled, mediaPreview.playing]);

  const mediaSession = previewEnabled
    ? {
        title: 'Die With A Smile',
        artist: 'Lady Gaga, Bruno Mars',
        artworkUri:
          'https://i.scdn.co/image/ab67616d0000b27382ea2e9e1858aa012c57cd45',
        playing: mediaPreview.playing,
        elapsedSeconds: mediaPreview.elapsed,
        durationSeconds: previewTrackDuration,
        preview: true,
        togglePlayback: () =>
          setMediaPreview(current => ({
            playing: !current.playing,
            elapsed:
              current.elapsed === previewTrackDuration ? 0 : current.elapsed,
          })),
      }
    : undefined;
  const mediaBackdrop =
    !isPlaying && scene.phase !== 'transitioning' && scene.phase !== 'returning'
      ? {
          root,
          source: driving ? vehicle.driving[mode] : vehicle.showroom[mode],
        }
      : undefined;

  const drivePreview = previewEnabled &&
    !isPlaying &&
    scene.phase === 'showroom' && (
      <Pressable
        testID="start-driving-preview"
        accessibilityRole="button"
        accessibilityLabel="Start driving preview"
        onPress={() => {
          setDriveStartedAt(Date.now());
          dispatch({ type: 'START_DRIVING' });
        }}
        style={({ pressed }) => [
          styles.preview,
          available >= 840 && styles.previewWide,
          pressed && styles.pressed,
        ]}
      >
        <GlassPanel style={styles.previewChip}>
          <HudIcon name="drive" color={colors.accent} size={17} />
          <AppText variant="caption">Preview Drive</AppText>
        </GlassPanel>
      </Pressable>
    );

  return (
    <View
      ref={root}
      collapsable={false}
      style={[styles.root, { backgroundColor: colors.canvasBase }]}
    >
      <StatusBar hidden />
      <VehicleStage
        scene={scene}
        introProgress={progress}
        revealing={isPlaying}
        onTransitionComplete={onTransitionComplete}
        previewStart={previewStart}
      />
      <Animated.View
        pointerEvents={isPlaying ? 'none' : 'box-none'}
        importantForAccessibility={isPlaying ? 'no-hide-descendants' : 'auto'}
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
            <Clock compact={condensedHeader} />
          </Animated.View>
          <Animated.View style={[styles.actions, activate(hudAt + 100, -12)]}>
            {!condensedHeader && (
              <GlassPanel style={styles.navigation}>
                <HudIcon name="navigate" color={colors.accent} size={22} />
                <AppText style={styles.maps}>Google Maps</AppText>
              </GlassPanel>
            )}
            {available < 840 && drivePreview}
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
        {!minimal && available >= 680 && (
          <Animated.View
            style={[styles.brandPosition, activate(hudAt + 100, -12)]}
            pointerEvents="box-none"
          >
            <View style={styles.brand}>
              <HudIcon
                name="mark"
                color={themes[mode].accent}
                size={compact ? 30 : 38}
              />
              <AppText variant="overline" style={styles.wordmark}>
                TONSU DRIVE
              </AppText>
            </View>
          </Animated.View>
        )}
        <View
          pointerEvents="box-none"
          style={[
            styles.panels,
            minimal && styles.minimalPanels,
            short && styles.shortPanels,
          ]}
        >
          <Animated.View
            style={[{ width: speedWidth }, activate(hudAt + 250, 16)]}
          >
            <AdaptivePanel
              width={speedWidth}
              compact={compact}
              showDeviceStatus={showDeviceStatus}
              ready={!isPlaying}
              phase={scene.phase}
              gps={gps}
              previewStart={previewStart}
            />
          </Animated.View>
          {mediaWidth > 0 && (
            <Animated.View
              style={[{ width: mediaWidth }, activate(hudAt + 370, 16)]}
            >
              <ConnectedMediaPanel
                compact={compact}
                featured={featureMedia}
                enabled={!isPlaying}
                preview={mediaSession}
                backdrop={mediaBackdrop}
                onOpenMusic={dashboardDevice ? openMusic : undefined}
              />
            </Animated.View>
          )}
        </View>
        <Animated.View style={activate(hudAt + 560, 24)}>
          <DockBar
            compact={compact}
            availableWidth={available - margin * 2}
            ready={!isPlaying}
            onOpenSettings={openSettings}
          />
        </Animated.View>
        {available >= 840 && drivePreview}
      </Animated.View>
      {settingsOpen && (
        <SettingsScreen
          onClose={closeSettings}
          onReplay={replayIntro}
          onRunSetup={onRunSetup}
          driving={driving}
        />
      )}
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
  timeRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  timeWithPeriod: { flexShrink: 1 },
  period: { flexShrink: 0 },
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
  minimalPanels: { top: '47%', bottom: '20%' },
  shortPanels: { top: 105, bottom: 98 },
  preview: {
    minHeight: 48,
    justifyContent: 'center',
  },
  previewWide: { position: 'absolute', left: 0, bottom: 0 },
  previewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    minHeight: 34,
    gap: 6,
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
