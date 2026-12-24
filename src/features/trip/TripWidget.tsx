import { memo } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import {
  formatDistance,
  formatDuration,
  tripStatus,
  type TripSnapshot,
} from './trips';
import { useTripPreview } from './useTripComputer';

export const TripWidget = memo(function DashboardTripWidget({
  snapshot,
  sceneProgress,
  automatic,
  previewStart,
  onOpen,
}: {
  snapshot: TripSnapshot;
  sceneProgress: Animated.Value;
  automatic: boolean;
  previewStart?: number;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const preview = useTripPreview(previewStart);
  const simulated = __DEV__ && previewStart !== undefined;
  const trip = simulated ? preview : snapshot.active;
  const distance = formatDistance(trip?.distanceMeters ?? 0);
  const elapsed = formatDuration(trip?.elapsedMs ?? 0, true);
  const status = simulated
    ? 'Drive simulation'
    : tripStatus(snapshot, automatic);
  return (
    <Pressable
      testID="trip-widget"
      accessibilityRole="button"
      accessibilityLabel={`Trip Computer, ${status}, ${distance} kilometers, ${elapsed}`}
      accessibilityState={{ disabled: !simulated }}
      disabled={!simulated}
      onPress={onOpen}
      style={({ pressed }) => [styles.widget, pressed && styles.pressed]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.instrumentRule,
          {
            backgroundColor: colors.textMuted,
            opacity: sceneProgress,
          },
        ]}
      />
      <View style={styles.values}>
        <View style={[styles.accent, { backgroundColor: colors.accent }]} />
        <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.value}>
          {distance}
        </AppText>
        <AppText style={styles.unit} muted>
          km
        </AppText>
        <View
          style={[styles.separator, { backgroundColor: colors.textMuted }]}
        />
        <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.value}>
          {elapsed}
        </AppText>
      </View>
      <AppText
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.status}
        muted
      >
        {status}
      </AppText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  widget: {
    minHeight: 48,
    paddingHorizontal: 9,
    paddingVertical: 5,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  instrumentRule: {
    position: 'absolute',
    top: 0,
    width: '57%',
    height: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.75 },
  values: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 4,
    maxWidth: '100%',
  },
  value: {
    fontSize: 19,
    lineHeight: 23,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    flexShrink: 1,
  },
  unit: { fontSize: 12, lineHeight: 16 },
  separator: { width: 1, height: 14, alignSelf: 'center', marginHorizontal: 3 },
  accent: {
    width: 3,
    height: 11,
    alignSelf: 'center',
    borderRadius: 2,
    marginRight: 3,
  },
  status: { fontSize: 12, lineHeight: 16, marginTop: 1 },
});
