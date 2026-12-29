import { SystemBarsModal } from '../../components/ui/SystemBarsModal';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { accentOptions, resolveThemeColors } from '../../design-system/themes';
import { useTheme } from '../../design-system/ThemeProvider';
import { HeaderClock } from '../dashboard/components/HeaderClock';
import { HudIcon, type HudIconName } from '../dashboard/components/HudIcon';
import { dockIconSizes } from '../dashboard/personalization';
import { getVehicle, vehicles } from '../dashboard/scene/sceneArtwork';
import { useLauncherPreferences } from './LauncherPreferencesProvider';
import {
  clockFormats,
  showroomDelays,
  themeOptions,
  tripCompletionDelays,
} from './preferences';
import {
  SettingsAction,
  SettingsGroup,
  SettingsRow,
  SwitchRow,
  Options,
} from './SettingsControls';
import type { TripTab } from '../trip/TripComputerScreen';
import { tripComputer } from '../trip/trips';
import { DashboardSettings } from './DashboardSettings';
import { SystemSettings } from './SystemSettings';
import { GpsDiagnosticsScreen } from '../speed/GpsDiagnosticsScreen';
import type { StartupStatus } from '../dashboard/hooks/useStartupAnimation';
import type { SceneState } from '../dashboard/state/sceneMachine';
import type { MotionPolicy } from '../speed/motionPolicy';
import { useApplicationVersion } from './useLauncherSystem';

const MediaLibraryTest:
  | typeof import('../media-library/MediaLibraryTest').MediaLibraryTest
  | null = __DEV__
  ? require('../media-library/MediaLibraryTest').MediaLibraryTest
  : null;

const PlaybackTest:
  | typeof import('../playback/PlaybackTest').PlaybackTest
  | null = __DEV__ ? require('../playback/PlaybackTest').PlaybackTest : null;

const VideoPlaybackTest:
  | typeof import('../playback/VideoPlaybackTest').VideoPlaybackTest
  | null = __DEV__
  ? require('../playback/VideoPlaybackTest').VideoPlaybackTest
  : null;

const PerformanceScreen:
  | typeof import('../performance/PerformanceScreen').PerformanceScreen
  | null = __DEV__
  ? require('../performance/PerformanceScreen').PerformanceScreen
  : null;

const categories = [
  { id: 'vehicle', name: 'Vehicle', icon: 'car' },
  { id: 'dashboard', name: 'Dashboard', icon: 'apps' },
  { id: 'appearance', name: 'Appearance', icon: 'sun' },
  { id: 'startup', name: 'Startup & Driving', icon: 'drive' },
  { id: 'trip', name: 'Trip Computer', icon: 'location' },
  { id: 'system', name: 'System', icon: 'settings' },
  { id: 'about', name: 'About', icon: 'mark' },
] as const satisfies readonly { id: string; name: string; icon: HudIconName }[];

const themeChoices = themeOptions.map(value => ({
  value,
  label: value[0].toUpperCase() + value.slice(1),
}));
const clockChoices = clockFormats.map(value => ({ value, label: value }));
const delayChoices = showroomDelays.map(value => ({
  value,
  label:
    value === 30
      ? '30 seconds'
      : value === 60
      ? '1 minute'
      : `${value / 60} minutes`,
}));

function VehicleSettings() {
  const { mode, colors } = useTheme();
  const { height } = useWindowDimensions();
  const previewHeight = Math.min(365, Math.max(132, height - 240));
  const { preferences, setPreference } = useLauncherPreferences();
  const vehicle = getVehicle(preferences.vehicle);
  return (
    <View style={styles.vehicle}>
      <View
        style={[
          styles.vehicleFrame,
          {
            height: previewHeight,
            maxWidth: (previewHeight * 16) / 9,
            backgroundColor: colors.canvasBase,
          },
        ]}
      >
        <Image
          accessibilityLabel={`${vehicle.name} in the showroom`}
          accessible
          fadeDuration={0}
          resizeMode="contain"
          source={vehicle.showroom[mode]}
          style={styles.vehicleImage}
        />
      </View>
      <Options
        label="Vehicle skin"
        options={vehicles.map(skin => ({ value: skin.id, label: skin.name }))}
        value={preferences.vehicle}
        onChange={value => setPreference('vehicle', value)}
      />
    </View>
  );
}

