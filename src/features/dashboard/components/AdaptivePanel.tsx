import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  ToastAndroid,
  View,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { touchTarget } from '../../../design-system/tokens';
import { useTheme } from '../../../design-system/ThemeProvider';
import { gpsLabels } from '../../speed/gpsSpeed';
import type { useGpsSpeed } from '../../speed/useGpsSpeed';
import { useForegroundRefresh } from '../hooks/useForegroundRefresh';
import { dashboardDevice, type DeviceStatus } from '../native/dashboardDevice';
import type { SceneState } from '../state/sceneMachine';
import { GlassPanel } from './GlassPanel';
import { HudIcon } from './HudIcon';
import { Speedometer } from './Speedometer';

const loadStatus = () => dashboardDevice?.getDeviceStatus();

const shortcuts = [
  { key: 'wifi', name: 'Wi-Fi', icon: 'wifi' },
  { key: 'bluetooth', name: 'Bluetooth', icon: 'bluetooth' },
  { key: 'location', name: 'Location', icon: 'location' },
] as const;

async function openSettings(section: keyof DeviceStatus) {
  const opened = await dashboardDevice
    ?.openDeviceSettings?.(section)
    .catch(() => false);
  if (!opened)
    ToastAndroid.show('Settings are unavailable', ToastAndroid.SHORT);
}

