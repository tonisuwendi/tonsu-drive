import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  PanResponder,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { useVideoProgress } from '../VideoContext';
import { formatPositionMs, formatVideoDuration } from '../videoFormat';

const HORIZONTAL_INSET = 8;

type Props = {
  entryId?: string | null;
  hasMedia?: boolean;
  compact?: boolean;
  onSeek: (positionMs: number) => void;
  onScrubbingChange?: (scrubbing: boolean) => void;
};

/**
 * Clean, straight automotive video seek bar isolated to VideoProgressContext
 * so 1.5s progress ticks never rerender the fullscreen video player or queue.
 */
function VideoSeekBarComponent({
  entryId,
  hasMedia = true,
  compact = false,
  onSeek,
  onScrubbingChange,
}: Props) {
  const { colors } = useTheme();
  const progress = useVideoProgress();

  const validDuration =
    progress.duration !== undefined &&
    Number.isFinite(progress.duration) &&
    progress.duration > 0
      ? progress.duration
      : 0;
  const seekEnabled = Boolean(progress.canSeek && validDuration > 0);

  const trackWidthRef = useRef(0);
  const trackLeftRef = useRef(0);
  const containerRef = useRef<ComponentRef<typeof View>>(null);

  const [seeking, setSeeking] = useState(false);
  const [seekFraction, setSeekFraction] = useState(0);
  const seekFractionRef = useRef(0);
  const [pendingSeekMs, setPendingSeekMs] = useState<number | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [displayMs, setDisplayMs] = useState(() =>
    Math.max(0, progress.position),
  );
  const anchorRef = useRef({
    position: progress.position,
    time: Date.now(),
  });

  // Cancel stale scrub or optimistic hold immediately when active queue entry changes.
  useEffect(() => {
    setSeeking(false);
    setPendingSeekMs(null);
    setDisplayMs(0);
    anchorRef.current = { position: 0, time: Date.now() };
    if (pendingTimer.current) {
      clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    }
    onScrubbingChange?.(false);
  }, [entryId, onScrubbingChange]);

  useEffect(() => {
    anchorRef.current = { position: progress.position, time: Date.now() };
    setDisplayMs(Math.max(0, progress.position));
    setPendingSeekMs(prev => {
      if (prev === null) return null;
      return Math.abs(progress.position - prev) < 1800 ? null : prev;
    });
  }, [progress.position, progress.receivedAt]);

  useEffect(() => {
    if (!progress.playing || progress.buffering || seeking) {
      return;
    }
    const interval = setInterval(() => {
      const elapsed = Date.now() - anchorRef.current.time;
      const raw = anchorRef.current.position + elapsed * progress.speed;
      const estimated = validDuration > 0 ? Math.min(validDuration, raw) : raw;
      setDisplayMs(Math.max(0, estimated));
    }, 500);
    return () => clearInterval(interval);
  }, [
    progress.buffering,
    progress.playing,
    progress.speed,
    seeking,
    validDuration,
  ]);

  useEffect(() => {
    return () => {
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    };
  }, []);

  const durationRef = useRef(validDuration);
  durationRef.current = validDuration;
  const seekEnabledRef = useRef(seekEnabled);
  seekEnabledRef.current = seekEnabled;
  const onSeekRef = useRef(onSeek);
  onSeekRef.current = onSeek;
  const onScrubRef = useRef(onScrubbingChange);
  onScrubRef.current = onScrubbingChange;

  const fractionFromX = useCallback((localX: number) => {
    const usable = Math.max(1, trackWidthRef.current - HORIZONTAL_INSET * 2);
    return Math.max(0, Math.min(1, (localX - HORIZONTAL_INSET) / usable));
  }, []);

  const commitSeek = useCallback((fraction: number) => {
    const dur = durationRef.current;
    if (!seekEnabledRef.current || dur <= 0) return;
    const targetMs = Math.round(fraction * dur);
    setPendingSeekMs(targetMs);
    setDisplayMs(targetMs);
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    pendingTimer.current = setTimeout(() => setPendingSeekMs(null), 900);
    onSeekRef.current(targetMs);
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
          onScrubRef.current?.(true);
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
          onScrubRef.current?.(false);
          commitSeek(seekFractionRef.current);
        },
        onPanResponderTerminate: () => {
          setSeeking(false);
          onScrubRef.current?.(false);
        },
      }),
    [commitSeek, fractionFromX],
  );

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    trackWidthRef.current = event.nativeEvent.layout.width;
    containerRef.current?.measureInWindow(x => {
      trackLeftRef.current = x;
    });
  }, []);

  const effectiveMs = seeking
    ? Math.round(seekFraction * validDuration)
    : pendingSeekMs !== null
    ? pendingSeekMs
    : displayMs;

  const fraction = seeking
    ? seekFraction
    : validDuration > 0
    ? Math.max(0, Math.min(1, effectiveMs / validDuration))
    : 0;

  const totalLabel = formatVideoDuration(validDuration);

  return (
    <View style={styles.root}>
      <View
        ref={containerRef}
        testID="video-seek-bar"
        collapsable={false}
        onLayout={handleLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Video progress"
        accessibilityState={{ disabled: !seekEnabled }}
        accessibilityValue={
          validDuration > 0
            ? {
                min: 0,
                max: Math.ceil(validDuration / 1000),
                now: Math.floor(effectiveMs / 1000),
                text: `${formatPositionMs(effectiveMs)} of ${totalLabel}`,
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
          const next = Math.max(0, Math.min(validDuration, effectiveMs + step));
          commitSeek(next / validDuration);
        }}
        style={[styles.touchZone, compact && styles.touchZoneCompact]}
        {...panResponder.panHandlers}
      >
        <View pointerEvents="none" style={styles.trackWrap}>
          <View style={[styles.trackBg, seeking && styles.trackBgActive]} />
          {validDuration > 0 && (
            <>
              <View
                style={[
                  styles.trackFill,
                  seeking && styles.trackFillActive,
                  {
                    width: `${fraction * 100}%`,
                    backgroundColor: colors.accent,
                  },
                ]}
              />
              {seekEnabled && (
                <View
                  style={[
                    styles.thumb,
                    seeking && styles.thumbActive,
                    { left: `${fraction * 100}%` },
                  ]}
                />
              )}
            </>
          )}
        </View>
      </View>

      <View style={styles.timesRow}>
        <AppText variant="caption" style={styles.timeText}>
          {hasMedia &&
          (validDuration > 0 || effectiveMs > 0 || progress.playing)
            ? formatPositionMs(effectiveMs)
            : '—:—'}
        </AppText>
        <AppText variant="caption" style={styles.timeMuted}>
          {totalLabel ?? '—:—'}
        </AppText>
      </View>
    </View>
  );
}

export const VideoSeekBar = memo(VideoSeekBarComponent);

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  touchZone: {
    height: 44,
    justifyContent: 'center',
    marginHorizontal: -HORIZONTAL_INSET,
  },
  touchZoneCompact: {
    height: 36,
  },
  trackWrap: {
    marginHorizontal: HORIZONTAL_INSET,
    height: 20,
    justifyContent: 'center',
  },
  trackBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    width: '100%',
  },
  trackBgActive: {
    height: 6,
    borderRadius: 3,
  },
  trackFill: {
    position: 'absolute',
    left: 0,
    height: 4,
    borderRadius: 2,
  },
  trackFillActive: {
    height: 6,
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.45)',
  },
  thumbActive: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginLeft: -9,
  },
  timesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -6,
  },
  timeText: {
    color: '#F5F7FA',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  timeMuted: {
    color: 'rgba(245, 247, 250, 0.72)',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
