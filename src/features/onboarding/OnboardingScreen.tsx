import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { useTheme } from '../../design-system/ThemeProvider';
import { HudIcon, type HudIconName } from '../dashboard/components/HudIcon';
import { getVehicle, vehicles } from '../dashboard/scene/sceneArtwork';
import { useLauncherPreferences } from '../settings/LauncherPreferencesProvider';
import { Options, SettingsAction } from '../settings/SettingsControls';
import { useLauncherSystem } from '../settings/useLauncherSystem';
import { AppearancePreview } from './AppearancePreview';
import { setupSteps, type SetupProgress, type SetupStep } from './progress';

const stepCopy = {
  welcome: {
    title: 'Set up your drive',
    description:
      'Tonsu Drive brings your apps, media, and driving display together on your head unit.',
  },
  vehicle: {
    title: 'Select your vehicle',
    description: 'Choose the vehicle shown in your showroom and driving scene.',
  },
  appearance: {
    title: 'Appearance',
    description:
      'Choose a look and clock format for your dashboard. Auto uses Light from 6 AM to 6 PM, then switches to Dark.',
  },
  permissions: {
    title: 'Permissions',
    description: 'You can enable either permission later in System settings.',
  },
  home: {
    title: 'Default launcher',
    description:
      'Choose Tonsu Drive as your Android Home app to open the dashboard when you press Home.',
  },
  ready: {
    title: 'Ready to drive',
    description:
      'Your initial setup is complete. Open the dashboard to get going.',
  },
} satisfies Record<SetupStep, { title: string; description: string }>;

type SystemControl = ReturnType<typeof useLauncherSystem>['location'];

function SystemControlRow({
  icon,
  title,
  description,
  control,
}: {
  icon: HudIconName;
  title: string;
  description: string;
  control: SystemControl;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.controlRow, { borderColor: colors.border }]}>
      <View
        style={[
          styles.controlIcon,
          { backgroundColor: colors.surfaceElevated },
        ]}
      >
        <HudIcon name={icon} color={colors.accent} />
      </View>
      <View style={styles.controlCopy}>
        <AppText variant="heading">{title}</AppText>
        <AppText muted>{description}</AppText>
        <AppText
          variant="label"
          accessibilityLiveRegion="polite"
          style={{
            color: control.granted ? colors.positive : colors.textSecondary,
          }}
        >
          {control.status}
        </AppText>
        <View style={styles.controlAction}>
          <SettingsAction {...control} />
        </View>
      </View>
    </View>
  );
}

