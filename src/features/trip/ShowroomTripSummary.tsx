import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { ShowroomPanel } from '../dashboard/components/GlassPanel';
import { HudIcon } from '../dashboard/components/HudIcon';
import type { TripTab } from './TripComputerScreen';
import {
  formatDistance,
  formatDuration,
  tripComputer,
  type Trip,
  type TripSnapshot,
} from './trips';

export function ShowroomTripSummary({
  snapshot,
  enabled,
  compact,
  onOpen,
}: {
  snapshot: TripSnapshot;
  enabled: boolean;
  compact: boolean;
  onOpen: (tab: TripTab) => void;
}) {
  const { colors } = useTheme();
  const { active, historyRevision } = snapshot;
  const hasActiveTrip = !!active;
  const [history, setHistory] = useState<{
    revision: number;
    latest: Trip | null;
  }>();
  useEffect(() => {
    if (!enabled || hasActiveTrip || !tripComputer) return;
    let current = true;
    tripComputer
      .getHistory()
      .then(payload => {
        if (!current) return;
        // The native store returns completed trips newest first.
        const [latest] = JSON.parse(payload) as Trip[];
        setHistory({ revision: historyRevision, latest: latest ?? null });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [enabled, hasActiveTrip, historyRevision]);

  const latest =
    history?.revision === historyRevision ? history.latest : undefined;
  const trip = active ?? latest;
  const tab = !active && latest ? 'history' : 'current';
  const title = active
    ? 'Current Trip'
    : latest
    ? 'Last Trip'
    : 'Trip Computer';
  const distance = trip ? formatDistance(trip.distanceMeters) : undefined;
  const elapsed = trip ? formatDuration(trip.elapsedMs, true) : undefined;
  const emptyMessage =
    latest === null ? 'No trips recorded' : 'View recorded trips';

  return (
    <ShowroomPanel>
      <Pressable
        testID="showroom-trip-summary"
        accessibilityRole="button"
        accessibilityLabel={
          trip
            ? `${title}, ${distance} kilometers, ${elapsed} elapsed`
            : `${title}, ${emptyMessage}`
        }
        accessibilityHint="Opens Trip Computer"
        disabled={!enabled}
        onPress={() => onOpen(tab)}
        style={({ pressed }) => [
          styles.summary,
          compact && styles.compact,
          pressed && { backgroundColor: colors.glassHighlight },
        ]}
      >
        <View style={styles.header}>
          <View
            style={[
              styles.icon,
              compact && styles.compactIcon,
              { backgroundColor: colors.glassHighlight },
            ]}
          >
            <HudIcon
              name="drive"
              size={compact ? 15 : 18}
              color={colors.accent}
            />
          </View>
          <View style={styles.summaryCopy}>
            <AppText
              variant="label"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={styles.title}
            >
              {title}
            </AppText>
            {!trip && (
              <AppText
                variant="caption"
                muted
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.empty}
              >
                {emptyMessage}
              </AppText>
            )}
          </View>
          <View
            style={[styles.chevron, { borderColor: colors.textSecondary }]}
          />
        </View>
        {trip ? (
          <View style={[styles.metrics, { borderColor: colors.glassBorder }]}>
            <View style={styles.distance}>
              <AppText
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.value, compact && styles.compactValue]}
              >
                {distance}
              </AppText>
              <AppText variant="caption" muted>
                km
              </AppText>
            </View>
            <AppText
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.value,
                compact && styles.compactValue,
                styles.elapsed,
              ]}
            >
              {elapsed}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    </ShowroomPanel>
  );
}

const styles = StyleSheet.create({
  summary: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 5,
    minHeight: 64,
    justifyContent: 'center',
  },
  compact: { paddingHorizontal: 8, paddingVertical: 6, gap: 3, minHeight: 52 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactIcon: { width: 20, height: 20, borderRadius: 7, marginRight: -4 },
  summaryCopy: { flex: 1, gap: 1 },
  title: { fontSize: 14, lineHeight: 18 },
  chevron: {
    width: 7,
    height: 7,
    marginRight: 3,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
    transform: [{ rotate: '45deg' }],
  },
  metrics: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
  },
  distance: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  value: {
    flexShrink: 1,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.25,
  },
  compactValue: { fontSize: 17, lineHeight: 22 },
  elapsed: { flex: 1, textAlign: 'right' },
  empty: { fontSize: 12, lineHeight: 16 },
});