function ShowroomStatus({
  status,
  compact,
  progress,
}: {
  status?: DeviceStatus;
  compact: boolean;
  progress: Animated.Value;
}) {
  const { colors, mode } = useTheme();
  const actionable = !!dashboardDevice?.openDeviceSettings;
  return (
    <GlassPanel
      style={[
        styles.statusPanel,
        mode === 'dark' ? styles.statusDark : styles.statusLight,
      ]}
    >
      <View accessibilityLabel="Device status">
        {shortcuts.map(({ key, name, icon }, index) => {
          const value = status?.[key] ?? 'Unavailable';
          const active = ['In use', 'On', 'Connected', 'Enabled'].includes(
            value,
          );
          const content = (
            <>
              <View
                style={[
                  styles.statusIcon,
                  { backgroundColor: colors.glassHighlight },
                ]}
              >
                <HudIcon
                  name={icon}
                  color={active ? colors.accent : colors.textSecondary}
                  size={20}
                />
              </View>
              <View style={styles.statusCopy}>
                <AppText
                  variant="label"
                  numberOfLines={1}
                  style={styles.statusTitle}
                >
                  {name}
                </AppText>
                <AppText
                  variant="caption"
                  muted
                  numberOfLines={2}
                  style={styles.statusValue}
                >
                  {value}
                </AppText>
              </View>
              {actionable && (
                <View
                  style={[
                    styles.chevron,
                    { borderColor: colors.textSecondary },
                  ]}
                />
              )}
            </>
          );
          const rowStyle = [
            styles.statusRow,
            compact && styles.statusRowCompact,
            index > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.glassBorder,
            },
          ];
          const start = index * 0.055;
          return (
            <Animated.View
              key={key}
              style={{
                opacity: progress.interpolate({
                  inputRange: [start, start + 0.15, start + 0.43],
                  outputRange: [1, 0.88, 0],
                  extrapolate: 'clamp',
                }),
                transform: [
                  {
                    translateX: progress.interpolate({
                      inputRange: [start, start + 0.43],
                      outputRange: [0, -52],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              }}
            >
              {actionable ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${name}, ${value}`}
                  accessibilityHint={`Opens ${name} settings`}
                  onPress={() => openSettings(key)}
                  style={({ pressed }) => [
                    ...rowStyle,
                    pressed && { backgroundColor: colors.glassHighlight },
                  ]}
                >
                  {content}
                </Pressable>
              ) : (
                <View style={rowStyle}>{content}</View>
              )}
            </Animated.View>
          );
        })}
      </View>
    </GlassPanel>
  );
}

type Props = {
  width: number;
  compact: boolean;
  ready: boolean;
  showDeviceStatus?: boolean;
  phase: SceneState['phase'];
  previewStart?: number;
  gps: ReturnType<typeof useGpsSpeed>;
};

export function AdaptivePanel({
  width,
  compact,
  ready,
  showDeviceStatus = true,
  phase,
  previewStart,
  gps,
}: Props) {
  const [gpsSelected, setGpsSelected] = useState(false);
  const showSpeedometer =
    !showDeviceStatus || phase !== 'showroom' || gpsSelected;
  const status = useForegroundRefresh(
    loadStatus,
    ready && !showSpeedometer,
    5000,
  );
  const progress = useRef(new Animated.Value(showSpeedometer ? 1 : 0)).current;
  const reducedMotion = useRef(false);
  useEffect(() => {
    let active = true;
    const update = (reduced: boolean) => {
      if (active) reducedMotion.current = reduced;
    };
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      update,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: showSpeedometer ? 1 : 0,
      duration: reducedMotion.current ? 0 : 540,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [showSpeedometer, progress]);

  return (
    <View>
      <View
        style={[
          styles.layers,
          {
            height: Math.max(
              148,
              Math.round(width * (190 / 264)) +
                (showSpeedometer && gps.action ? 64 : 24),
            ),
          },
        ]}
      >
        {showDeviceStatus && (
          <Animated.View
            pointerEvents={showSpeedometer ? 'none' : 'auto'}
            importantForAccessibility={
              showSpeedometer ? 'no-hide-descendants' : 'auto'
            }
            style={[
              styles.layer,
              {
                opacity: progress.interpolate({
                  inputRange: [0, 0.18, 0.55, 1],
                  outputRange: [1, 1, 0, 0],
                }),
                transform: [
                  {
                    translateY: progress.interpolate({
                      inputRange: [0, 0.55, 1],
                      outputRange: [0, 12, 12],
                    }),
                  },
                ],
              },
            ]}
          >
            <ShowroomStatus
              status={status}
              compact={compact}
              progress={progress}
            />
          </Animated.View>
        )}
        <Animated.View
          pointerEvents={showSpeedometer ? 'auto' : 'none'}
          importantForAccessibility={
            showSpeedometer ? 'auto' : 'no-hide-descendants'
          }
          style={[
            styles.layer,
            showDeviceStatus && {
              opacity: progress.interpolate({
                inputRange: [0, 0.12, 0.52, 1],
                outputRange: [0, 0, 0.86, 1],
              }),
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 0.68, 1],
                    outputRange: [21, -2, 0],
                  }),
                },
                {
                  scale: progress.interpolate({
                    inputRange: [0, 0.72, 1],
                    outputRange: [0.84, 1.025, 1],
                  }),
                },
              ],
            },
          ]}
        >
          {showSpeedometer && (
            <DashboardSpeed
              width={width}
              phase={phase}
              previewStart={previewStart}
              gps={gps}
            />
          )}
        </Animated.View>
      </View>
      {showDeviceStatus && phase === 'showroom' && ready && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            gpsSelected ? 'Show device status' : 'Show GPS speed'
          }
          onPress={() => setGpsSelected(selected => !selected)}
          style={styles.gpsToggle}
        >
          <AppText variant="caption">
            {gpsSelected ? 'Device status' : 'GPS speed'}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

function DashboardSpeed({
  width,
  phase,
  previewStart,
  gps,
}: Pick<Props, 'width' | 'phase' | 'previewStart' | 'gps'>) {
  return (
    <Speedometer
      reading={previewStart === undefined ? gps.reading : null}
      statusLabel={gpsLabels[gps.status]}
      onResolveStatus={previewStart === undefined ? gps.action : undefined}
      actionLabel={gps.actionLabel}
      width={width}
      previewStart={previewStart}
      starting={phase === 'transitioning'}
    />
  );
}

const styles = StyleSheet.create({
  gpsToggle: {
    alignSelf: 'center',
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  layers: { justifyContent: 'center' },
  layer: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  statusPanel: { borderRadius: 20, overflow: 'hidden', paddingVertical: 4 },
  statusDark: {
    experimental_backgroundImage:
      'linear-gradient(140deg, rgba(100,137,184,0.18), rgba(9,21,48,0.22))',
  },
  statusLight: {
    experimental_backgroundImage:
      'linear-gradient(140deg, rgba(255,255,255,0.56), rgba(195,218,246,0.17))',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusRowCompact: {
    gap: 7,
    minHeight: touchTarget.minimum,
    paddingHorizontal: 8,
  },
  statusIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusCopy: { flex: 1, gap: 1 },
  statusTitle: { fontSize: 14, lineHeight: 18 },
  statusValue: { fontSize: 12, lineHeight: 15 },
  chevron: {
    width: 7,
    height: 7,
    marginRight: 3,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
    transform: [{ rotate: '45deg' }],
  },
});
