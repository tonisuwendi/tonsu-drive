import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  PanResponder,
  Platform,
  processColor,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  View,
  type LayoutChangeEvent,
  type ViewProps,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { formatDurationMs, formatPositionMs } from '../musicFormat';

type NativeWaveProps = ViewProps & {
  positionMs: number;
  durationMs: number;
  playing: boolean;
  buffering: boolean;
  seeking: boolean;
  seekFraction: number;
  reducedMotion: boolean;
  compact: boolean;
  palette: {
    active: ReturnType<typeof processColor>;
    track: ReturnType<typeof processColor>;
    thumb: ReturnType<typeof processColor>;
  };
};

const VIEW_NAME = 'TonsuWaveProgress';
const NativeWaveProgress =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(VIEW_NAME)
    ? requireNativeComponent<NativeWaveProps>(VIEW_NAME)
    : null;

const HORIZONTAL_INSET = 10;

export type WaveProgressBarProps = {
  positionMs: number;
  durationMs?: number;
  playing: boolean;
  buffering: boolean;
  canSeek: boolean;
  reducedMotion?: boolean;
  accentColor?: string;
  compact?: boolean;
  showTimestamps?: boolean;
  onSeek?: (positionMs: number) => void;
};

export function WaveProgressBar({
  positionMs,
  durationMs,
  playing,
  buffering,
  canSeek,
  reducedMotion = false,
  accentColor,
  compact = false,
  showTimestamps = true,
  onSeek,
}: WaveProgressBarProps) {
  const { colors, mode } = useTheme();
  const validDuration =
    durationMs !== undefined && Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : 0;
  const seekEnabled = Boolean(onSeek && canSeek && validDuration > 0);

  const [trackWidth, setTrackWidth] = useState(0);
  const trackWidthRef = useRef(0);
  const trackLeftRef = useRef(0);
  const containerRef = useRef<ComponentRef<typeof View>>(null);

  const [seeking, setSeeking] = useState(false);
  const [seekFraction, setSeekFraction] = useState(0);
  const seekFractionRef = useRef(0);

  // Brief optimistic hold after releasing a seek so the playhead never snaps back
  // while ExoPlayer processes the async seek command.
  const [pendingSeekMs, setPendingSeekMs] = useState<number | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Local 1s text ticker for the elapsed clock so the label stays in sync with
  // the 60fps native wave between 1.5s native snapshots.
  const [displaySeconds, setDisplaySeconds] = useState(() =>
    Math.floor(Math.max(0, positionMs) / 1000),
  );
  const anchorRef = useRef({ positionMs, time: Date.now() });

  useEffect(() => {
    anchorRef.current = { positionMs, time: Date.now() };
    setDisplaySeconds(Math.floor(Math.max(0, positionMs) / 1000));
    setPendingSeekMs(prev => {
      if (prev === null) return null;
      return Math.abs(positionMs - prev) < 1800 ? null : prev;
    });
  }, [positionMs]);

  useEffect(() => {
    if (!playing || buffering || seeking) return;
    const interval = setInterval(() => {
      const elapsed = Date.now() - anchorRef.current.time;
      const raw = anchorRef.current.positionMs + elapsed;
      const estimated = validDuration > 0 ? Math.min(validDuration, raw) : raw;
      setDisplaySeconds(Math.floor(Math.max(0, estimated) / 1000));
    }, 500);
    return () => clearInterval(interval);
  }, [playing, buffering, seeking, validDuration]);

  useEffect(() => {
    return () => {
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    };
  }, []);

  const effectivePositionMs =
    pendingSeekMs !== null ? pendingSeekMs : Math.max(0, positionMs);

  const durationRef = useRef(validDuration);
  durationRef.current = validDuration;
  const seekEnabledRef = useRef(seekEnabled);
  seekEnabledRef.current = seekEnabled;
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;

  const fractionFromX = useCallback((localX: number) => {
    const usable = Math.max(1, trackWidthRef.current - HORIZONTAL_INSET * 2);
    return Math.max(0, Math.min(1, (localX - HORIZONTAL_INSET) / usable));
  }, []);

  const commitSeek = useCallback((fraction: number) => {
    const dur = durationRef.current;
    if (!seekEnabledRef.current || dur <= 0) return;
    const targetMs = Math.round(fraction * dur);
    setPendingSeekMs(targetMs);
    setDisplaySeconds(Math.floor(targetMs / 1000));
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    pendingTimer.current = setTimeout(() => setPendingSeekMs(null), 900);
    onSeekRef.current?.(targetMs);
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => seekEnabledRef.current,
        onMoveShouldSetPanResponder: () => seekEnabledRef.current,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: event => {
          if (!seekEnabledRef.current) return;
          containerRef.current?.measureInWindow(x => {
            trackLeftRef.current = x;
          });
          const f = fractionFromX(event.nativeEvent.locationX);
          seekFractionRef.current = f;
          setSeekFraction(f);
          setSeeking(true);
        },
        onPanResponderMove: (event, gestureState) => {
          if (!seekEnabledRef.current) return;
          const localX =
            trackLeftRef.current > 0
              ? gestureState.moveX - trackLeftRef.current
              : event.nativeEvent.locationX;
          const f = fractionFromX(localX);
          seekFractionRef.current = f;
          setSeekFraction(f);
        },
        onPanResponderRelease: () => {
          setSeeking(false);
          commitSeek(seekFractionRef.current);
        },
        onPanResponderTerminate: () => {
          setSeeking(false);
        },
      }),
    [commitSeek, fractionFromX],
  );

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    trackWidthRef.current = w;
    setTrackWidth(w);
    containerRef.current?.measureInWindow(x => {
      trackLeftRef.current = x;
    });
  }, []);

  const activeHex = accentColor ?? colors.accent;
  const trackHex =
    mode === 'dark' ? 'rgba(245, 247, 250, 0.24)' : 'rgba(16, 24, 36, 0.18)';
  const thumbHex = mode === 'dark' ? '#FFFFFF' : activeHex;
  const nativePalette = useMemo(
    () => ({
      active: processColor(activeHex),
      track: processColor(trackHex),
      thumb: processColor(thumbHex),
    }),
    [activeHex, thumbHex, trackHex],
  );

  const shownPositionMs = seeking
    ? Math.round(seekFraction * validDuration)
    : pendingSeekMs !== null
    ? pendingSeekMs
    : displaySeconds * 1000;

  const fallbackFraction = seeking
    ? seekFraction
    : validDuration > 0
    ? Math.max(0, Math.min(1, effectivePositionMs / validDuration))
    : 0;

  const totalLabel = formatDurationMs(validDuration);

  return (
    <View style={styles.root}>
      <View
        ref={containerRef}
        collapsable={false}
        onLayout={handleLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Playback progress"
        accessibilityState={{ disabled: !seekEnabled }}
        accessibilityValue={
          validDuration > 0
            ? {
                min: 0,
                max: Math.ceil(validDuration / 1000),
                now: Math.floor(shownPositionMs / 1000),
                text: `${formatPositionMs(shownPositionMs)} of ${totalLabel}`,
              }
            : { text: 'Duration unavailable' }
        }
        accessibilityActions={
          seekEnabled ? [{ name: 'increment' }, { name: 'decrement' }] : []
        }
        onAccessibilityAction={event => {
          if (!seekEnabled || validDuration <= 0) return;
          const step =
            event.nativeEvent.actionName === 'increment' ? 10000 : -10000;
          const next = Math.max(
            0,
            Math.min(validDuration, effectivePositionMs + step),
          );
          commitSeek(next / validDuration);
        }}
        style={[styles.touchZone, compact && styles.touchZoneCompact]}
        {...panResponder.panHandlers}
      >
        {NativeWaveProgress ? (
          <NativeWaveProgress
            pointerEvents="none"
            style={[styles.nativeCanvas, compact && styles.nativeCanvasCompact]}
            positionMs={effectivePositionMs}
            durationMs={validDuration}
            playing={playing}
            buffering={buffering}
            seeking={seeking}
            seekFraction={seekFraction}
            reducedMotion={reducedMotion}
            compact={compact}
            palette={nativePalette}
          />
        ) : (
          <View
            pointerEvents="none"
            testID="wave-progress-fallback"
            style={[
              styles.fallbackTrackWrap,
              compact && styles.fallbackTrackWrapCompact,
            ]}
          >
            <View
              style={[styles.fallbackTrack, { backgroundColor: trackHex }]}
            />
            {validDuration > 0 && trackWidth >= 0 && (
              <>
                <View
                  style={[
                    styles.fallbackActive,
                    {
                      width: `${fallbackFraction * 100}%`,
                      backgroundColor: activeHex,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.fallbackThumb,
                    {
                      left: `${fallbackFraction * 100}%`,
                      backgroundColor: thumbHex,
                    },
                  ]}
                />
              </>
            )}
          </View>
        )}
      </View>

      {showTimestamps && (
        <View style={styles.times}>
          <AppText
            variant="caption"
            style={[
              styles.timeText,
              {
                color: seeking ? colors.textPrimary : colors.textSecondary,
              },
            ]}
          >
            {validDuration > 0 || shownPositionMs > 0 || playing
              ? formatPositionMs(shownPositionMs)
              : '—:—'}
          </AppText>
          <AppText variant="caption" muted style={styles.timeText}>
            {totalLabel ?? '—:—'}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  touchZone: {
    height: 52,
    justifyContent: 'center',
    marginHorizontal: -HORIZONTAL_INSET,
    alignSelf: 'stretch',
  },
  touchZoneCompact: {
    height: 34,
  },
  nativeCanvas: {
    width: '100%',
    height: 36,
  },
  nativeCanvasCompact: {
    height: 22,
  },
  fallbackTrackWrap: {
    height: 24,
    marginHorizontal: HORIZONTAL_INSET,
    justifyContent: 'center',
  },
  fallbackTrackWrapCompact: {
    height: 14,
  },
  fallbackTrack: {
    height: 3.5,
    borderRadius: 2,
    width: '100%',
  },
  fallbackActive: {
    position: 'absolute',
    left: 0,
    height: 3.5,
    borderRadius: 2,
  },
  fallbackThumb: {
    position: 'absolute',
    width: 4,
    height: 18,
    borderRadius: 2,
    marginLeft: -2,
  },
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -4,
  },
  timeText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