function AppearanceSettings() {
  const { mode } = useTheme();
  const { preferences, setPreference } = useLauncherPreferences();
  return (
    <SettingsGroup>
      <Options
        label="Theme"
        options={themeChoices}
        value={preferences.theme}
        onChange={value => setPreference('theme', value)}
      />
      <Options
        label="Clock format"
        options={clockChoices}
        value={preferences.clockFormat}
        onChange={value => setPreference('clockFormat', value)}
      />
      <Options
        label="Accent color"
        value={preferences.accentColor}
        options={accentOptions.map(option => ({
          ...option,
          swatch: resolveThemeColors(mode, option.value).accent,
        }))}
        onChange={value => setPreference('accentColor', value)}
      />
      <Options
        label="Dock icon size"
        options={dockIconSizes}
        value={preferences.dockIconSize}
        onChange={value => setPreference('dockIconSize', value)}
      />
      <Options
        label="Application labels"
        options={[
          { value: 'show', label: 'Show' },
          { value: 'hide', label: 'Hide' },
        ]}
        value={preferences.dockLabelsVisible ? 'show' : 'hide'}
        onChange={value => setPreference('dockLabelsVisible', value === 'show')}
      />
      <SwitchRow
        label="Show App Pairs shortcut"
        detail="Quick access to saved App Pairs from the dock."
        value={preferences.showAppPairsDockShortcut}
        onChange={value => setPreference('showAppPairsDockShortcut', value)}
      />
    </SettingsGroup>
  );
}

const completionChoices = tripCompletionDelays.map(value => ({
  value,
  label: `${value} minutes`,
}));

async function enableTripNotifications() {
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  const result = await PermissionsAndroid.request(permission);
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)
    await Linking.openSettings();
}

function StartupSettings({
  onReplay,
  status,
}: {
  onReplay: () => void;
  status?: StartupStatus;
}) {
  const { preferences, setPreference } = useLauncherPreferences();
  return (
    <SettingsGroup>
      <SwitchRow
        label="Startup animation"
        detail="Plays once when the app starts a new session. Use Replay animation to watch it again."
        value={preferences.startupAnimation}
        onChange={value => setPreference('startupAnimation', value)}
      />
      <SwitchRow
        label="Force startup animation"
        detail="Play Tonsu startup animations even when Android Reduce Motion is enabled."
        value={preferences.forceStartupAnimation}
        onChange={value => setPreference('forceStartupAnimation', value)}
      />
      <SettingsRow title="Startup preview">
        <SettingsAction label="Replay animation" onPress={onReplay} />
      </SettingsRow>
      <SettingsRow
        title="Animation status"
        detail={`Reduce motion: ${
          status?.reducedMotion === null || status?.reducedMotion === undefined
            ? 'Checking'
            : status.reducedMotion
            ? preferences.forceStartupAnimation &&
              preferences.forceDashboardAnimations
              ? 'On — startup and dashboard overrides enabled'
              : preferences.forceStartupAnimation
              ? 'On — startup override enabled'
              : preferences.forceDashboardAnimations
              ? 'On — dashboard override enabled; replay skips startup'
              : 'On — replay skips the animation'
            : 'Off'
        } · Last: ${status?.trigger ?? 'none'} — ${
          status?.result ?? 'Not started'
        }`}
      />
      <SwitchRow
        label="Automatic driving mode"
        value={preferences.automaticDriving}
        onChange={value => setPreference('automaticDriving', value)}
      />
      <SwitchRow
        label="Force dashboard animations"
        detail="Play scene transitions and driving animations even when Android Reduce Motion is enabled."
        value={preferences.forceDashboardAnimations}
        onChange={value => setPreference('forceDashboardAnimations', value)}
      />
      <Options
        label="Return to showroom delay"
        options={delayChoices}
        value={preferences.showroomDelaySeconds}
        onChange={value => setPreference('showroomDelaySeconds', value)}
      />
    </SettingsGroup>
  );
}

function TripSettings({ onOpenTrip }: { onOpenTrip?: (tab: TripTab) => void }) {
  const { preferences, setPreference } = useLauncherPreferences();
  return (
    <SettingsGroup>
      {onOpenTrip && (
        <SettingsRow title="Trip Computer">
          <SettingsAction
            label="Current Trip"
            onPress={() => onOpenTrip('current')}
          />
          <SettingsAction
            label="Trip History"
            onPress={() => onOpenTrip('history')}
          />
        </SettingsRow>
      )}
      <SwitchRow
        label="Automatic trip recording"
        detail="Turning this off prevents new trips. An active trip continues until it finishes."
        value={preferences.automaticTripRecording}
        onChange={value => setPreference('automaticTripRecording', value)}
      />
      <Options
        label="Automatic trip completion delay"
        options={completionChoices}
        value={preferences.tripCompletionDelayMinutes}
        onChange={value => setPreference('tripCompletionDelayMinutes', value)}
      />
      {!!tripComputer &&
        Platform.OS === 'android' &&
        Number(Platform.Version) >= 33 && (
          <SettingsRow
            title="Trip notification"
            detail="See when Tonsu Drive is recording in the background."
          >
            <SettingsAction
              label="Allow notifications"
              onPress={() => enableTripNotifications().catch(() => {})}
            />
          </SettingsRow>
        )}
    </SettingsGroup>
  );
}

