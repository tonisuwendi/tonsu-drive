import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { spacing, touchTarget } from '../../../design-system/tokens';
import { resolveAmbientPalette } from '../ambientPalette';
import { useMusicProgress, useMusicSession } from '../MusicContext';
import {
  formatDurationMs,
  formatPositionMs,
  playbackStatusNote,
  queueDisplayMetadata,
} from '../musicFormat';
import { useMusicLayout } from '../musicLayout';
import { useTrackArtwork } from '../useTrackArtwork';
import { MusicIcon } from './MusicIcon';
import { TrackArtwork } from './TrackArtwork';

export const MINI_PLAYER_HEIGHT = 76;

function MiniProgressLineComponent({ accentColor }: { accentColor: string }) {
  const { mode } = useTheme();
  const progress = useMusicProgress();
  const validDuration =
    progress.duration !== undefined &&
    Number.isFinite(progress.duration) &&
    progress.duration > 0
      ? progress.duration
      : 0;

  const anchor = useRef({ pos: progress.position, at: Date.now() });
  const [livePosition, setLivePosition] = useState(progress.position);

  useEffect(() => {
    anchor.current = { pos: progress.position, at: Date.now() };
    setLivePosition(progress.position);
  }, [progress.position]);

  useEffect(() => {
    if (!progress.playing || progress.buffering || validDuration <= 0) return;
    const timer = setInterval(() => {
      const next = Math.min(
        validDuration,
        anchor.current.pos + (Date.now() - anchor.current.at),
      );
      setLivePosition(next);
    }, 450);
    return () => clearInterval(timer);
  }, [progress.playing, progress.buffering, validDuration]);

  const ratio =
    validDuration > 0
      ? Math.max(0, Math.min(1, livePosition / validDuration))
      : 0;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.progressTrack,
        mode === 'dark' ? styles.progressTrackDark : styles.progressTrackLight,
      ]}
    >
      <View
        style={[
          styles.progressFill,
          {
            width: `${ratio * 100}%`,
            backgroundColor: accentColor,
          },
        ]}
      />
    </View>
  );
}

const MiniProgressLine = memo(MiniProgressLineComponent);

