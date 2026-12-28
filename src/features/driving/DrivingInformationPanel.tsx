import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, touchTarget } from '../../design-system/tokens';
import type { LauncherPreferences } from '../settings/preferences';
import {
  cardinalDirection,
  normalizeDegrees,
  positionLabels,
  shortestTurn,
  type DrivingInformation,
} from './drivingInformation';

type Options = Pick<
  LauncherPreferences,
  'showCompass' | 'showElevation' | 'showGpsStatus'
>;

type Props = Options & {
  information: DrivingInformation;
  active: boolean;
  sceneProgress: Animated.Value;
  compact: boolean;
  narrow: boolean;
  stacked: boolean;
  reducedMotion: boolean;
  preview: boolean;
  onResolveStatus?: () => void;
  actionLabel?: string;
};

const marks = Array.from({ length: 16 }, (_, index) => index * 22.5);

function Compass({
  course,
  compact,
  narrow,
  reducedMotion,
}: {
  course: DrivingInformation['course'];
  compact: boolean;
  narrow: boolean;
  reducedMotion: boolean;
}) {
  const { colors, mode } = useTheme();
  const readoutShadow =
    mode === 'dark' ? styles.readoutDark : styles.readoutLight;
  const degrees = course?.degrees;
  const dialSize = narrow ? 44 : compact ? 58 : 72;
  const arm = Math.round(dialSize * 0.28);
  const rotor = useRef(new Animated.Value(degrees ?? 0)).current;
  const target = useRef(degrees);
  const rotate = useMemo(
    () =>
      rotor.interpolate({
        inputRange: [0, 360],
        outputRange: ['0deg', '360deg'],
      }),
    [rotor],
  );

  useEffect(() => {
    const previous = target.current;
    if (degrees === undefined || previous === undefined || reducedMotion) {
      target.current = degrees;
      rotor.setValue(degrees ?? 0);
      return;
    }
    const turn = shortestTurn(previous, degrees);
    if (Math.abs(turn) < 0.75) return;
    target.current = previous + turn;
    const animation = Animated.timing(rotor, {
      toValue: target.current,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [degrees, reducedMotion, rotor]);

  const direction =
    degrees === undefined ? undefined : cardinalDirection(degrees);
  const angle =
    degrees === undefined ? '—' : `${normalizeDegrees(Math.round(degrees))}°`;
  const courseLabel = !course
    ? 'No course'
    : course.live
    ? course.accuracyUnknown
      ? 'Course est.'
      : 'Course'
    : 'Last course';
  const needleColor = course?.live ? colors.accent : colors.textSecondary;

  return (
    <View
      accessible
      accessibilityLabel={
        course
          ? `${courseLabel}, ${direction}, ${angle}${
              course.accuracyUnknown ? ', bearing accuracy unknown' : ''
            }`
          : 'Course unavailable'
      }
      style={[styles.compass, narrow && styles.narrowCompass]}
    >
      <View style={[styles.dial, { width: dialSize, height: dialSize }]}>
        <View style={[styles.track, { borderColor: colors.glassBorder }]} />
        {marks.map(mark => (
          <View
            key={mark}
            style={[
              styles.markTrack,
              { transform: [{ rotate: `${mark}deg` }] },
            ]}
          >
            <View
              style={[
                styles.mark,
                mark % 90 === 0 && styles.cardinalMark,
                mark === 0 && styles.northMark,
                {
                  backgroundColor:
                    mark === 0
                      ? colors.accent
                      : mark % 90 === 0
                      ? colors.textSecondary
                      : colors.textMuted,
                },
              ]}
            />
          </View>
        ))}
        {course && (
          <Animated.View
            style={[styles.markTrack, { transform: [{ rotate }] }]}
          >
            <View
              style={[
                styles.needle,
                {
                  borderBottomWidth: arm,
                  borderBottomColor: needleColor,
                },
              ]}
            />
            <View
              style={[
                styles.counterweight,
                { borderTopColor: colors.textSecondary },
              ]}
            />
          </Animated.View>
        )}
        <View
          style={[
            styles.pivot,
            {
              backgroundColor: course ? needleColor : colors.textMuted,
              borderColor: colors.canvasBase,
            },
          ]}
        />
      </View>
      <View
        style={[
          styles.heading,
          compact && styles.compactHeading,
          narrow && styles.narrowHeading,
        ]}
      >
        <View style={styles.measurement}>
          <AppText
            style={[
              styles.primary,
              compact && styles.compactPrimary,
              narrow && styles.narrowPrimary,
              readoutShadow,
            ]}
          >
            {angle}
          </AppText>
          {direction && (
            <AppText
              style={[styles.direction, readoutShadow, { color: needleColor }]}
            >
              {direction}
            </AppText>
          )}
        </View>
        <AppText
          variant="caption"
          muted
          numberOfLines={1}
          style={[styles.caption, readoutShadow]}
        >
          {courseLabel}
        </AppText>
      </View>
    </View>
  );
}

export const DrivingInformationPanel = memo(function DrivingInstrument({
  information,
  active,
  sceneProgress,
  compact,
  narrow,
  stacked,
  reducedMotion,
  preview,
  showCompass,
  showElevation,
  showGpsStatus,
  onResolveStatus,
  actionLabel,
}: Props) {
  const { colors, mode } = useTheme();
  const readoutShadow =
    mode === 'dark' ? styles.readoutDark : styles.readoutLight;
  const [showAccuracy, setShowAccuracy] = useState(false);
  const {
    status,
    course,
    elevationM,
    elevationAccuracyUnknown,
    horizontalAccuracyM,
  } = information;
  const accuracyAvailable =
    status === 'available' && horizontalAccuracyM !== undefined;
  useEffect(() => {
    if (!accuracyAvailable || !active || !showGpsStatus) setShowAccuracy(false);
  }, [accuracyAvailable, active, showGpsStatus]);
  const animationStyle = useMemo(
    () => ({
      opacity: sceneProgress.interpolate({
        inputRange: [0, 0.33, 1],
        outputRange: [0, 0, 1],
        extrapolate: 'clamp',
      }),
      transform: [
        {
          translateY: sceneProgress.interpolate({
            inputRange: [0, 1],
            outputRange: [-9, 0],
          }),
        },
      ],
    }),
    [sceneProgress],
  );

  const accuracyVisible = showAccuracy && accuracyAvailable;
  const statusLabel = preview ? 'GPS preview' : positionLabels[status];
  const accuracyLabel = `Horizontal position accuracy approximately ${horizontalAccuracyM} meters`;
  const statusText = accuracyVisible
    ? `±${horizontalAccuracyM} m accuracy`
    : statusLabel;
  const statusAction = accuracyAvailable
    ? () => setShowAccuracy(value => !value)
    : onResolveStatus;
  const statusContent = (
    <>
      <View
        style={[
          styles.signal,
          status === 'waiting' && styles.acquiring,
          {
            backgroundColor:
              status === 'available' ? colors.accent : colors.textMuted,
          },
        ]}
      />
      <AppText
        muted
        variant="caption"
        numberOfLines={2}
        style={[styles.statusText, readoutShadow]}
      >
        {statusText}
      </AppText>
      {!!statusAction && (
        <View style={[styles.chevron, { borderColor: colors.textSecondary }]} />
      )}
    </>
  );
  const stackStatus = stacked && showElevation && showGpsStatus;
  const elevationLabel =
    elevationM === undefined
      ? 'GPS elevation unavailable'
      : `GPS elevation approximately ${elevationM} meters, WGS84 ellipsoid${
          elevationAccuracyUnknown ? ', vertical accuracy unknown' : ''
        }`;

  return (
    <Animated.View
      testID="driving-information"
      pointerEvents={active ? 'box-none' : 'none'}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[
        styles.instrument,
        compact && styles.compactInstrument,
        narrow && styles.narrowInstrument,
        stackStatus && styles.stackedInstrument,
        animationStyle,
      ]}
    >
      {showCompass && (
        <Compass
          course={course}
          compact={compact}
          narrow={narrow}
          reducedMotion={reducedMotion}
        />
      )}
      {(showElevation || showGpsStatus) && (
        <View
          style={[
            styles.secondary,
            compact && styles.compactInstrument,
            stacked && styles.stackedSecondary,
            stackStatus &&
              showCompass &&
              !narrow &&
              styles.stackedElevationAlignment,
          ]}
        >
          {showElevation && (
            <View
              accessible
              accessibilityLabel={elevationLabel}
              style={styles.elevation}
            >
              <View style={styles.measurement}>
                {elevationM !== undefined && (
                  <AppText muted style={[styles.unit, readoutShadow]}>
                    ≈
                  </AppText>
                )}
                <AppText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[
                    styles.primary,
                    compact && styles.compactPrimary,
                    narrow && styles.narrowPrimary,
                    styles.elevationValue,
                    readoutShadow,
                  ]}
                >
                  {elevationM === undefined ? '—' : elevationM}
                </AppText>
                {elevationM !== undefined && (
                  <AppText muted style={[styles.unit, readoutShadow]}>
                    m
                  </AppText>
                )}
              </View>
              <AppText
                muted
                variant="caption"
                style={[styles.caption, readoutShadow]}
              >
                {elevationM === undefined
                  ? 'No elevation'
                  : elevationAccuracyUnknown
                  ? 'GPS elevation est.'
                  : 'GPS elevation'}
              </AppText>
            </View>
          )}
          {showGpsStatus && (
            <View
              importantForAccessibility={
                statusAction ? 'no-hide-descendants' : 'auto'
              }
              style={[styles.status, stackStatus && styles.stackedStatus]}
            >
              {statusContent}
            </View>
          )}
          {showGpsStatus && !!statusAction && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                accuracyVisible
                  ? `${statusLabel}, ${accuracyLabel}`
                  : statusLabel
              }
              accessibilityHint={
                accuracyAvailable
                  ? accuracyVisible
                    ? 'Shows GPS status'
                    : 'Shows horizontal position accuracy'
                  : actionLabel
              }
              onPress={statusAction}
              android_ripple={{ color: colors.glassBorder }}
              style={[
                styles.statusTouch,
                !stackStatus && styles.statusTouchInline,
              ]}
            />
          )}
        </View>
      )}
    </Animated.View>
  );
});