const repository = 'https://github.com/tonisuwendi/tonsu-drive';
function AboutSettings() {
  const version = useApplicationVersion();
  const [error, setError] = useState<string>();

  async function openLink(url: string) {
    setError(undefined);
    try {
      await Linking.openURL(url);
    } catch {
      setError('Unable to open the link.');
    }
  }

  return (
    <View style={styles.about}>
      <View style={styles.aboutCopy}>
        <AppText variant="heading">Tonsu Drive</AppText>
        <AppText muted>
          {version ? `Version ${version}` : 'Version unavailable'}
        </AppText>
        <AppText>Open-source Android launcher for in-car head units.</AppText>
      </View>
      <SettingsGroup>
        <SettingsRow title="Source code">
          <SettingsAction
            link
            label="Open GitHub repository"
            onPress={() => openLink(repository)}
          />
        </SettingsRow>
        <SettingsRow title="License" detail="MIT · Tonsu Drive contributors">
          <SettingsAction
            link
            label="Read license"
            onPress={() => openLink(`${repository}/blob/HEAD/LICENSE`)}
          />
        </SettingsRow>
      </SettingsGroup>
      {error && <AppText accessibilityRole="alert">{error}</AppText>}
    </View>
  );
}

export function SettingsScreen({
  onClose,
  onReplay,
  onRunSetup,
  onOpenTrip,
  onOpenMusic,
  driving = false,
  scene = { phase: 'showroom' },
  motionEvidence = null,
  startupStatus,
}: {
  onClose: () => void;
  onReplay: () => void;
  onRunSetup?: () => void;
  onOpenTrip?: (tab: TripTab) => void;
  onOpenMusic?: () => void;
  driving?: boolean;
  scene?: SceneState;
  motionEvidence?: ReturnType<MotionPolicy['update']> | null;
  startupStatus?: StartupStatus;
}) {
  const { colors } = useTheme();
  const { storageError, retrySave } = useLauncherPreferences();
  const { width, height } = useWindowDimensions();
  const compact = width < 1000 || height < 600;
  const [category, setCategory] = useState<(typeof categories)[number]>(
    categories[0],
  );
  const [systemTool, setSystemTool] = useState<
    'library' | 'playback' | 'videoPlayback' | 'performance' | 'gps'
  >();
  const tool =
    Platform.OS === 'android' && (systemTool === 'gps' || __DEV__)
      ? systemTool
      : undefined;
  const opacity = useRef(new Animated.Value(1)).current;
  const contentAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    let pending = true;
    const listener = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => {
        pending = false;
        setReducedMotion(enabled);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (pending) setReducedMotion(enabled);
      })
      .catch(() => {});
    return () => {
      pending = false;
      listener.remove();
      contentAnimation.current?.stop();
    };
  }, []);

  function select(next: typeof category) {
    if (category === next) return;
    setSystemTool(undefined);
    setCategory(next);
    contentAnimation.current?.stop();
    opacity.setValue(reducedMotion ? 1 : 0.55);
    if (reducedMotion) return;
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: 160,
      useNativeDriver: true,
      isInteraction: false,
    });
    contentAnimation.current = animation;
    animation.start();
  }

  return (
    <SystemBarsModal
      visible
      animationType={reducedMotion ? 'none' : 'fade'}
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={tool ? () => setSystemTool(undefined) : onClose}
    >
      <SafeAreaView
        style={[styles.screen, { backgroundColor: colors.canvasBase }]}
      >
        <View
          style={[
            styles.rail,
            {
              width: Math.max(150, Math.min(280, Math.round(width * 0.23))),
              padding: compact ? spacing.sm : spacing.lg,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <AppText
            variant="heading"
            accessibilityRole="header"
            style={styles.railHeading}
          >
            Settings
          </AppText>
          <ScrollView
            contentContainerStyle={styles.navigation}
            showsVerticalScrollIndicator={false}
          >
            {categories.map(item => {
              const selected = item === category;
              return (
                <Pressable
                  key={item.id}
                  accessibilityLabel={item.name}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => select(item)}
                  style={({ pressed }) => [
                    styles.navItem,
                    {
                      backgroundColor:
                        selected || pressed
                          ? colors.surfaceElevated
                          : 'transparent',
                    },
                  ]}
                >
                  {selected && (
                    <View
                      style={[
                        styles.selection,
                        { backgroundColor: colors.accent },
                      ]}
                    />
                  )}
                  <HudIcon
                    name={item.icon}
                    size={22}
                    color={selected ? colors.accent : colors.textSecondary}
                  />
                  <AppText
                    variant="label"
                    style={[
                      styles.navLabel,
                      { color: selected ? colors.accent : colors.textPrimary },
                    ]}
                  >
                    {item.name}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.back,
              pressed && { backgroundColor: colors.surfaceElevated },
            ]}
          >
            <HudIcon name="home" size={22} color={colors.accent} />
            <AppText variant="label">Dashboard</AppText>
          </Pressable>
        </View>

        <View
          style={[
            styles.main,
            { paddingHorizontal: compact ? spacing.md : spacing.xxl },
          ]}
        >
          <View style={[styles.header, compact && styles.compactHeader]}>
            <AppText
              variant={compact ? 'heading' : 'display'}
              accessibilityRole="header"
              style={styles.categoryTitle}
            >
              {tool === 'library'
                ? 'Media Library Test'
                : tool === 'playback'
                ? 'Audio Playback Test'
                : tool === 'videoPlayback'
                ? 'Video Playback Test'
                : tool === 'performance'
                ? 'Performance Diagnostics'
                : tool === 'gps'
                ? 'GPS Diagnostics'
                : category.name}
            </AppText>
            {tool ? (
              <SettingsAction
                label="Back to System"
                onPress={() => setSystemTool(undefined)}
              />
            ) : (
              <HeaderClock />
            )}
          </View>
          {storageError && (
            <SettingsRow
              title={
                storageError === 'save'
                  ? 'Unable to save preferences.'
                  : 'Unable to load saved preferences.'
              }
            >
              {storageError === 'save' && (
                <SettingsAction label="Retry save" onPress={retrySave} />
              )}
            </SettingsRow>
          )}
          <Animated.View style={[styles.main, { opacity }]}>
            {tool === 'library' && MediaLibraryTest ? (
              <MediaLibraryTest />
            ) : tool === 'playback' && PlaybackTest ? (
              <PlaybackTest />
            ) : tool === 'videoPlayback' && VideoPlaybackTest ? (
              <VideoPlaybackTest />
            ) : tool === 'performance' && PerformanceScreen ? (
              <PerformanceScreen />
            ) : tool === 'gps' ? (
              <GpsDiagnosticsScreen
                scene={scene}
                motionEvidence={motionEvidence}
              />
            ) : (
              <ScrollView
                key={category.id}
                contentContainerStyle={styles.content}
              >
                {category.id === 'vehicle' && <VehicleSettings />}
                {category.id === 'dashboard' && (
                  <DashboardSettings driving={driving} />
                )}
                {category.id === 'appearance' && <AppearanceSettings />}
                {category.id === 'startup' && (
                  <StartupSettings onReplay={onReplay} status={startupStatus} />
                )}
                {category.id === 'trip' && (
                  <TripSettings onOpenTrip={onOpenTrip} />
                )}
                {category.id === 'system' && (
                  <SystemSettings
                    onRunSetup={onRunSetup}
                    onOpenMusic={onOpenMusic}
                    onOpenMediaLibrary={() => setSystemTool('library')}
                    onOpenPlayback={() => setSystemTool('playback')}
                    onOpenVideoPlayback={() => setSystemTool('videoPlayback')}
                    onOpenPerformance={() => setSystemTool('performance')}
                    onOpenGpsDiagnostics={() => setSystemTool('gps')}
                  />
                )}
                {category.id === 'about' && <AboutSettings />}
              </ScrollView>
            )}
          </Animated.View>
        </View>
      </SafeAreaView>
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row' },
  rail: { gap: spacing.md },
  railHeading: { paddingHorizontal: spacing.sm, paddingTop: spacing.sm },
  navigation: { gap: spacing.xxs, paddingVertical: spacing.xs },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget.comfortable,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  navLabel: { flexShrink: 1, fontSize: 16 },
  selection: {
    position: 'absolute',
    width: 3,
    left: 0,
    top: 12,
    bottom: 12,
    borderRadius: 2,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget.comfortable,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
  },
  main: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
  },
  compactHeader: { paddingTop: spacing.md, paddingBottom: spacing.xs },
  categoryTitle: { flexShrink: 1 },
  content: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
    maxWidth: 900,
    width: '100%',
  },
  vehicle: { maxWidth: 720 },
  vehicleFrame: {
    width: '100%',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  vehicleImage: { width: '100%', height: '100%' },
  about: { gap: spacing.lg },
  aboutCopy: { gap: spacing.xs, paddingVertical: spacing.sm },
});
