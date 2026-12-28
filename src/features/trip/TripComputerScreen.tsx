import { SystemBarsModal } from '../../components/ui/SystemBarsModal';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { HudIcon } from '../dashboard/components/HudIcon';
import { useLauncherPreferences } from '../settings/LauncherPreferencesProvider';
import {
  averageSpeed,
  formatDistance,
  formatDuration,
  tripComputer,
  tripStatus,
  type Trip,
} from './trips';
import { useTripPreview, useTripSnapshot } from './useTripComputer';

export type TripTab = 'current' | 'history';

function day(time: number) {
  return new Date(time).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function clock(time: number, hour12: boolean, seconds = false) {
  return new Date(time).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: seconds ? '2-digit' : undefined,
    hour12,
  });
}

function Action({
  label,
  onPress,
  disabled,
  primary,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { borderColor: primary ? colors.accent : colors.border },
        primary && { backgroundColor: colors.accent },
        (pressed || disabled) && { opacity: disabled ? 0.42 : 0.7 },
      ]}
    >
      <AppText
        variant="label"
        style={{ color: primary ? colors.accentContrast : colors.textPrimary }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { borderColor: colors.border }]}>
      <AppText style={styles.statLabel} muted>
        {label}
      </AppText>
      <View style={styles.readout}>
        <AppText style={styles.statValue}>{value}</AppText>
        {!!unit && (
          <AppText style={styles.statUnit} muted>
            {unit}
          </AppText>
        )}
      </View>
    </View>
  );
}

function TripReadout({
  trip,
  status,
  hour12,
  wide,
  detail,
  footer,
  emptyMessage,
}: {
  trip?: Trip;
  status: string;
  hour12: boolean;
  wide: boolean;
  detail?: boolean;
  footer?: ReactNode;
  emptyMessage?: string;
}) {
  const { colors, mode } = useTheme();
  const elapsed = trip?.elapsedMs ?? 0;
  const moving = trip?.movingMs ?? 0;
  const stopped = trip?.stoppedMs ?? 0;
  const unknown = Math.max(0, elapsed - moving - stopped);
  const breakdown = [
    { label: 'Moving', time: moving, color: colors.accent },
    { label: 'Stopped', time: stopped, color: colors.textMuted },
    { label: 'Unconfirmed', time: unknown, color: colors.border },
  ];
  return (
    <ScrollView
      contentContainerStyle={[styles.readoutLayout, wide && styles.readoutWide]}
    >
      <View
        style={[
          styles.hero,
          wide && styles.heroWide,
          mode === 'dark' ? styles.heroDark : styles.heroLight,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.statusRow}>
          <View
            style={[styles.statusMark, { backgroundColor: colors.accent }]}
          />
          <AppText variant="label">{status}</AppText>
        </View>
        <View style={styles.distanceBlock}>
          <AppText style={styles.metricLabel} muted>
            TRIP DISTANCE
          </AppText>
          <View style={styles.readout}>
            <AppText
              style={[styles.distance, !wide && styles.distanceCompact]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatDistance(trip?.distanceMeters ?? 0)}
            </AppText>
            <AppText style={[styles.distanceUnit, { color: colors.accent }]}>
              km
            </AppText>
          </View>
        </View>
        <View style={[styles.elapsedBlock, { borderColor: colors.border }]}>
          <AppText style={styles.metricLabel} muted>
            ELAPSED TIME
          </AppText>
          <AppText
            style={styles.elapsed}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatDuration(elapsed)}
          </AppText>
        </View>
        {trip && (
          <View style={styles.coverage}>
            <View
              style={[styles.coverageTrack, { backgroundColor: colors.border }]}
              accessible={false}
            >
              {breakdown
                .filter(segment => segment.time > 0)
                .map(segment => (
                  <View
                    key={segment.label}
                    style={{
                      flex: segment.time,
                      backgroundColor: segment.color,
                    }}
                  />
                ))}
            </View>
            <View style={styles.timeLegend}>
              {breakdown.map(segment => (
                <View key={segment.label} style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendMark,
                      { backgroundColor: segment.color },
                    ]}
                  />
                  <View>
                    <AppText style={styles.coverageLabel} muted>
                      {segment.label}
                    </AppText>
                    <AppText variant="label">
                      {formatDuration(segment.time)}
                    </AppText>
                  </View>
                </View>
              ))}
            </View>
            {!!trip.positionGaps && (
              <AppText style={styles.coverageLabel} muted>
                GPS gaps may leave some distance unrecorded.
              </AppText>
            )}
          </View>
        )}
        {!trip && emptyMessage && <AppText muted>{emptyMessage}</AppText>}
      </View>

      <View style={[styles.secondary, wide && styles.secondaryWide]}>
        <AppText style={styles.sectionTitle}>
          {detail ? 'Recorded metrics' : 'Trip metrics'}
        </AppText>
        <Stat
          label="Average speed"
          value={averageSpeed(trip).toFixed(1)}
          unit="km/h"
        />
        <Stat
          label="Maximum speed"
          value={(trip?.maxKmh ?? 0).toFixed(1)}
          unit="km/h"
        />
        <Stat
          label="Started"
          value={
            trip
              ? detail
                ? `${day(trip.startedAt)} · ${clock(
                    trip.startedAt,
                    hour12,
                    true,
                  )}`
                : clock(trip.startedAt, hour12)
              : '—'
          }
        />
        {detail && trip?.endedAt !== undefined && (
          <Stat
            label="Ended"
            value={`${day(trip.endedAt)} · ${clock(
              trip.endedAt,
              hour12,
              true,
            )}`}
          />
        )}
        {footer}
      </View>
    </ScrollView>
  );
}