/** Isolated elapsed / total readout so MiniPlayer never re-renders on progress ticks. */
function MiniTimeReadoutComponent() {
  const { colors } = useTheme();
  const progress = useMusicProgress();
  const validDuration =
    progress.duration !== undefined &&
    Number.isFinite(progress.duration) &&
    progress.duration > 0
      ? progress.duration
      : 0;

  const anchor = useRef({ pos: progress.position, at: Date.now() });
  const [shownSeconds, setShownSeconds] = useState(() =>
    Math.floor(Math.max(0, progress.position) / 1000),
  );

  useEffect(() => {
    anchor.current = { pos: progress.position, at: Date.now() };
    setShownSeconds(Math.floor(Math.max(0, progress.position) / 1000));
  }, [progress.position]);

  useEffect(() => {
    if (!progress.playing || progress.buffering || validDuration <= 0) return;
    const timer = setInterval(() => {
      const next = Math.min(
        validDuration,
        anchor.current.pos + (Date.now() - anchor.current.at),
      );
      setShownSeconds(Math.floor(Math.max(0, next) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [progress.playing, progress.buffering, validDuration]);

  const totalLabel = formatDurationMs(validDuration);
  if (!totalLabel) return null;

  return (
    <AppText
      variant="caption"
      style={[styles.timeReadout, { color: colors.textSecondary }]}
      numberOfLines={1}
    >
      {formatPositionMs(shownSeconds * 1000)}{' '}
      <AppText variant="caption" style={{ color: colors.textMuted }}>
        / {totalLabel}
      </AppText>
    </AppText>
  );
}

const MiniTimeReadout = memo(MiniTimeReadoutComponent);

export function MiniPlayer({
  bottomInset = 0,
  onOpenNowPlaying,
}: {
  bottomInset?: number;
  onOpenNowPlaying: () => void;
}) {
  const { colors, mode } = useTheme();
  const layout = useMusicLayout();
  const session = useMusicSession();
  const current = session.current;

  const { artwork } = useTrackArtwork(current?.mediaId, current?.sourceId, {
    maxSize: 160,
    includePalette: true,
  });

  const ambient = useMemo(
    () =>
      resolveAmbientPalette(artwork?.palette, current?.mediaId, mode, colors),
    [artwork?.palette, colors, current?.mediaId, mode],
  );

  const formatted = useMemo(
    () => (current ? queueDisplayMetadata(current) : null),
    [current],
  );

  if (!current || !formatted) return null;

  const statusNote = playbackStatusNote({
    status: session.status,
    mode: 'audioOnly',
    current,
    playing: session.playing,
    playIntent: session.playIntent,
    togglePauses: session.togglePauses,
    buffering: session.buffering,
    position: 0,
    duration: session.duration,
    index: session.index,
    queueSize: session.queueSize,
    queueRevision: 0,
    shuffle: session.shuffle,
    repeat: session.repeat,
    canSeek: session.canSeek,
    hasNext: session.hasNext,
    hasPrevious: session.hasPrevious,
    audioSelected: session.audioSelected,
    videoDisabled: session.videoDisabled,
    videoSelected: false,
    restoredPlayIntent: false,
    error: session.error,
  });

  const secondary =
    statusNote ??
    (formatted.artist ||
      (current.kind === 'video' ? 'Audio from video' : null));

  const borderTop =
    mode === 'dark' ? 'rgba(255, 255, 255, 0.11)' : 'rgba(16, 24, 36, 0.09)';
  const dividerColor =
    mode === 'dark' ? 'rgba(255, 255, 255, 0.10)' : 'rgba(16, 24, 36, 0.10)';

  const barHeight = layout.isNarrow ? 72 : MINI_PLAYER_HEIGHT;
  const artworkSize = layout.isNarrow ? 42 : layout.isCompact ? 46 : 50;
  const showTimeReadout = layout.isExpanded || layout.contentWidth >= 700;
  const showExpandChevron = layout.isExpanded || layout.contentWidth >= 560;
  const showDivider = !layout.isNarrow;

  return (
    <View
      testID="music-mini-player"
      style={[
        styles.bar,
        {
          backgroundColor: ambient.miniTint,
          borderTopColor: borderTop,
          paddingBottom: bottomInset,
          height: barHeight + bottomInset,
        },
      ]}
    >
      <MiniProgressLine accentColor={ambient.controlAccent} />
      <View
        style={[
          styles.inner,
          layout.isCompact && styles.innerCompact,
          layout.isNarrow && styles.innerNarrow,
        ]}
      >
        <Pressable
          testID="mini-player-open"
          accessibilityRole="button"
          accessibilityLabel={`Open Now Playing, ${formatted.title}`}
          onPress={onOpenNowPlaying}
          style={({ pressed }) => [
            styles.infoArea,
            layout.isNarrow && styles.infoAreaNarrow,
            pressed && styles.pressed,
          ]}
        >
          <TrackArtwork
            mediaId={current.mediaId}
            sourceId={current.sourceId}
            kind={current.kind}
            artworkUri={artwork?.uri ?? null}
            size={artworkSize}
            borderRadius={layout.isNarrow ? 8 : 10}
          />
          <View style={styles.textWrap}>
            <AppText
              numberOfLines={1}
              style={[styles.title, layout.isNarrow && styles.titleNarrow]}
            >
              {formatted.title}
            </AppText>
            {secondary && (
              <AppText
                variant="caption"
                muted
                numberOfLines={1}
                style={[
                  styles.subtitle,
                  session.error && { color: colors.accent },
                ]}
              >
                {secondary}
              </AppText>
            )}
          </View>

          {(showTimeReadout || showExpandChevron) && (
            <View style={styles.expandCluster}>
              {showTimeReadout && <MiniTimeReadout />}
              {showExpandChevron && (
                <View style={styles.expandChevron}>
                  <MusicIcon name="back" size={14} color={colors.textMuted} />
                </View>
              )}
            </View>
          )}
        </Pressable>

        {showDivider && (
          <View style={[styles.divider, { backgroundColor: dividerColor }]} />
        )}

        {/* Transport controls are siblings so tapping them never triggers Now Playing navigation */}
        <View
          style={[styles.controls, layout.isNarrow && styles.controlsNarrow]}
        >
          <Pressable
            testID="mini-player-prev"
            accessibilityRole="button"
            accessibilityLabel="Previous track"
            disabled={!session.hasPrevious}
            onPress={session.controls.previous}
            style={({ pressed }) => [
              styles.controlButton,
              (!session.hasPrevious || pressed) && {
                opacity: !session.hasPrevious ? 0.32 : 0.68,
              },
            ]}
          >
            <MusicIcon
              name="prev"
              size={layout.isNarrow ? 20 : 22}
              color={colors.textPrimary}
            />
          </Pressable>

          <Pressable
            testID="mini-player-toggle"
            accessibilityRole="button"
            accessibilityLabel={session.togglePauses ? 'Pause' : 'Play'}
            onPress={session.controls.toggle}
            style={({ pressed }) => [
              styles.playButton,
              !layout.isExpanded && styles.playButtonAdaptive,
              { backgroundColor: ambient.controlAccent },
              pressed && styles.playPressed,
            ]}
          >
            <MusicIcon
              name={session.togglePauses ? 'pause' : 'play'}
              size={layout.isNarrow ? 20 : 22}
              color={ambient.controlAccentContrast}
            />
          </Pressable>

          <Pressable
            testID="mini-player-next"
            accessibilityRole="button"
            accessibilityLabel="Next track"
            disabled={!session.hasNext}
            onPress={session.controls.next}
            style={({ pressed }) => [
              styles.controlButton,
              (!session.hasNext || pressed) && {
                opacity: !session.hasNext ? 0.32 : 0.68,
              },
            ]}
          >
            <MusicIcon
              name="next"
              size={layout.isNarrow ? 20 : 22}
              color={colors.textPrimary}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: MINI_PLAYER_HEIGHT,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
    overflow: 'hidden',
  },
  progressTrackDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  progressTrackLight: {
    backgroundColor: 'rgba(16, 24, 36, 0.08)',
  },
  progressFill: {
    height: '100%',
  },
  inner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    gap: spacing.md,
  },
  innerCompact: {
    paddingLeft: spacing.md,
    paddingRight: spacing.sm + 2,
    gap: spacing.sm,
  },
  innerNarrow: {
    paddingLeft: spacing.sm,
    paddingRight: spacing.xs + 2,
    gap: spacing.xs,
  },
  infoArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    height: '100%',
  },
  infoAreaNarrow: {
    gap: spacing.sm,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
  },
  titleNarrow: {
    fontSize: 15,
    lineHeight: 20,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 17,
  },
  expandCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
    paddingLeft: spacing.sm,
  },
  timeReadout: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  expandChevron: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '90deg' }],
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  controlsNarrow: {
    gap: 2,
  },
  controlButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonAdaptive: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
  },
  playPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.94 }],
  },
  pressed: {
    opacity: 0.72,
  },
});