export function OnboardingScreen({
  setup,
  onFinish,
  onExit,
}: {
  setup: Exclude<SetupProgress, 'complete'>;
  onFinish: () => void;
  onExit: () => void;
}) {
  const { step, kind } = setup;
  const { colors, mode } = useTheme();
  const { width, height } = useWindowDimensions();
  const compact = width < 960 || height < 560;
  const stacked = width < 540 || width / height < 1.35;
  const { preferences, setPreference, saveSetup, savingSetup, storageError } =
    useLauncherPreferences();
  const [reducedMotion, setReducedMotion] = useState(true);
  const opacity = useRef(new Animated.Value(1)).current;
  const lastStep = useRef(step);
  const index = setupSteps.indexOf(step);
  const vehicle = getVehicle(preferences.vehicle);
  const { title, description } = stepCopy[step];
  const system = useLauncherSystem({
    permissions: step === 'permissions',
    home: step === 'home',
  });
  const { clearError } = system;
  const blocked = savingSetup || system.requesting;

  useEffect(() => {
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      value => {
        pending = false;
        setReducedMotion(value);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => {
        if (pending) setReducedMotion(value);
      })
      .catch(() => {});
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const changed = lastStep.current !== step;
    lastStep.current = step;
    if (reducedMotion || !changed) {
      opacity.setValue(1);
      return;
    }
    opacity.setValue(0.72);
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: 160,
      useNativeDriver: true,
      isInteraction: false,
    });
    fade.start();
    return () => fade.stop();
  }, [opacity, reducedMotion, step]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (blocked) return true;
        if (index > 0) {
          clearError();
          saveSetup({ kind, step: setupSteps[index - 1] });
          return true;
        }
        if (kind === 'initial') return false;
        onExit();
        return true;
      },
    );
    return () => subscription.remove();
  }, [blocked, index, kind, onExit, saveSetup, clearError]);

  function navigate(offset: -1 | 1) {
    if (blocked) return;
    clearError();
    const next = setupSteps[index + offset];
    if (next) saveSetup({ kind, step: next });
    else if (offset === 1) onFinish();
  }

  const hero = step === 'welcome' || step === 'vehicle' || step === 'ready';
  let primaryLabel = 'Continue';
  if (step === 'welcome') primaryLabel = 'Get started';
  if (step === 'ready') primaryLabel = "Let's drive";
  if (step === 'home' && !system.home.granted) primaryLabel = 'Skip for now';

  return (
    <SafeAreaView
      style={[
        styles.screen,
        compact && styles.compactScreen,
        { backgroundColor: colors.canvasBase },
      ]}
    >
      <StatusBar hidden />
      <View
        style={[
          styles.header,
          compact && styles.compactHeader,
          { borderColor: colors.border },
        ]}
      >
        <View style={styles.brand}>
          <HudIcon name="mark" size={27} color={colors.accent} />
          <AppText variant="label" style={styles.brandName}>
            Tonsu Drive
          </AppText>
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: 0,
            max: setupSteps.length,
            now: index + 1,
            text: `Step ${index + 1} of ${setupSteps.length}`,
          }}
          style={styles.progress}
        >
          {setupSteps.map((item, position) => (
            <View
              key={item}
              style={[
                styles.segment,
                position === index && styles.currentSegment,
                {
                  backgroundColor:
                    position <= index ? colors.accent : colors.border,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <ScrollView
        key={step}
        contentContainerStyle={[styles.scroll, compact && styles.compactScroll]}
      >
        <Animated.View
          style={[
            styles.step,
            compact && styles.compactStep,
            stacked && styles.stacked,
            { opacity },
          ]}
          pointerEvents={savingSetup ? 'none' : 'auto'}
        >
          <View style={styles.intro}>
            <AppText
              accessibilityRole="header"
              variant="display"
              style={compact && styles.compactTitle}
            >
              {title}
            </AppText>
            <AppText muted style={styles.description}>
              {description}
            </AppText>
            {step === 'vehicle' && (
              <Options
                label="Vehicle skin"
                options={vehicles.map(skin => ({
                  value: skin.id,
                  label: skin.name,
                }))}
                value={preferences.vehicle}
                onChange={value => setPreference('vehicle', value)}
              />
            )}
          </View>

          <View style={styles.detail}>
            {hero && (
              <View
                style={[
                  styles.hero,
                  compact &&
                    !stacked && { maxHeight: Math.max(132, height - 170) },
                  { backgroundColor: colors.surface },
                ]}
              >
                <Image
                  accessible
                  accessibilityLabel={`${vehicle.name} ${
                    step === 'ready' ? 'on the road' : 'in the showroom'
                  }`}
                  source={
                    step === 'ready'
                      ? vehicle.driving[mode]
                      : vehicle.showroom[mode]
                  }
                  style={styles.heroImage}
                  resizeMode="cover"
                  fadeDuration={0}
                />
              </View>
            )}
            {step === 'appearance' && <AppearancePreview />}
            {step === 'permissions' && (
              <>
                <SystemControlRow
                  icon="location"
                  title="Location access"
                  description="Precise location powers the GPS speedometer and automatic driving scene transitions."
                  control={system.location}
                />
                <SystemControlRow
                  icon="media"
                  title="Media access"
                  description="Notification access shows track information and enables playback controls."
                  control={system.media}
                />
              </>
            )}
            {step === 'home' && (
              <SystemControlRow
                icon="home"
                title="Android Home app"
                description="You can choose a home app later in Tonsu Drive Settings. Some head units use a separate launcher menu."
                control={system.home}
              />
            )}
            {system.error && (step === 'permissions' || step === 'home') && (
              <AppText accessibilityRole="alert">{system.error}</AppText>
            )}
          </View>
        </Animated.View>
      </ScrollView>

      {storageError === 'save' && (
        <AppText accessibilityRole="alert">
          Unable to save setup. Try the action again.
        </AppText>
      )}
      <View
        style={[
          styles.footer,
          compact && styles.compactFooter,
          { borderColor: colors.border },
        ]}
      >
        {index > 0 && (
          <SettingsAction
            label="Back"
            disabled={blocked}
            onPress={() => navigate(-1)}
          />
        )}
        {kind === 'replay' && (
          <SettingsAction
            label="Exit setup"
            disabled={blocked}
            onPress={onExit}
          />
        )}
        <View style={styles.footerSpace} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={primaryLabel}
          accessibilityState={{ disabled: blocked, busy: savingSetup }}
          disabled={blocked}
          onPress={() => navigate(1)}
          style={({ pressed }) => [
            styles.primary,
            {
              backgroundColor: colors.accent,
              opacity: blocked || pressed ? 0.7 : 1,
            },
          ]}
        >
          <AppText
            variant="label"
            style={[styles.primaryLabel, { color: colors.accentContrast }]}
          >
            {primaryLabel}
          </AppText>
          <HudIcon name="arrow" size={18} color={colors.accentContrast} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: spacing.xxl },
  compactScreen: { paddingHorizontal: spacing.md },
  header: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compactHeader: { minHeight: 48 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  brandName: { fontSize: 17, flexShrink: 1 },
  progress: { flexDirection: 'row', gap: spacing.xxs, alignItems: 'center' },
  segment: { width: 13, height: 3, borderRadius: radius.pill },
  currentSegment: { width: 25, height: 5 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  compactScroll: { paddingVertical: spacing.sm },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  compactStep: { gap: spacing.md },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.md },
  intro: { flex: 2, gap: spacing.md },
  detail: { flex: 3, gap: spacing.md },
  description: { fontSize: 18, lineHeight: 27, maxWidth: 410 },
  compactTitle: { fontSize: 34, lineHeight: 41 },
  hero: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  heroImage: { width: '100%', height: '100%' },
  controlRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  controlIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  controlCopy: { flex: 1, gap: spacing.xs },
  controlAction: { alignSelf: 'flex-start' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.md,
  },
  compactFooter: { paddingVertical: spacing.xs },
  footerSpace: { flex: 1 },
  primary: {
    minHeight: touchTarget.comfortable,
    minWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  primaryLabel: { fontSize: 16 },
});
