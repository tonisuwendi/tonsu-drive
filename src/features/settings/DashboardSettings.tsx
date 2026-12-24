import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing } from '../../design-system/tokens';
import {
  SpeedometerFace,
  type SpeedReading,
} from '../dashboard/components/Speedometer';
import {
  dashboardComposition,
  dashboardLayouts,
  speedometerStyles,
  type DashboardLayout,
} from '../dashboard/personalization';
import { useVehicle } from './useVehicle';
import { useLauncherPreferences } from './LauncherPreferencesProvider';
import {
  SettingsAction,
  SettingsGroup,
  SettingsRow,
  SwitchRow,
} from './SettingsControls';

const exampleSpeed: SpeedReading = { kind: 'simulation', kmh: 68 };
const previewWidth = 1280;
const previewHeight = 720;

function LayoutPreview({
  layout,
  driving,
}: {
  layout: DashboardLayout;
  driving: boolean;
}) {
  const { colors, mode } = useTheme();
  const { preferences } = useLauncherPreferences();
  const vehicle = useVehicle();
  const composition = dashboardComposition(layout, previewWidth, previewHeight);
  const [width, setWidth] = useState(0);
  const scale = width / previewWidth;
  const featured = composition.featureMedia;
  const { margin, mediaWidth, speedWidth } = composition;
  const panelCenter = layout === 'minimal' ? '63.5%' : '55.5%';

  return (
    <View
      style={[styles.layoutPreview, { backgroundColor: colors.canvasBase }]}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      <Image
        source={driving ? vehicle.driving[mode] : vehicle.showroom[mode]}
        fadeDuration={0}
        resizeMethod="resize"
        style={styles.artwork}
      />
      {width > 0 && (
        <>
          <AppText style={[styles.previewClock, { left: margin * scale }]}>
            10:24
          </AppText>
          {driving &&
            (preferences.showCompass ||
              preferences.showElevation ||
              preferences.showGpsStatus) && (
              <View
                style={[
                  styles.miniDrivingInformation,
                  {
                    right: scale * (margin + 66),
                    backgroundColor: colors.glassSurfaceStrong,
                  },
                ]}
              >
                {preferences.showCompass && (
                  <>
                    <View
                      style={[
                        styles.miniCompass,
                        { borderColor: colors.textSecondary },
                      ]}
                    >
                      <View
                        style={[
                          styles.miniNeedle,
                          { backgroundColor: colors.accent },
                        ]}
                      />
                    </View>
                    <View
                      style={[
                        styles.miniCourse,
                        { backgroundColor: colors.textPrimary },
                      ]}
                    />
                  </>
                )}
                {(preferences.showElevation || preferences.showGpsStatus) && (
                  <View style={styles.miniPosition}>
                    {preferences.showElevation && (
                      <View
                        style={[
                          styles.miniElevation,
                          { backgroundColor: colors.textPrimary },
                        ]}
                      />
                    )}
                    {preferences.showGpsStatus && (
                      <View
                        style={[
                          styles.miniGps,
                          { backgroundColor: colors.accent },
                        ]}
                      />
                    )}
                  </View>
                )}
              </View>
            )}
          {layout !== 'minimal' && (
            <View
              style={[styles.previewStatus, { backgroundColor: colors.accent }]}
            />
          )}
          <View
            style={[
              styles.previewPanel,
              {
                top: panelCenter,
                left: scale * margin,
                width: scale * speedWidth,
                transform: [{ translateY: -scale * speedWidth * 0.36 }],
              },
            ]}
          >
            {driving ? (
              <SpeedometerFace
                reading={exampleSpeed}
                width={scale * speedWidth}
                instrumentStyle={preferences.speedometerStyle}
                illustration
              />
            ) : (
              <View
                style={[
                  styles.miniStatus,
                  { backgroundColor: colors.glassSurfaceStrong },
                ]}
              >
                {[0, 1, 2].map(item => (
                  <View
                    key={item}
                    style={[
                      styles.miniStatusLine,
                      { backgroundColor: colors.textSecondary },
                    ]}
                  />
                ))}
              </View>
            )}
          </View>
          {mediaWidth > 0 && (
            <View
              style={[
                styles.previewPanel,
                styles.miniMedia,
                {
                  top: panelCenter,
                  right: scale * margin,
                  width: mediaWidth * scale,
                  height: (featured ? 200 : 156) * scale,
                  transform: [{ translateY: -(featured ? 100 : 78) * scale }],
                  backgroundColor: colors.glassSurfaceStrong,
                },
              ]}
            >
              <View style={styles.miniMediaRow}>
                <View style={styles.miniMetadata}>
                  <View
                    style={[
                      styles.miniTrack,
                      { backgroundColor: colors.textPrimary },
                    ]}
                  />
                  <View
                    style={[
                      styles.miniTrack,
                      styles.miniArtist,
                      { backgroundColor: colors.textSecondary },
                    ]}
                  />
                </View>
                <View
                  style={[styles.miniCover, { backgroundColor: colors.accent }]}
                />
              </View>
              <View
                style={[
                  styles.miniTransport,
                  { backgroundColor: colors.textSecondary },
                ]}
              />
            </View>
          )}
          <View
            style={[
              styles.miniDock,
              {
                backgroundColor: colors.dockSurface,
                borderColor: colors.glassBorder,
              },
            ]}
          >
            {[0, 1, 2, 3, 4, 5, 6].map(item => (
              <View
                key={item}
                style={[
                  styles.miniIcon,
                  { backgroundColor: colors.textSecondary },
                ]}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function PreviewOptions<T extends string>({
  label,
  choices,
  value,
  onChange,
  renderPreview,
}: {
  label: string;
  choices: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  renderPreview: (value: T) => ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.optionGroup}>
      <AppText accessibilityRole="header" style={styles.title}>
        {label}
      </AppText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={styles.options}
      >
        {choices.map(choice => {
          const checked = choice.value === value;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              accessibilityLabel={choice.label}
              accessibilityState={{ checked }}
              onPress={() => onChange(choice.value)}
              style={({ pressed }) => [
                styles.card,
                {
                  borderColor: checked ? colors.accent : colors.border,
                  backgroundColor: colors.surfaceElevated,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <View
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
              >
                {renderPreview(choice.value)}
              </View>
              <AppText
                variant="label"
                style={{ color: checked ? colors.accent : colors.textPrimary }}
              >
                {choice.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function DashboardSettings({ driving }: { driving: boolean }) {
  const { preferences, setPreference, resetDashboardPersonalization } =
    useLauncherPreferences();
  const [confirming, setConfirming] = useState(false);
  return (
    <SettingsGroup>
      <SwitchRow
        label="Show trip information on dashboard"
        value={preferences.showTripOnDashboard}
        onChange={value => setPreference('showTripOnDashboard', value)}
      />
      <PreviewOptions
        label="Dashboard layout"
        choices={dashboardLayouts}
        value={preferences.dashboardLayout}
        onChange={value => setPreference('dashboardLayout', value)}
        renderPreview={layout => (
          <LayoutPreview layout={layout} driving={driving} />
        )}
      />
      <View style={styles.speedGroup}>
        <PreviewOptions
          label="Speedometer style"
          choices={speedometerStyles}
          value={preferences.speedometerStyle}
          onChange={value => setPreference('speedometerStyle', value)}
          renderPreview={instrumentStyle => (
            <View style={styles.gaugePreview}>
              <SpeedometerFace
                reading={exampleSpeed}
                width={126}
                instrumentStyle={instrumentStyle}
                illustration
              />
            </View>
          )}
        />
        <AppText variant="caption" muted>
          Previews use an example speed of 68 km/h.
        </AppText>
      </View>
      <View style={styles.optionGroup}>
        <AppText accessibilityRole="header" style={styles.title}>
          Driving Information
        </AppText>
        <SwitchRow
          label="Show compass"
          detail="GPS direction of travel during a drive"
          value={preferences.showCompass}
          onChange={value => setPreference('showCompass', value)}
        />
        <SwitchRow
          label="Show elevation"
          detail="Approximate GPS altitude in meters (WGS84)"
          value={preferences.showElevation}
          onChange={value => setPreference('showElevation', value)}
        />
        <SwitchRow
          label="Show GPS status"
          detail="Tap the driving status to see horizontal position accuracy"
          value={preferences.showGpsStatus}
          onChange={value => setPreference('showGpsStatus', value)}
        />
      </View>
      <SettingsRow
        title={
          confirming
            ? 'Reset dashboard personalization?'
            : 'Dashboard personalization'
        }
        detail={
          confirming
            ? 'Restore the default layout, instruments, accent, and dock appearance.'
            : undefined
        }
      >
        {confirming ? (
          <>
            <SettingsAction
              label="Cancel reset"
              onPress={() => setConfirming(false)}
            />
            <SettingsAction
              label="Confirm reset"
              onPress={() => {
                resetDashboardPersonalization();
                setConfirming(false);
              }}
            />
          </>
        ) : (
          <SettingsAction
            label="Reset dashboard personalization"
            onPress={() => setConfirming(true)}
          />
        )}
      </SettingsRow>
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  optionGroup: { paddingVertical: spacing.md, gap: spacing.sm },
  speedGroup: { paddingBottom: spacing.md },
  title: { fontSize: 18, fontWeight: '600' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: {
    flex: 1,
    minWidth: 144,
    padding: spacing.xs,
    gap: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  layoutPreview: { aspectRatio: 16 / 9, borderRadius: 6, overflow: 'hidden' },
  artwork: { width: '100%', height: '100%', position: 'absolute' },
  previewClock: {
    position: 'absolute',
    top: '6%',
    fontSize: 10,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  previewStatus: {
    position: 'absolute',
    top: '9%',
    alignSelf: 'center',
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  previewPanel: { position: 'absolute' },
  miniDrivingInformation: {
    position: 'absolute',
    top: '6%',
    paddingHorizontal: 3,
    paddingVertical: 2,
    borderRadius: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  miniCompass: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniNeedle: { width: 1, height: 4, transform: [{ rotate: '-30deg' }] },
  miniCourse: { width: 8, height: 2, borderRadius: 1 },
  miniPosition: { gap: 2 },
  miniElevation: { width: 10, height: 2, borderRadius: 1 },
  miniGps: { width: 2, height: 2, borderRadius: 1 },
  miniStatus: { borderRadius: 3, padding: 3, gap: 3 },
  miniStatusLine: { height: 1, width: '76%', marginVertical: 1 },
  miniMedia: { padding: 3, borderRadius: 4, gap: 3, justifyContent: 'center' },
  miniMediaRow: { flex: 1, flexDirection: 'row', gap: 3, alignItems: 'center' },
  miniMetadata: { flex: 1, gap: 3 },
  miniTrack: { height: 1, borderRadius: 1 },
  miniCover: {
    width: '38%',
    aspectRatio: 1,
    maxHeight: '100%',
    borderRadius: 2,
  },
  miniArtist: { width: '65%' },
  miniTransport: {
    height: 1,
    width: '42%',
    alignSelf: 'center',
    borderRadius: 1,
  },
  miniDock: {
    position: 'absolute',
    bottom: '5%',
    flexDirection: 'row',
    gap: 3,
    alignSelf: 'center',
    padding: 3,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
  },
  miniIcon: { width: 4, height: 4, borderRadius: 1 },
  gaugePreview: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 92,
  },
});
