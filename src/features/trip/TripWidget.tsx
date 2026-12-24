import { memo } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { formatDistance, formatDuration, tripStatus } from './trips';
import { useTripPreview, useTripSnapshot } from './useTripComputer';

export const TripWidget = memo(function DashboardTripWidget({
  showroom,
  sceneProgress,
  automatic,
  previewStart,
  onOpen,
}: {
  showroom: boolean;
  sceneProgress: Animated.Value;
  automatic: boolean;
  previewStart?: number;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const snapshot = useTripSnapshot();
  const preview = useTripPreview(previewStart);
  const simulated = __DEV__ && previewStart !== undefined;
  const trip = simulated ? preview : snapshot.active;
  const distance = formatDistance(trip?.distanceMeters ?? 0);
  const elapsed = formatDuration(trip?.elapsedMs ?? 0, true);
  const status = simulated
    ? 'Drive simulation'
    : tripStatus(snapshot, automatic);
  const canOpen = showroom || simulated;
  return (
    <Pressable
      testID="trip-widget"
      accessibilityRole="button"
      accessibilityLabel={`Trip Computer, ${status}, ${distance} kilometers, ${elapsed}`}
      accessibilityState={{ disabled: !canOpen }}
      disabled={!canOpen}
      onPress={onOpen}
      style={({ pressed }) => [styles.widget, pressed && styles.pressed]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.surface,
          {
            backgroundColor: colors.glassSurfaceStrong,
            opacity: sceneProgress.interpolate({
              inputRange: [0, 1],
              outputRange: [0.96, 0],
            }),
            transform: [
              {
                scaleX: sceneProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.9],
                }),
              },
            ],
          },
        ]}
      />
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
  surface: { borderRadius: 28 },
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