const statusWidth = 120;

const styles = StyleSheet.create({
  instrument: { flexDirection: 'row', alignItems: 'center', gap: 22 },
  compactInstrument: { gap: 18 },
  narrowInstrument: { gap: 13 },
  stackedInstrument: { alignItems: 'flex-start', marginTop: -4 },
  compass: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  narrowCompass: { gap: 8 },
  dial: { alignItems: 'center', justifyContent: 'center' },
  track: {
    position: 'absolute',
    inset: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
  },
  markTrack: { ...StyleSheet.absoluteFill, alignItems: 'center' },
  mark: { width: 1, height: 4, marginTop: 2, borderRadius: 1 },
  cardinalMark: { width: 1.5, height: 7, marginTop: 1 },
  northMark: { width: 2.5, height: 9, marginTop: 0 },
  needle: {
    position: 'absolute',
    bottom: '50%',
    width: 0,
    height: 0,
    borderLeftWidth: 6.5,
    borderRightWidth: 6.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  counterweight: {
    position: 'absolute',
    top: '50%',
    width: 0,
    height: 0,
    borderLeftWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopWidth: 11,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    opacity: 0.8,
  },
  pivot: { width: 7, height: 7, borderRadius: 4, borderWidth: 1 },
  heading: { width: 93 },
  compactHeading: { width: 88 },
  narrowHeading: { width: 77 },
  measurement: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  primary: {
    fontSize: 33,
    lineHeight: 38,
    fontVariant: ['tabular-nums'],
    fontWeight: '500',
    letterSpacing: -1,
  },
  compactPrimary: { fontSize: 29, lineHeight: 34 },
  narrowPrimary: { fontSize: 24, lineHeight: 29 },
  direction: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 0.25,
  },
  caption: { fontSize: 13, lineHeight: 18, letterSpacing: 0.15 },
  unit: { fontSize: 15, lineHeight: 18, fontWeight: '500' },
  elevation: { width: 100 },
  elevationValue: { flexShrink: 1 },
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
    minHeight: touchTarget.minimum,
  },
  stackedSecondary: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 0,
  },
  stackedElevationAlignment: { paddingTop: 3 },
  status: {
    width: statusWidth,
    minHeight: touchTarget.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  stackedStatus: { minHeight: 23 },
  statusText: {
    fontSize: 13,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  acquiring: { opacity: 0.65 },
  signal: { width: 5, height: 5, borderRadius: 3 },
  chevron: {
    width: 5,
    height: 5,
    transform: [{ rotate: '45deg' }],
    borderTopWidth: 1,
    borderRightWidth: 1,
  },
  statusTouch: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  statusTouchInline: { left: 'auto', width: statusWidth },
  readoutDark: { textShadowColor: 'rgba(4,12,28,0.8)', textShadowRadius: 4 },
  readoutLight: {
    textShadowColor: 'rgba(245,250,255,0.8)',
    textShadowRadius: 4,
  },
});
