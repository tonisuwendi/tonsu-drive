import {
  memo,
  useCallback,
  useMemo,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  AppState,
  BackHandler,
  DeviceEventEmitter,
  Pressable,
  StatusBar,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { AdaptivePanel } from '../components/AdaptivePanel';
import { DockBar } from '../components/DockBar';
import { GlassPanel } from '../components/GlassPanel';
import { HudIcon } from '../components/HudIcon';
import { ConnectedMediaPanel } from '../../media/ConnectedMediaPanel';
import { StartupOverlay } from '../components/StartupOverlay';
import { VehicleStage } from '../components/VehicleStage';
import { DrivingInformationPanel } from '../../driving/DrivingInformationPanel';
import { usePreviewDrivingInformation } from '../../driving/usePreviewDrivingInformation';
import { useGpsSpeed } from '../../speed/useGpsSpeed';
import { classifyMotion } from '../../speed/motionPolicy';
import { useAutomaticScene } from '../hooks/useAutomaticScene';
import { useClock } from '../hooks/useClock';
import { useDashboardWake } from '../hooks/useDashboardWake';
import { useWindowBarMode } from '../hooks/useWindowBars';
import {
  useActivityWindowId,
  useVisualVisibility,
} from '../hooks/useVisualVisibility';
import { useStartupAnimation, keyframes } from '../hooks/useStartupAnimation';
import { initialSceneState, sceneReducer } from '../state/sceneMachine';
import { SettingsScreen } from '../../settings/SettingsScreen';
import { useLauncherPreferences } from '../../settings/LauncherPreferencesProvider';
import { useVehicle } from '../../settings/useVehicle';
import { dashboardDevice } from '../native/dashboardDevice';
import { resolveRoadSpeedKmh } from '../scene/drivingMotion';
import { VehicleEmblem } from '../components/VehicleEmblem';
import {
  NativeShowroomLighting,
  NativeStartupVideo,
  NativeWakeHud,
} from '../native/dashboardViews';
import { cinematicEntrance } from '../scene/startupTiming';
import {
  resolveCinematicAsset,
  type CinematicHudGroup,
} from '../scene/vehicleProfile';

import { dashboardComposition } from '../personalization';
import {
  TripComputerScreen,
  type TripTab,
} from '../../trip/TripComputerScreen';
import { tripComputer } from '../../trip/trips';
import { TonsuMusicScreen, type MusicTab } from '../../music/TonsuMusicScreen';
import { TonsuVideoScreen } from '../../video/TonsuVideoScreen';
import { AppPairsPopup } from '../../app-pairs/AppPairsPopup';
import type { BuiltInAppId, InstalledApp } from '../../dock/model';
import type { VideoPlaybackRequest } from '../../playback/playback';

const previewTrackDuration = 251;
const ticks = Array.from({ length: 49 }, (_, i) => i);

const Clock = memo(function DashboardClock({
  compact,
  sceneProgress,
  narrow,
  visible,
}: {
  compact: boolean;
  narrow: boolean;
  visible: boolean;
  sceneProgress: Animated.Value;
}) {
  const clock = useClock(visible);
  const { colors } = useTheme();
  return (
    <Animated.View
      style={[
        styles.clock,
        compact && styles.smallClock,
        narrow && styles.narrowClock,
        {
          transform: [
            {
              scale: sceneProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [1, compact ? 0.83 : 0.65],
              }),
            },
          ],
        },
      ]}
    >
      <View style={styles.timeRow}>
        <AppText
          variant="display"
          style={[
            styles.time,
            compact && styles.smallTime,
            narrow && styles.narrowTime,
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
        <Animated.View
          style={[
            styles.scale,
            {
              opacity: sceneProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0],
              }),
            },
          ]}
          accessible={false}
        >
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
        </Animated.View>
      )}
      <Animated.View
        style={{
          transform: [
            {
              translateY: sceneProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, compact ? 0 : -25],
              }),
            },
          ],
        }}
      >
        <AppText
          style={[styles.date, compact && styles.smallDate]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {clock.date}
        </AppText>
      </Animated.View>
    </Animated.View>
  );
});