export function TripComputerScreen({
  initialTab = 'current',
  previewStart,
  locationAction,
  locationActionLabel,
  onClose,
}: {
  initialTab?: TripTab;
  previewStart?: number;
  locationAction?: () => void;
  locationActionLabel?: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { preferences } = useLauncherPreferences();
  const { width, height } = useWindowDimensions();
  const wide = width >= 820;
  const hour12 = preferences.clockFormat === '12-hour';
  const [tab, setTab] = useState<TripTab>(initialTab);
  const snapshot = useTripSnapshot(tab === 'history');
  const motion = useRef(snapshot.motion);
  motion.current = snapshot.motion;
  const preview = useTripPreview(tab === 'current' ? previewStart : undefined);
  const simulated = __DEV__ && previewStart !== undefined;
  const [history, setHistory] = useState<Trip[]>();
  const [detailId, setDetailId] = useState<string>();
  const [error, setError] = useState<string>();
  const [historyError, setHistoryError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const detail = history?.find(item => item.id === detailId);
  const trip = simulated ? preview : snapshot.active;
  const resolveLocation = !simulated && locationAction;
  const showFinish = !simulated && !!trip;

  useEffect(() => {
    if (tab !== 'history' || !tripComputer) return;
    let active = true;
    setHistoryError(false);
    tripComputer.getHistory().then(
      data => {
        if (!active) return;
        try {
          setHistory(JSON.parse(data) as Trip[]);
        } catch {
          setHistoryError(true);
        }
      },
      () => {
        if (active) setHistoryError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [tab, snapshot.historyRevision, retry]);

  function back() {
    if (detailId) {
      setDetailId(undefined);
      setError(undefined);
    } else onClose();
  }

  async function finish() {
    if (!tripComputer || !snapshot.parked || simulated || pending) return;
    setPending(true);
    setError(undefined);
    try {
      if (!(await tripComputer.finish()))
        setError('Wait for GPS to confirm the vehicle is stationary.');
    } catch {
      setError('Unable to finish the trip. Try again.');
    } finally {
      setPending(false);
    }
  }

  function confirmDelete(id?: string) {
    if (motion.current === 'moving') {
      setError('Park before deleting trip records.');
      return;
    }
    Alert.alert(
      id ? 'Delete this trip?' : 'Clear trip history?',
      'Confirm the vehicle is parked before permanently deleting these records.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: id ? 'Parked · Delete trip' : 'Parked · Clear history',
          style: 'destructive',
          onPress: async () => {
            if (!tripComputer || motion.current === 'moving') return;
            setError(undefined);
            try {
              if (id) await tripComputer.deleteTrip(id);
              else await tripComputer.clearHistory();
              setDetailId(undefined);
            } catch {
              setError('Unable to delete trip records. Try again.');
            }
          },
        },
      ],
      { cancelable: true },
    );
  }

  return (
    <SystemBarsModal
      visible
      animationType="fade"
      onRequestClose={back}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <SafeAreaView
        testID="trip-computer-screen"
        style={[
          styles.screen,
          wide && styles.screenWide,
          { backgroundColor: colors.canvasBase },
        ]}
      >
        <View
          style={[
            styles.header,
            { borderColor: colors.border },
            height < 500 && styles.headerCompact,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              detailId ? 'Back to trip history' : 'Close Trip Computer'
            }
            onPress={back}
            style={({ pressed }) => [
              styles.back,
              { borderColor: colors.border, backgroundColor: colors.surface },
              pressed && { opacity: 0.7 },
            ]}
          >
            <View
              style={[
                styles.chevron,
                styles.backChevron,
                { borderColor: colors.accent },
              ]}
            />
          </Pressable>
          <AppText
            accessibilityRole="header"
            style={[styles.title, !wide && styles.titleCompact]}
            numberOfLines={1}
          >
            {detail ? 'Trip detail' : 'Trip Computer'}
          </AppText>
          {!detail && (
            <View
              accessibilityRole="tablist"
              style={[
                styles.tabs,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {(['current', 'history'] as const).map(option => {
                const selected = option === tab;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setTab(option);
                      setError(undefined);
                    }}
                    style={[
                      styles.tab,
                      selected && { backgroundColor: colors.surfaceElevated },
                    ]}
                  >
                    <AppText
                      style={{
                        color: selected ? colors.accent : colors.textSecondary,
                      }}
                      variant="label"
                    >
                      {option === 'current' ? 'Current Trip' : 'Trip History'}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {error && (
          <AppText accessibilityRole="alert" style={styles.error}>
            {error}
          </AppText>
        )}

        {detail ? (
          <TripReadout
            trip={detail}
            status={detail.interrupted ? 'Recovered trip' : 'Completed trip'}
            hour12={hour12}
            wide={wide}
            detail
            footer={
              <View style={styles.finish}>
                <Action
                  label="Delete trip"
                  onPress={() => confirmDelete(detail.id)}
                />
              </View>
            }
          />
        ) : tab === 'current' ? (
          <TripReadout
            trip={trip}
            status={
              simulated
                ? preview?.previewStopped
                  ? 'Drive simulation · Stationary'
                  : 'Drive simulation'
                : tripStatus(snapshot, preferences.automaticTripRecording)
            }
            hour12={hour12}
            wide={wide}
            emptyMessage={
              !simulated && preferences.automaticTripRecording
                ? 'Trips start automatically at 3 km/h with reliable GPS.'
                : undefined
            }
            footer={
              (resolveLocation || showFinish) && (
                <View style={styles.finish}>
                  {resolveLocation && locationActionLabel && (
                    <Action
                      label={locationActionLabel}
                      onPress={resolveLocation}
                    />
                  )}
                  {showFinish && !snapshot.parked && !resolveLocation && (
                    <AppText muted style={styles.finishHint}>
                      Park with a GPS fix to finish.
                    </AppText>
                  )}
                  {showFinish && (
                    <Action
                      label="Finish trip"
                      disabled={!snapshot.parked || pending}
                      onPress={finish}
                      primary
                    />
                  )}
                </View>
              )
            }
          />
        ) : (
          <View style={styles.history}>
            <View style={styles.historyHeader}>
              <AppText style={styles.sectionTitle}>Saved trips</AppText>
              {!!history?.length && (
                <Action label="Clear history" onPress={() => confirmDelete()} />
              )}
            </View>
            {historyError || !tripComputer ? (
              <View style={styles.empty}>
                <AppText style={styles.emptyTitle}>
                  Trip history unavailable
                </AppText>
                {!!tripComputer && (
                  <Action
                    label="Try again"
                    onPress={() => setRetry(value => value + 1)}
                  />
                )}
              </View>
            ) : (
              <FlatList
                data={history ?? []}
                keyExtractor={item => item.id}
                contentContainerStyle={styles.historyList}
                ListEmptyComponent={
                  <View style={styles.empty}>
                    <View
                      style={[
                        styles.emptyIcon,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                        },
                      ]}
                    >
                      <HudIcon name="drive" color={colors.accent} size={32} />
                    </View>
                    <AppText style={styles.emptyTitle}>
                      {history ? 'No completed trips yet' : 'Loading trips…'}
                    </AppText>
                    {!!history && (
                      <AppText muted style={styles.emptyCopy}>
                        Completed trips will appear here with their distance and
                        driving times.
                      </AppText>
                    )}
                  </View>
                }
                renderItem={({ item }) => (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setDetailId(item.id)}
                    style={({ pressed }) => [
                      styles.tripRow,
                      {
                        borderColor: colors.border,
                        backgroundColor: pressed
                          ? colors.surfaceElevated
                          : colors.surface,
                      },
                    ]}
                  >
                    <View style={styles.historyDate}>
                      <AppText style={styles.historyNumber}>
                        {day(item.startedAt)}
                      </AppText>
                      <AppText muted numberOfLines={1}>
                        {clock(item.startedAt, hour12)} –{' '}
                        {item.endedAt === undefined
                          ? '—'
                          : clock(item.endedAt, hour12)}
                      </AppText>
                    </View>
                    <View style={styles.historyMetric}>
                      <AppText style={styles.historyNumber}>
                        {formatDistance(item.distanceMeters)}
                      </AppText>
                      <AppText muted>km</AppText>
                    </View>
                    <AppText style={styles.historyDuration}>
                      {formatDuration(item.elapsedMs)}
                    </AppText>
                    <View
                      style={[styles.chevron, { borderColor: colors.accent }]}
                    />
                  </Pressable>
                )}
              />
            )}
          </View>
        )}
      </SafeAreaView>
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16 },
  screenWide: { paddingHorizontal: 36 },
  header: {
    minHeight: 104,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  headerCompact: { minHeight: 68 },
  title: {
    fontSize: 35,
    lineHeight: 42,
    fontWeight: '600',
    letterSpacing: -0.8,
    flex: 1,
  },
  titleCompact: { fontSize: 25, lineHeight: 31 },
  back: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1,
  },
  chevron: {
    width: 9,
    height: 9,
    borderTopWidth: 2,
    borderRightWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
  backChevron: { transform: [{ rotate: '-135deg' }], marginLeft: 4 },
  tabs: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderWidth: 1,
    borderRadius: 13,
  },
  tab: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 9,
  },
  action: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 17,
    borderRadius: 10,
    borderWidth: 1,
  },
  error: { marginTop: 10 },
  readoutLayout: { paddingVertical: 24, gap: 24 },
  readoutWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 34 },
  hero: { borderWidth: 1, borderRadius: 20, padding: 24, gap: 22 },
  heroDark: {
    experimental_backgroundImage:
      'linear-gradient(145deg, #162234, #111826 52%, #0B111C)',
  },
  heroLight: {
    experimental_backgroundImage:
      'linear-gradient(145deg, #FFFFFF, #F4F7FB 52%, #E7EDF5)',
  },
  heroWide: { flex: 1.45, padding: 34, minHeight: 426 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusMark: { width: 16, height: 3, borderRadius: 2 },
  distanceBlock: { marginTop: 5 },
  metricLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    letterSpacing: 1.65,
  },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  distance: {
    fontSize: 106,
    lineHeight: 118,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: -3,
    flexShrink: 1,
  },
  distanceCompact: { fontSize: 74, lineHeight: 82 },
  distanceUnit: { fontSize: 28, lineHeight: 35, fontWeight: '500' },
  elapsedBlock: { borderTopWidth: 1, paddingTop: 17, gap: 4 },
  elapsed: {
    fontSize: 51,
    lineHeight: 60,
    fontVariant: ['tabular-nums'],
    fontWeight: '400',
    letterSpacing: -0.7,
  },
  coverage: { gap: 8, marginTop: 7 },
  coverageTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  timeLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  legendItem: { flexDirection: 'row', gap: 7 },
  legendMark: { width: 7, height: 7, borderRadius: 4, marginTop: 6 },
  coverageLabel: { fontSize: 14, lineHeight: 19 },
  secondary: { gap: 0 },
  secondaryWide: { flex: 1, paddingTop: 8 },
  sectionTitle: {
    fontSize: 24,
    lineHeight: 33,
    fontWeight: '600',
    marginBottom: 10,
  },
  stat: {
    minHeight: 50,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    borderBottomWidth: 1,
  },
  statLabel: { fontSize: 16, lineHeight: 23 },
  statValue: {
    fontSize: 22,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
    fontWeight: '500',
  },
  statUnit: { fontSize: 14 },
  finish: {
    marginTop: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  finishHint: { flexShrink: 1, fontSize: 14 },
  history: { flex: 1, paddingTop: 19, gap: 12 },
  historyHeader: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  historyList: { flexGrow: 1, paddingBottom: 20, gap: 8 },
  empty: {
    flex: 1,
    minHeight: 190,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyIcon: {
    width: 66,
    height: 66,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 18,
  },
  emptyTitle: {
    fontSize: 25,
    lineHeight: 32,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyCopy: { maxWidth: 380, textAlign: 'center' },
  tripRow: {
    minHeight: 77,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
  },
  historyDate: { flex: 1, gap: 4 },
  historyMetric: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  historyNumber: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  historyDuration: {
    textAlign: 'right',
    minWidth: 77,
    fontSize: 17,
    lineHeight: 23,
    fontVariant: ['tabular-nums'],
  },
});
