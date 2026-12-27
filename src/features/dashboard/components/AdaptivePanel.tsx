import {
  Animated,
  Pressable,
  StyleSheet,
  ToastAndroid,
  View,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { touchTarget } from '../../../design-system/tokens';
import { useTheme } from '../../../design-system/ThemeProvider';
import { positionLabels } from '../../driving/drivingInformation';
import type { GpsStatus } from '../../speed/gpsSpeed';
import { gpsLabels } from '../../speed/gpsSpeed';
import type { useGpsSpeed } from '../../speed/useGpsSpeed';
import { useForegroundRefresh } from '../hooks/useForegroundRefresh';
import { dashboardDevice, type DeviceStatus } from '../native/dashboardDevice';
import type { SceneState } from '../state/sceneMachine';
import { ShowroomPanel } from './GlassPanel';
import { ShowroomTripSummary } from '../../trip/ShowroomTripSummary';
import { TripWidget } from '../../trip/TripWidget';
import type { TripTab } from '../../trip/TripComputerScreen';
import { useTripSnapshot } from '../../trip/useTripComputer';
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
  gpsStatus,
  locationAction,
  locationActionLabel,
  compact,
  horizontal,
  progress,
}: {
  status?: DeviceStatus;
  gpsStatus?: GpsStatus;
  locationAction?: () => void;
  locationActionLabel?: string;
  compact: boolean;
  horizontal: boolean;
  progress: Animated.Value;
}) {
  const { colors } = useTheme();
  const actionable = !!dashboardDevice?.openDeviceSettings;
  return (
    <ShowroomPanel style={[styles.statusPanel, horizontal && styles.tilePanel]}>
      <View
        accessibilityLabel="Device status"
        style={horizontal && styles.statusTiles}
      >
        {shortcuts.map(({ key, name, icon }, index) => {
          const location = key === 'location';
          const useGps = location && gpsStatus !== undefined;
          const value = useGps
            ? positionLabels[gpsStatus]
            : status?.[key] ?? 'Unavailable';
          const displayValue =
            horizontal && value === 'GPS unavailable'
              ? 'No GPS'
              : horizontal && value === 'GPS available'
              ? 'GPS ready'
              : value;
          const action =
            location && locationAction
              ? locationAction
              : actionable
              ? () => openSettings(key)
              : undefined;
          const active = useGps
            ? gpsStatus === 'available'
            : ['In use', 'On', 'Connected', 'Enabled'].includes(value);
          const content = (
            <>
              <View
                style={[
                  styles.statusIcon,
                  horizontal && styles.tileIcon,
                  { backgroundColor: colors.glassHighlight },
                ]}
              >
                <HudIcon
                  name={icon}
                  color={active ? colors.accent : colors.textSecondary}
                  size={horizontal ? 17 : 20}
                />
              </View>
              <View style={[styles.statusCopy, horizontal && styles.tileCopy]}>
                <AppText
                  variant="label"
                  numberOfLines={1}
                  adjustsFontSizeToFit={horizontal}
                  style={[styles.statusTitle, horizontal && styles.tileTitle]}
                >
                  {name}
                </AppText>
                <AppText
                  variant="caption"
                  muted
                  numberOfLines={2}
                  adjustsFontSizeToFit={horizontal}
                  style={[styles.statusValue, horizontal && styles.tileValue]}
                >
                  {displayValue}
                </AppText>
              </View>
              {!!action && !horizontal && (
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
            horizontal && styles.statusTile,
            !horizontal &&
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.glassBorder,
              },
          ];
          const start = index * 0.055;
          return (
            <Animated.View
              key={key}
              style={[
                horizontal && styles.tileLayer,
                horizontal &&
                  index > 0 && {
                    borderLeftColor: colors.glassBorder,
                    borderLeftWidth: StyleSheet.hairlineWidth,
                  },
                {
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
                },
              ]}
            >
              {action ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${name}, ${value}`}
                  accessibilityHint={
                    location && locationAction
                      ? locationActionLabel
                      : `Opens ${name} settings`
                  }
                  onPress={action}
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
    </ShowroomPanel>
  );
}

type Props = {
  width: number;
  compact: boolean;
  ready: boolean;
  visible: boolean;
  sceneProgress: Animated.Value;
  phase: SceneState['phase'];
  previewStart?: number;
  gps: ReturnType<typeof useGpsSpeed>;
  short: boolean;
  automaticTripRecording: boolean;
  onOpenTrip?: (tab: TripTab) => void;
};

export function AdaptivePanel({
  width,
  compact,
  ready,
  visible,
  sceneProgress: progress,
  phase,
  previewStart,
  gps,
  short,
  automaticTripRecording,
  onOpenTrip,
}: Props) {
  const showSpeedometer = phase === 'transitioning' || phase === 'driving';
  const showTrip = ready && !!onOpenTrip;
  const tripSnapshot = useTripSnapshot(false, showTrip && visible);
  const status = useForegroundRefresh(
    loadStatus,
    visible && ready && !showSpeedometer,
    5000,
  );

  return (
    <View>
      <View
        style={[
          styles.layers,
          {
            height: Math.max(148, Math.round(width * (190 / 264)) + 48),
          },
        ]}
      >
        <Animated.View
          pointerEvents={showSpeedometer ? 'auto' : 'none'}
          importantForAccessibility={
            showSpeedometer ? 'auto' : 'no-hide-descendants'
          }
          style={[
            styles.layer,
            {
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
          {visible && phase !== 'showroom' && (
            <DashboardSpeed
              width={width}
              phase={phase}
              previewStart={previewStart}
              gps={gps}
            />
          )}
        </Animated.View>
      </View>
      {visible && showTrip && onOpenTrip && (
        <Animated.View
          pointerEvents={showSpeedometer ? 'auto' : 'none'}
          importantForAccessibility={
            showSpeedometer ? 'auto' : 'no-hide-descendants'
          }
          style={[
            styles.tripFooter,
            {
              opacity: progress.interpolate({
                inputRange: [0, 0.38, 0.8, 1],
                outputRange: [0, 0, 1, 1],
              }),
            },
          ]}
        >
          <TripWidget
            snapshot={tripSnapshot}
            sceneProgress={progress}
            automatic={automaticTripRecording}
            previewStart={previewStart}
            onOpen={() => onOpenTrip('current')}
          />
        </Animated.View>
      )}
      <Animated.View
        pointerEvents={showSpeedometer ? 'none' : 'box-none'}
        importantForAccessibility={
          showSpeedometer ? 'no-hide-descendants' : 'auto'
        }
        style={[
          styles.layer,
          short && showTrip && styles.shortShowroomLayer,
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
        <View
          style={[styles.showroomStack, compact && styles.compactShowroomStack]}
          pointerEvents="box-none"
        >
          <ShowroomStatus
            status={status}
            gpsStatus={gps.drivingInformation.status}
            locationAction={gps.action}
            locationActionLabel={gps.actionLabel}
            compact={compact}
            horizontal={short && showTrip}
            progress={progress}
          />
          {visible && showTrip && onOpenTrip && (
            <ShowroomTripSummary
              snapshot={tripSnapshot}
              enabled={!showSpeedometer}
              compact={compact}
              onOpen={onOpenTrip}
            />
          )}
        </View>
      </Animated.View>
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
  tripFooter: { alignItems: 'center', marginTop: -4 },
  layers: { justifyContent: 'center' },
  layer: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  showroomStack: { gap: 10 },
  compactShowroomStack: { gap: 6 },
  shortShowroomLayer: {
    paddingTop: 2,
    minWidth: touchTarget.minimum * shortcuts.length,
  },
  statusPanel: { paddingVertical: 4 },
  tilePanel: { paddingVertical: 2 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: touchTarget.minimum,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusRowCompact: {
    gap: 7,
    minHeight: touchTarget.minimum,
    paddingHorizontal: 8,
  },
  statusTiles: { flexDirection: 'row', alignItems: 'stretch' },
  tileLayer: { width: '33.3333%' },
  statusTile: {
    flex: 1,
    flexDirection: 'column',
    minHeight: 68,
    paddingHorizontal: 2,
    paddingVertical: 4,
    gap: 3,
  },
  tileIcon: { width: 24, height: 24, borderRadius: 8 },
  tileCopy: { flex: 0, alignSelf: 'stretch' },
  tileTitle: { fontSize: 11, lineHeight: 14, textAlign: 'center' },
  tileValue: { fontSize: 10, lineHeight: 12, textAlign: 'center' },
  statusIcon: {
    width: 30,
    height: 30,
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
