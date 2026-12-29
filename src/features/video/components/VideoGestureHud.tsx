import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing } from '../../../design-system/tokens';
import {
  MusicIcon,
  type MusicIconName,
} from '../../music/components/MusicIcon';
import type { VideoGestureEvent } from '../../playback/VideoSurfaceView';
import { formatPositionMs } from '../../music/musicFormat';

type Feedback = Exclude<VideoGestureEvent, { kind: 'tap' | 'hide' }>;

export interface VideoGestureHudHandle {
  update: (event: VideoGestureEvent) => void;
}

export function VideoGestureHud({
  ref,
  reducedMotion,
  transportVisible,
}: {
  ref: Ref<VideoGestureHudHandle>;
  reducedMotion: boolean;
  transportVisible: boolean;
}) {
  const { colors } = useTheme();
  const [feedback, setFeedback] = useState<VideoGestureEvent>();
  const opacity = useRef(new Animated.Value(0)).current;
  const shift = useRef(new Animated.Value(0)).current;

  useImperativeHandle(
    ref,
    () => ({
      update(event) {
        if (event.kind === 'tap') return;
        opacity.stopAnimation();
        if (event.kind === 'hide') {
          if (reducedMotion) {
            setFeedback(undefined);
            return;
          }
          Animated.timing(opacity, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
            isInteraction: false,
          }).start(({ finished }) => {
            if (finished) setFeedback(undefined);
          });
          return;
        }
        opacity.setValue(1);
        setFeedback(event);
        if (
          !reducedMotion &&
          (event.kind === 'backward' || event.kind === 'forward')
        ) {
          shift.setValue(event.kind === 'backward' ? 10 : -10);
          Animated.timing(shift, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
            isInteraction: false,
          }).start();
        } else {
          shift.setValue(0);
        }
      },
    }),
    [opacity, reducedMotion, shift],
  );

  useEffect(
    () => () => {
      opacity.stopAnimation();
      shift.stopAnimation();
    },
    [opacity, shift],
  );

  if (!feedback || feedback.kind === 'tap' || feedback.kind === 'hide')
    return null;

  return (
    <View
      pointerEvents="none"
      style={styles.layer}
      importantForAccessibility="no-hide-descendants"
    >
      <HudContent
        feedback={feedback}
        opacity={opacity}
        shift={shift}
        accent={colors.accent}
        transportVisible={transportVisible}
      />
    </View>
  );
}

function HudContent({
  feedback,
  opacity,
  shift,
  accent,
  transportVisible,
}: {
  feedback: Feedback;
  opacity: Animated.Value;
  shift: Animated.Value;
  accent: string;
  transportVisible: boolean;
}) {
  const { kind } = feedback;
  const doubleTap = kind === 'backward' || kind === 'forward';
  const centered = kind === 'seek';
  const volume = kind === 'volume' || kind === 'volumeUnavailable';
  const right = volume || kind === 'forward';
  const icon: MusicIconName =
    kind === 'dim'
      ? 'moon'
      : kind === 'backward'
      ? 'prev'
      : kind === 'forward'
      ? 'next'
      : kind === 'seek'
      ? 'playNext'
      : 'sun';
  const label =
    kind === 'dim'
      ? 'Extra Dim'
      : kind === 'volume'
      ? 'Volume'
      : kind === 'volumeUnavailable'
      ? 'Android media volume unavailable'
      : kind === 'brightnessUnavailable'
      ? 'Brightness unavailable'
      : 'Brightness';

  return (
    <Animated.View
      testID="video-gesture-hud"
      style={[
        styles.hud,
        centered ? styles.center : right ? styles.right : styles.left,
        centered && transportVisible && styles.belowTransport,
        { opacity, transform: [{ translateX: shift }] },
      ]}
    >
      {volume ? (
        <View style={styles.speaker}>
          <View style={styles.speakerBody} />
          <View style={styles.speakerCone} />
          {kind === 'volumeUnavailable' || feedback.percent === 0 ? (
            <AppText style={styles.speakerMute}>×</AppText>
          ) : (
            <>
              <View style={[styles.speakerWave, styles.innerWave]} />
              <View style={[styles.speakerWave, styles.outerWave]} />
            </>
          )}
        </View>
      ) : (
        <MusicIcon name={icon} size={21} color="#F5F7FA" />
      )}
      {kind === 'seek' ? (
        <>
          <AppText style={styles.value}>
            {formatPositionMs(feedback.targetMs)}
          </AppText>
          <AppText style={styles.secondary}>
            {feedback.deltaMs < 0 ? '−' : '+'}
            {Math.round(Math.abs(feedback.deltaMs) / 1000)} seconds
          </AppText>
          <AppText variant="caption" style={styles.secondary}>
            {formatPositionMs(feedback.durationMs)} total
          </AppText>
        </>
      ) : doubleTap ? (
        <AppText style={styles.value}>
          {kind === 'backward' ? '−' : '+'}10 seconds
        </AppText>
      ) : (
        <>
          {'percent' in feedback && (
            <>
              <View style={styles.meter}>
                <View
                  style={[
                    styles.meterFill,
                    {
                      height: `${feedback.percent}%`,
                      backgroundColor: accent,
                    },
                  ]}
                />
              </View>
              <AppText style={styles.value}>
                {kind === 'dim' && feedback.percent === 100
                  ? 'Max'
                  : `${feedback.percent}%`}
              </AppText>
              {kind === 'dim' && (
                <AppText variant="caption" style={styles.secondary}>
                  Software dimming
                </AppText>
              )}
            </>
          )}
          <AppText style={styles.secondary}>{label}</AppText>
          {volume && feedback.volumeDetail && (
            <AppText variant="caption" style={styles.secondary}>
              {feedback.volumeDetail}
            </AppText>
          )}
        </>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
  },
  hud: {
    alignItems: 'center',
    minWidth: 100,
    maxWidth: 180,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    backgroundColor: 'rgba(9, 13, 21, 0.91)',
    gap: spacing.xxs,
  },
  center: { alignSelf: 'center' },
  belowTransport: { marginTop: 140 },
  left: { alignSelf: 'flex-start', marginLeft: spacing.xl },
  right: { alignSelf: 'flex-end', marginRight: spacing.xl },
  value: {
    color: '#F5F7FA',
    fontSize: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  secondary: { color: '#C9D1DF', fontSize: 13 },
  meter: {
    height: 72,
    width: 6,
    marginVertical: spacing.xxs,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: radius.pill,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  meterFill: { width: '100%', borderRadius: radius.pill },
  speaker: { width: 24, height: 22, justifyContent: 'center' },
  speakerBody: {
    width: 5,
    height: 8,
    borderRadius: 1,
    backgroundColor: '#F5F7FA',
  },
  speakerCone: {
    position: 'absolute',
    left: 4,
    borderTopWidth: 8,
    borderBottomWidth: 8,
    borderRightWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: '#F5F7FA',
  },
  speakerWave: {
    position: 'absolute',
    left: 13,
    borderRightWidth: 1.5,
    borderRightColor: '#F5F7FA',
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
  },
  innerWave: { width: 5, height: 12 },
  outerWave: { width: 10, height: 19 },
  speakerMute: {
    position: 'absolute',
    left: 15,
    color: '#F5F7FA',
    fontSize: 13,
  },
});