const DashboardVehicleStage = memo(VehicleStage);
const DashboardDock = memo(DockBar);
const DashboardMedia = memo(ConnectedMediaPanel);
const MusicScreen = memo(TonsuMusicScreen);
const VideoScreen = memo(TonsuVideoScreen);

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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tripTab, setTripTab] = useState<TripTab>();
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicInitialTab, setMusicInitialTab] = useState<MusicTab>();
  const [videoState, setVideoState] = useState<{
    open: boolean;
    player: boolean;
    autoSwitch: boolean;
    playbackRequest?: VideoPlaybackRequest;
  }>({ open: false, player: false, autoSwitch: false });
  const visualsVisible = useVisualVisibility();
  const windowId = useActivityWindowId();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [appPairsOpen, setAppPairsOpen] = useState(false);
  const [appPairsInitialApps, setAppPairsInitialApps] =
    useState<InstalledApp[]>();
  const covered = settingsOpen || !!tripTab || musicOpen || videoState.open;
  const dashboardVisible = visualsVisible && !covered && !drawerOpen;
  const cinematicAsset = resolveCinematicAsset(
    vehicle.startup,
    mode,
    preferences.vehicleLightingAnimations,
  );
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    let pending = true;
    const update = (enabled: boolean) => {
      pending = false;
      setReducedMotion(enabled);
    };
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      update,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (pending) update(enabled);
      })
      .catch(() => {});
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);
  const dashboardReducedMotion =
    reducedMotion && !preferences.forceDashboardAnimations;
  const {
    progress,
    isPlaying,
    skip,
    replay,
    startWake,
    cancelWake,
    setRecoveryAllowed,
    status: startupStatus,
    assetReady,
    showroomReady,
    assetUnready,
    assetFailed,
    cinematicRun,
    onStartupPlayback,
    interruptForMotion,
  } = useStartupAnimation(
    vehicle.startup,
    `${vehicle.id}:${mode}`,
    preferences.startupAnimation && startup !== 'skip',
    startup === 'replay',
    preferences.forceStartupAnimation,
    dashboardVisible && (!cinematicAsset || !appPairsOpen),
    cinematicAsset
      ? {
          asset: cinematicAsset,
          supported: Boolean(NativeStartupVideo),
          showroomLoop: Boolean(
            vehicle.showroomAmbience &&
              NativeShowroomLighting &&
              preferences.vehicleLightingAnimations &&
              !dashboardReducedMotion,
          ),
        }
      : undefined,
  );
  const cinematicPlaying = Boolean(cinematicAsset && isPlaying);
  const hudReady = !isPlaying || Boolean(cinematicRun);
  useWindowBarMode(
    isPlaying && startupStatus.trigger !== 'wake' ? 'startup' : 'normal',
  );
  const openTrip = useCallback((tab: TripTab) => {
    setSettingsOpen(false);
    setMusicOpen(false);
    setVideoState({ open: false, player: false, autoSwitch: false });
    setTripTab(tab);
  }, []);
  const closeTrip = useCallback(() => setTripTab(undefined), []);
  const openTonsuMusic = useCallback((initialTab?: MusicTab) => {
    if (dashboardDevice?.openMediaTask) {
      dashboardDevice.openMediaTask(
        'music',
        initialTab ?? null,
        false,
        false,
        null,
      );
      return;
    }
    setSettingsOpen(false);
    setTripTab(undefined);
    setVideoState({ open: false, player: false, autoSwitch: false });
    setMusicInitialTab(initialTab);
    setMusicOpen(true);
  }, []);
  const closeTonsuMusic = useCallback(() => {
    setMusicOpen(false);
    setMusicInitialTab(undefined);
  }, []);
  const openTonsuVideo = useCallback(
    (
      player = false,
      autoSwitch = false,
      playbackRequest?: VideoPlaybackRequest,
    ) => {
      if (dashboardDevice?.openMediaTask) {
        dashboardDevice.openMediaTask(
          'video',
          null,
          player,
          autoSwitch,
          playbackRequest?.currentEntryId ?? null,
        );
        return;
      }
      setSettingsOpen(false);
      setTripTab(undefined);
      setMusicOpen(false);
      setMusicInitialTab(undefined);
      setVideoState({ open: true, player, autoSwitch, playbackRequest });
    },
    [],
  );
  const closeTonsuVideo = useCallback(() => {
    setVideoState({ open: false, player: false, autoSwitch: false });
  }, []);
  const openAppPairs = useCallback((initialApps?: InstalledApp[]) => {
    setSettingsOpen(false);
    setTripTab(undefined);
    setMusicOpen(false);
    setMusicInitialTab(undefined);
    setVideoState({ open: false, player: false, autoSwitch: false });
    setDrawerOpen(false);
    if (initialApps && initialApps.length > 0) {
      setAppPairsInitialApps(initialApps);
    }
    setAppPairsOpen(true);
  }, []);
  const closeAppPairs = useCallback(() => setAppPairsOpen(false), []);
  useEffect(() => {
    const home = DeviceEventEmitter.addListener('TonsuLauncherHome', () => {
      if (cinematicPlaying) skip();
      setSettingsOpen(false);
      setTripTab(undefined);
      setMusicOpen(false);
      setMusicInitialTab(undefined);
      setVideoState({ open: false, player: false, autoSwitch: false });
      setDrawerOpen(false);
      setAppPairsOpen(false);
    });
    return () => home.remove();
  }, [cinematicPlaying, skip]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (covered || appPairsOpen) return false;
      if (cinematicPlaying) skip();
      if (drawerOpen) setDrawerOpen(false);
      return true;
    });
    return () => back.remove();
  }, [appPairsOpen, cinematicPlaying, covered, drawerOpen, skip]);
  const openWatchVideoFromMusic = useCallback(() => {
    openTonsuVideo(true, true);
  }, [openTonsuVideo]);
  const openDashboardVideo = useCallback(
    (request?: VideoPlaybackRequest) => openTonsuVideo(true, false, request),
    [openTonsuVideo],
  );
  const openMusicNowPlaying = useCallback(() => {
    openTonsuMusic('nowPlaying');
  }, [openTonsuMusic]);
  const openBuiltInApp = useCallback(
    (id: BuiltInAppId) => {
      switch (id) {
        case 'tonsu-music':
          openTonsuMusic();
          break;
        case 'tonsu-video':
          openTonsuVideo();
          break;
      }
    },
    [openTonsuMusic, openTonsuVideo],
  );
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [scene, dispatch] = useReducer(sceneReducer, initialSceneState);
  const [driveStartedAt, setDriveStartedAt] = useState<number>();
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
    speedWidth: defaultSpeedWidth,
    mediaWidth,
    featureMedia,
  } = dashboardComposition(layout, available, height);
  const short = height < 480;
  const showTrip = preferences.showTripOnDashboard && !!tripComputer;
  const speedWidth =
    short && showTrip
      ? Math.min(defaultSpeedWidth, Math.max(132, Math.round(height * 0.42)))
      : defaultSpeedWidth;
  const hudAt = vehicle.startup?.hudAt ?? 0;
  const cinematicTiming =
    vehicle.startup?.kind === 'cinematic' ? vehicle.startup.hud : undefined;
  const cinematicHud = useMemo(() => {
    if (!cinematicTiming) return undefined;
    return {
      clock: cinematicEntrance(progress, cinematicTiming.clock),
      header: cinematicEntrance(progress, cinematicTiming.header),
      left: cinematicEntrance(progress, cinematicTiming.left),
      media: cinematicEntrance(progress, cinematicTiming.media),
      dock: cinematicEntrance(progress, cinematicTiming.dock),
    };
  }, [cinematicTiming, progress]);
  function activate(group: CinematicHudGroup, start: number, offset: number) {
    if (!vehicle.startup) return undefined;
    if (cinematicHud) return cinematicHud[group];
    const scale = (vehicle.startup.duration - hudAt) / 900;
    const range = [start, start + 155, start + 340].map(
      time => hudAt + (time - hudAt) * scale,
    );
    return {
      opacity: keyframes(progress, range, [0, 0.76, 1]),
      transform: [
        { translateY: keyframes(progress, range, [offset, offset * 0.21, 0]) },
      ],
    };
  }

  const previewEnabled = __DEV__ && developmentMode;
  const previewActive = previewEnabled && driveStartedAt !== undefined;
  useEffect(() => {
    tripComputer?.configure(
      preferences.automaticTripRecording,
      preferences.tripCompletionDelayMinutes,
    );
  }, [
    preferences.automaticTripRecording,
    preferences.tripCompletionDelayMinutes,
  ]);
  const gps = useGpsSpeed(
    !!tripComputer ||
      Boolean(cinematicAsset) ||
      (isPlaying && startupStatus.trigger === 'wake') ||
      (!isPlaying && !previewActive),
  );
  const detectedDriving = Boolean(
    gps.sample && classifyMotion(gps.sample.kmh) === 'moving',
  );
  const recoveryAllowed =
    !covered &&
    !drawerOpen &&
    !appPairsOpen &&
    !detectedDriving &&
    scene.phase === 'showroom' &&
    !previewActive &&
    (startupStatus.trigger !== 'wake' ||
      (preferences.startupAnimation && preferences.startupAnimationOnWake));
  useLayoutEffect(
    () => setRecoveryAllowed(recoveryAllowed),
    [recoveryAllowed, setRecoveryAllowed],
  );
  useDashboardWake({
    recoveryUncovered: recoveryAllowed,
    uncovered:
      !covered &&
      !drawerOpen &&
      !appPairsOpen &&
      (!isPlaying || startupStatus.trigger === 'wake'),
    visible: dashboardVisible,
    enabled: preferences.startupAnimationOnWake,
    startupEnabled: preferences.startupAnimation,
    supported: Boolean(
      vehicle.startup &&
        (vehicle.startup.kind !== 'cinematic' ||
          (cinematicAsset && NativeStartupVideo)),
    ),
    detectedDriving,
    showroom: scene.phase === 'showroom' && !previewActive,
    startWake,
    cancelWake,
  });
  const motionBlocksStartup = Boolean(
    cinematicAsset && (scene.phase !== 'showroom' || detectedDriving),
  );
  useEffect(() => {
    if (motionBlocksStartup) interruptForMotion();
  }, [interruptForMotion, isPlaying, motionBlocksStartup]);
  const replayIntro = useCallback(() => {
    closeSettings();
    if (motionBlocksStartup) return;
    setDriveStartedAt(undefined);
    dispatch({ type: 'RESET_SCENE' });
    replay();
  }, [closeSettings, motionBlocksStartup, replay]);
  const motionEvidence = useAutomaticScene(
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
  const showroom = scene.phase === 'showroom' || scene.phase === 'returning';
  const sceneProgress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(sceneProgress, {
      toValue: showroom ? 0 : 1,
      duration: dashboardReducedMotion || !dashboardVisible ? 0 : 600,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [sceneProgress, showroom, dashboardReducedMotion, dashboardVisible]);
  const previewStart =
    previewEnabled && scene.phase !== 'showroom' ? driveStartedAt : undefined;
  const roadSpeedKmh = resolveRoadSpeedKmh(scene, gps.reading, previewStart);
  const showDrivingInformation =
    dashboardVisible &&
    !isPlaying &&
    scene.phase !== 'showroom' &&
    (preferences.showCompass ||
      preferences.showElevation ||
      preferences.showGpsStatus);
  const previewInformation = usePreviewDrivingInformation(
    showDrivingInformation ? previewStart : undefined,
  );
  const narrowHeader = available < 560;
  const stackDrivingInformation = available < 860;
  const compactInstrument =
    compact || minimal || featureMedia || available < 1220;

  useEffect(() => {
    if (!dashboardVisible || !previewEnabled || !mediaPreview.playing) return;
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
  }, [dashboardVisible, previewEnabled, mediaPreview.playing]);

  const mediaSession = useMemo(
    () =>
      previewEnabled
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
                  current.elapsed === previewTrackDuration
                    ? 0
                    : current.elapsed,
              })),
          }
        : undefined,
    [previewEnabled, mediaPreview],
  );
  const mediaBackdrop = useMemo(
    () =>
      !isPlaying &&
      scene.phase !== 'transitioning' &&
      scene.phase !== 'returning'
        ? {
            root,
            source: driving ? vehicle.driving[mode] : vehicle.showroom[mode],
          }
        : undefined,
    [driving, isPlaying, mode, scene.phase, vehicle],
  );

  const drivePreview = previewEnabled &&
    (!isPlaying || cinematicPlaying) &&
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
          available >= 840
            ? !cinematicHud && styles.previewWide
            : styles.previewInline,
          pressed && styles.pressed,
        ]}
      >
        <GlassPanel style={styles.previewChip}>
          <HudIcon name="drive" color={colors.accent} size={17} />
          <AppText variant="caption">Preview Drive</AppText>
        </GlassPanel>
      </Pressable>
    );

  const WakeHud =
    windowId !== undefined && NativeWakeHud ? NativeWakeHud : View;
  const wakeHudProps =
    windowId !== undefined && NativeWakeHud
      ? {
          windowId,
          artworkReady: showroomReady,
          wakePresenting:
            isPlaying &&
            startupStatus.trigger === 'wake' &&
            startupStatus.result === 'Playing',
        }
      : undefined;

  return (
    <View
      ref={root}
      collapsable={false}
      style={[styles.root, { backgroundColor: colors.canvasBase }]}
    >
      {Platform.OS !== 'android' && <StatusBar hidden={isPlaying} />}
      <DashboardVehicleStage
        vehicle={vehicle}
        scene={scene}
        introProgress={progress}
        revealing={isPlaying}
        visible={dashboardVisible}
        speedKmh={roadSpeedKmh}
        reducedMotion={reducedMotion}
        forceAnimations={preferences.forceDashboardAnimations}
        lightingAnimations={preferences.vehicleLightingAnimations}
        onTransitionComplete={onTransitionComplete}
        previewStart={previewStart}
        onStartupAssetReady={assetReady}
        onStartupAssetUnready={assetUnready}
        onStartupAssetError={assetFailed}
        cinematicRun={cinematicRun}
        wakePreparing={
          (startupStatus.trigger === 'wake' &&
            startupStatus.result === 'Preparing') ||
          startupStatus.result === 'Recovering' ||
          startupStatus.result === 'Interrupted'
        }
        wakeStartup={startupStatus.trigger === 'wake'}
        onStartupPlayback={onStartupPlayback}
      />
      <WakeHud
        {...wakeHudProps}
        pointerEvents={isPlaying || appPairsOpen ? 'none' : 'box-none'}
        importantForAccessibility={
          isPlaying || appPairsOpen ? 'no-hide-descendants' : 'auto'
        }
        style={[
          styles.hud,
          covered && styles.covered,
          {
            left: margin + insets.left,
            right: margin + insets.right,
            top: insets.top + (compact ? 12 : 32),
            bottom: insets.bottom + (compact ? 8 : 22),
          },
        ]}
      >
        <View style={styles.header}>
          <Animated.View style={activate('clock', hudAt, -12)}>
            <Clock
              compact={compact}
              narrow={narrowHeader}
              sceneProgress={sceneProgress}
              visible={dashboardVisible}
            />
          </Animated.View>
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.headerControls,
              compactInstrument && styles.compactHeaderControls,
              narrowHeader && styles.narrowHeaderControls,
              showDrivingInformation && [
                styles.drivingHeaderControls,
                compactInstrument && styles.compactDrivingHeaderControls,
                narrowHeader && styles.narrowDrivingHeaderControls,
              ],
              activate('header', hudAt + 100, -12),
            ]}
          >
            {showDrivingInformation && (
              <DrivingInformationPanel
                active={scene.phase !== 'returning'}
                sceneProgress={sceneProgress}
                information={
                  previewStart === undefined
                    ? gps.drivingInformation
                    : previewInformation
                }
                compact={compactInstrument}
                narrow={narrowHeader}
                stacked={stackDrivingInformation}
                reducedMotion={reducedMotion}
                preview={previewStart !== undefined}
                showCompass={preferences.showCompass}
                showElevation={preferences.showElevation}
                showGpsStatus={preferences.showGpsStatus}
                onResolveStatus={
                  previewStart === undefined ? gps.action : undefined
                }
                actionLabel={gps.actionLabel}
              />
            )}
            {available < 840 &&
              (cinematicHud && drivePreview ? (
                <Animated.View style={cinematicHud.dock}>
                  {drivePreview}
                </Animated.View>
              ) : (
                drivePreview
              ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change theme"
              onPress={toggleTheme}
              style={({ pressed }) => [
                styles.themeControl,
                compactInstrument && styles.compactThemeControl,
                pressed && styles.pressed,
              ]}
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
        {available >= 680 && scene.phase !== 'driving' && (
          <Animated.View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            style={[styles.showroomBrand, activate('header', hudAt + 100, -12)]}
          >
            <Animated.View
              style={[
                styles.showroomSignature,
                {
                  opacity: sceneProgress.interpolate({
                    inputRange: [0, 0.45],
                    outputRange: [1, 0],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            >
              <VehicleEmblem
                branding={vehicle.branding}
                size={compact ? 30 : 38}
              />
              <AppText variant="overline" style={styles.showroomWordmark}>
                {vehicle.branding.displayName}
              </AppText>
            </Animated.View>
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
            style={[{ width: speedWidth }, activate('left', hudAt + 250, 16)]}
          >
            <AdaptivePanel
              width={speedWidth}
              compact={compact}
              sceneProgress={sceneProgress}
              ready={hudReady}
              visible={dashboardVisible}
              phase={scene.phase}
              gps={gps}
              previewStart={previewStart}
              short={short}
              automaticTripRecording={preferences.automaticTripRecording}
              onOpenTrip={showTrip ? openTrip : undefined}
            />
          </Animated.View>
          {mediaWidth > 0 && (
            <Animated.View
              style={[
                { width: mediaWidth },
                activate('media', hudAt + 370, 16),
              ]}
            >
              <DashboardMedia
                compact={compact}
                featured={featureMedia}
                enabled={dashboardVisible && hudReady}
                preview={mediaSession}
                backdrop={mediaBackdrop}
                onOpenMusic={openTonsuMusic}
                onOpenMusicNowPlaying={openMusicNowPlaying}
                onOpenVideo={openDashboardVideo}
              />
            </Animated.View>
          )}
        </View>
        <Animated.View style={activate('dock', hudAt + 560, 24)}>
          <DashboardDock
            compact={compact}
            availableWidth={available - margin * 2}
            ready={hudReady}
            onDrawerVisibilityChange={setDrawerOpen}
            onOpenSettings={openSettings}
            onOpenBuiltIn={openBuiltInApp}
            onOpenAppPairs={openAppPairs}
          />
        </Animated.View>
        {available >= 840 &&
          (cinematicHud && drivePreview ? (
            <Animated.View style={[styles.previewWide, cinematicHud.dock]}>
              {drivePreview}
            </Animated.View>
          ) : (
            drivePreview
          ))}
      </WakeHud>
      {settingsOpen && (
        <SettingsScreen
          onClose={closeSettings}
          onReplay={replayIntro}
          startupStatus={startupStatus}
          onRunSetup={onRunSetup}
          onOpenTrip={tripComputer ? openTrip : undefined}
          onOpenMusic={() => openTonsuMusic()}
          driving={driving}
          scene={scene}
          motionEvidence={motionEvidence}
        />
      )}
      {tripTab && (
        <TripComputerScreen
          initialTab={tripTab}
          locationAction={gps.action}
          locationActionLabel={gps.actionLabel}
          previewStart={previewStart}
          onClose={closeTrip}
        />
      )}
      {musicOpen && (
        <MusicScreen
          initialTab={musicInitialTab}
          onClose={closeTonsuMusic}
          onWatchVideo={openWatchVideoFromMusic}
        />
      )}
      {videoState.open && (
        <VideoScreen
          initialPlayerOpen={videoState.player}
          autoSwitchToVideo={videoState.autoSwitch}
          playbackRequest={videoState.playbackRequest}
          onClose={closeTonsuVideo}
          onOpenMusicNowPlaying={openMusicNowPlaying}
        />
      )}
      <AppPairsPopup
        visible={appPairsOpen}
        onClose={closeAppPairs}
        initialApps={appPairsInitialApps}
      />
      <StartupOverlay
        key={vehicle.id}
        branding={vehicle.branding}
        transition={vehicle.startup}
        progress={progress}
        isPlaying={isPlaying}
        onTurnReady={() => assetReady('turn')}
        onAssetError={assetFailed}
      />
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
  covered: { display: 'none' },
  root: { flex: 1, overflow: 'hidden' },
  hud: { position: 'absolute', justifyContent: 'space-between' },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  showroomBrand: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  showroomSignature: { alignItems: 'center', gap: 3 },
  showroomWordmark: {
    letterSpacing: 4,
    fontSize: 12,
    fontWeight: '600',
    paddingLeft: 4,
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    flexShrink: 1,
  },
  compactHeaderControls: { paddingTop: 4 },
  narrowHeaderControls: { gap: 6 },
  drivingHeaderControls: { gap: 32 },
  compactDrivingHeaderControls: { gap: 22 },
  narrowDrivingHeaderControls: { gap: 10 },
  themeControl: { marginTop: 6, flexShrink: 0 },
  compactThemeControl: { marginTop: 2 },
  pressed: { opacity: 0.65 },
  theme: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
  },
  clock: { width: 244, transformOrigin: 'top left' },
  smallClock: { width: 180 },
  narrowClock: { width: 108 },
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
  narrowTime: { fontSize: 38, lineHeight: 56 },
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
  date: { fontSize: 21, fontWeight: '400', letterSpacing: 0.25 },
  smallDate: { fontSize: 17, lineHeight: 22 },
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
  previewInline: { marginTop: 2 },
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
