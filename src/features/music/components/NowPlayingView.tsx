import { memo, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import type { ResolvedAmbient } from '../ambientPalette';
import {
  useMusicLibrary,
  useMusicProgress,
  useMusicReducedMotion,
  useMusicSession,
} from '../MusicContext';
import {
  friendlyPlaybackError,
  playbackStatusNote,
  queueDisplayMetadata,
} from '../musicFormat';
import { EmptyState } from './EmptyState';
import { MusicIcon } from './MusicIcon';
import { TrackArtwork } from './TrackArtwork';
import { WaveProgressBar } from './WaveProgressBar';

/** Isolated progress subscriber so NowPlayingView never rerenders on 1.5s progress ticks. */
function NowPlayingProgressComponent({
  waveAccent,
  onSeek,
}: {
  waveAccent: string;
  onSeek: (positionMs: number) => void;
}) {
  const progress = useMusicProgress();
  const reducedMotion = useMusicReducedMotion();

  return (
    <WaveProgressBar
      positionMs={progress.position}
      durationMs={progress.duration}
      playing={progress.playing}
      buffering={progress.buffering}
      canSeek={progress.canSeek}
      reducedMotion={reducedMotion}
      accentColor={waveAccent}
      onSeek={onSeek}
    />
  );
}

const NowPlayingProgress = memo(NowPlayingProgressComponent);

type Props = {
  ambient: ResolvedAmbient;
  artworkUri: string | null;
  topInsetOffset: number;
  onBrowseSongs: () => void;
  onBrowseFolders: () => void;
};

export function NowPlayingView({
  ambient,
  artworkUri,
  topInsetOffset,
  onBrowseSongs,
  onBrowseFolders,
}: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const session = useMusicSession();
  const library = useMusicLibrary();
  const reducedMotion = useMusicReducedMotion();
  const { width, height } = useWindowDimensions();

  const current = session.current;
  const playScale = useRef(new Animated.Value(1)).current;
  const iconFlip = useRef(new Animated.Value(1)).current;
  const previousToggle = useRef(session.togglePauses);

  useEffect(() => {
    if (previousToggle.current === session.togglePauses) return;
    previousToggle.current = session.togglePauses;
    if (reducedMotion) {
      iconFlip.setValue(1);
      return;
    }
    iconFlip.setValue(0.76);
    const anim = Animated.timing(iconFlip, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
      isInteraction: false,
    });
    anim.start();
    return () => anim.stop();
  }, [iconFlip, reducedMotion, session.togglePauses]);

  const animatePlayPress = (toValue: number) => {
    if (reducedMotion) return;
    Animated.spring(playScale, {
      toValue,
      useNativeDriver: true,
      speed: 38,
      bounciness: 4,
    }).start();
  };

  const compact = width < 900 || height < 540;
  const availableHeight = Math.max(320, height - topInsetOffset - 24);
  const horizontalPad = compact
    ? spacing.lg
    : Math.min(64, Math.round(width * 0.05));
  const stageWidth = Math.max(320, width - horizontalPad * 2);
  const artworkSize = Math.round(
    Math.min(
      availableHeight * (compact ? 0.62 : 0.67),
      stageWidth * (compact ? 0.34 : 0.365),
      408,
    ),
  );
  const gap = compact
    ? spacing.lg
    : Math.min(64, Math.round(stageWidth * 0.055));

  const sourceLabel = library.sourceName(current?.sourceId);
  const contextLine = useMemo(() => {
    if (!current) return null;
    const parts: string[] = [];
    if (sourceLabel) parts.push(sourceLabel);
    if (current.kind === 'video') parts.push('Audio from video');
    return parts.length > 0 ? parts.join(' · ') : null;
  }, [current, sourceLabel]);

  const formatted = useMemo(
    () => (current ? queueDisplayMetadata(current) : null),
    [current],
  );

  if (!session.hydrated) {
    return (
      <EmptyState
        loading
        title="Connecting to music"
        message="Checking your playback session…"
      />
    );
  }

  if (session.connectionError && !current) {
    return (
      <EmptyState
        icon="media"
        title="Playback unavailable"
        message={session.connectionError}
        actions={[
          { label: 'Browse Songs', onPress: onBrowseSongs, primary: true },
        ]}
      />
    );
  }

  if (!current || !formatted) {
    return (
      <EmptyState
        icon="disc"
        title="Nothing playing"
        message="Choose a track or folder from your local library to start listening."
        actions={[
          { label: 'Browse Songs', onPress: onBrowseSongs, primary: true },
          { label: 'Open Folders', onPress: onBrowseFolders },
        ]}
      />
    );
  }

  // Only show album alongside a real artist; Android MediaStore synthesizes folder names
  // into the album column for untagged files.
  const secondaryMeta = formatted.artist
    ? [formatted.artist, formatted.album].filter(Boolean).join(' · ')
    : '';

  const statusMessage =
    session.actionError ??
    (session.error
      ? friendlyPlaybackError(session.error)
      : playbackStatusNote({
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
        }));

  const isSourceProblem =
    session.status === 'sourceUnavailable' ||
    session.error?.code === 'sourceUnavailable' ||
    session.error?.code === 'permissionDenied';

  const controlAccent = ambient.controlAccent;
  const controlAccentContrast = ambient.controlAccentContrast;
  const mutedControlColor = dark
    ? 'rgba(245, 247, 250, 0.68)'
    : 'rgba(16, 24, 36, 0.56)';
  const subtlePillBg = dark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(16, 24, 36, 0.06)';
  const activeModeSurface = dark
    ? 'rgba(255, 255, 255, 0.11)'
    : 'rgba(16, 24, 36, 0.08)';
  const activeModeBorder = colors.glassBorderActive;

  const repeatLabel =
    session.repeat === 1
      ? 'Repeat one'
      : session.repeat === 2
      ? 'Repeat all'
      : 'Repeat off';

  return (
    <View
      testID="now-playing-screen"
      style={[
        styles.stage,
        {
          paddingHorizontal: horizontalPad,
          gap,
        },
      ]}
    >
      {/* Left column: Hero Album Artwork / Rotating Vinyl Fallback */}
      <View style={styles.artColumn}>
        <TrackArtwork
          mediaId={current.mediaId}
          sourceId={current.sourceId}
          kind={current.kind}
          artworkUri={artworkUri}
          size={artworkSize}
          borderRadius={compact ? 16 : 22}
          hero
          spinning={session.playing && !session.buffering}
          reducedMotion={reducedMotion}
        />
      </View>

      {/* Right column: Track Info, Signature Wave Progress, Transport Controls */}
      <View style={styles.infoColumn}>
        <View style={styles.metadataBlock}>
          <AppText
            accessibilityRole="header"
            numberOfLines={2}
            style={[styles.title, compact && styles.titleCompact]}
          >
            {formatted.title}
          </AppText>

          {!!secondaryMeta && (
            <AppText
              numberOfLines={1}
              style={[
                styles.artist,
                compact && styles.artistCompact,
                { color: colors.textSecondary },
              ]}
            >
              {secondaryMeta}
            </AppText>
          )}

          {contextLine && (
            <View style={styles.contextRow}>
              <MusicIcon
                name={current.kind === 'video' ? 'videoAudio' : 'storage'}
                size={14}
                color={colors.textMuted}
              />
              <AppText
                variant="caption"
                numberOfLines={1}
                style={[styles.contextText, { color: colors.textMuted }]}
              >
                {contextLine}
              </AppText>
            </View>
          )}

          {statusMessage && (
            <View
              accessibilityLiveRegion="polite"
              style={[styles.statusNotice, { backgroundColor: subtlePillBg }]}
            >
              <AppText
                variant="caption"
                numberOfLines={2}
                style={[styles.statusText, { color: colors.textPrimary }]}
              >
                {statusMessage}
              </AppText>
              {isSourceProblem ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open Folders"
                  onPress={onBrowseFolders}
                  style={({ pressed }) => [
                    styles.statusAction,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText
                    variant="label"
                    style={[styles.statusActionLabel, { color: controlAccent }]}
                  >
                    Folders
                  </AppText>
                </Pressable>
              ) : session.error && session.hasNext ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Skip to next track"
                  onPress={session.controls.next}
                  style={({ pressed }) => [
                    styles.statusAction,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText
                    variant="label"
                    style={[styles.statusActionLabel, { color: controlAccent }]}
                  >
                    Next track
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>

        <View style={styles.progressSection}>
          <NowPlayingProgress
            waveAccent={controlAccent}
            onSeek={session.controls.seek}
          />
        </View>

        <View
          style={[styles.transportRow, compact && styles.transportRowCompact]}
        >
          {/* Shuffle */}
          <Pressable
            testID="np-shuffle"
            accessibilityRole="button"
            accessibilityLabel={session.shuffle ? 'Shuffle on' : 'Shuffle off'}
            accessibilityState={{ selected: session.shuffle }}
            onPress={session.controls.toggleShuffle}
            style={({ pressed }) => [
              styles.modeButton,
              session.shuffle && [
                styles.modeButtonActive,
                {
                  backgroundColor: activeModeSurface,
                  borderColor: activeModeBorder,
                },
              ],
              pressed && { backgroundColor: subtlePillBg },
            ]}
          >
            <MusicIcon
              name="shuffle"
              size={compact ? 24 : 26}
              color={session.shuffle ? controlAccent : mutedControlColor}
            />
            <View
              style={[
                styles.modeDot,
                session.shuffle
                  ? { backgroundColor: controlAccent }
                  : styles.modeDotHidden,
              ]}
            />
          </Pressable>

          {/* Previous */}
          <Pressable
            testID="np-previous"
            accessibilityRole="button"
            accessibilityLabel="Previous track"
            disabled={!session.hasPrevious}
            onPress={session.controls.previous}
            style={({ pressed }) => [
              styles.skipButton,
              pressed && { backgroundColor: subtlePillBg },
              !session.hasPrevious && styles.disabledControl,
            ]}
          >
            <MusicIcon
              name="prev"
              size={compact ? 28 : 32}
              color={colors.textPrimary}
            />
          </Pressable>

          {/* Primary Play / Pause (preserves user's personalized accent color) */}
          <Animated.View style={{ transform: [{ scale: playScale }] }}>
            <Pressable
              testID="np-toggle"
              accessibilityRole="button"
              accessibilityLabel={session.togglePauses ? 'Pause' : 'Play'}
              onPress={session.controls.toggle}
              onPressIn={() => animatePlayPress(0.92)}
              onPressOut={() => animatePlayPress(1)}
              style={[
                styles.playButton,
                compact && styles.playButtonCompact,
                dark ? styles.playShadowDark : styles.playShadowLight,
                { backgroundColor: controlAccent },
              ]}
            >
              <Animated.View
                style={[
                  !session.togglePauses && styles.playIconOpticalOffset,
                  { transform: [{ scale: iconFlip }] },
                ]}
              >
                <MusicIcon
                  name={session.togglePauses ? 'pause' : 'play'}
                  size={compact ? 30 : 36}
                  color={controlAccentContrast}
                />
              </Animated.View>
            </Pressable>
          </Animated.View>

          {/* Next */}
          <Pressable
            testID="np-next"
            accessibilityRole="button"
            accessibilityLabel="Next track"
            disabled={!session.hasNext}
            onPress={session.controls.next}
            style={({ pressed }) => [
              styles.skipButton,
              pressed && { backgroundColor: subtlePillBg },
              !session.hasNext && styles.disabledControl,
            ]}
          >
            <MusicIcon
              name="next"
              size={compact ? 28 : 32}
              color={colors.textPrimary}
            />
          </Pressable>

          {/* Repeat */}
          <Pressable
            testID="np-repeat"
            accessibilityRole="button"
            accessibilityLabel={repeatLabel}
            accessibilityState={{ selected: session.repeat !== 0 }}
            onPress={session.controls.cycleRepeat}
            style={({ pressed }) => [
              styles.modeButton,
              session.repeat !== 0 && [
                styles.modeButtonActive,
                {
                  backgroundColor: activeModeSurface,
                  borderColor: activeModeBorder,
                },
              ],
              pressed && { backgroundColor: subtlePillBg },
            ]}
          >
            <MusicIcon
              name={session.repeat === 1 ? 'repeatOne' : 'repeat'}
              size={compact ? 24 : 26}
              color={session.repeat !== 0 ? controlAccent : mutedControlColor}
            />
            <View
              style={[
                styles.modeDot,
                session.repeat !== 0
                  ? { backgroundColor: controlAccent }
                  : styles.modeDotHidden,
              ]}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: spacing.lg,
  },
  artColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  infoColumn: {
    flex: 1,
    minWidth: 0,
    maxWidth: 640,
    justifyContent: 'center',
    gap: spacing.lg - 2,
  },
  metadataBlock: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 35,
    lineHeight: 42,
    fontWeight: '600',
    letterSpacing: -0.75,
  },
  titleCompact: {
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.5,
  },
  artist: {
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '400',
  },
  artistCompact: {
    fontSize: 16,
    lineHeight: 22,
  },
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  contextText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  statusNotice: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  statusText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  statusAction: {
    minHeight: 36,
    paddingHorizontal: spacing.xs,
    justifyContent: 'center',
  },
  statusActionLabel: {
    fontSize: 13,
  },
  progressSection: {
    marginTop: spacing.xxs,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xxs,
    marginTop: spacing.xxs,
  },
  transportRowCompact: {
    marginTop: 0,
  },
  modeButton: {
    width: touchTarget.comfortable,
    height: touchTarget.comfortable,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 5,
  },
  modeButtonActive: {
    borderWidth: 1,
  },
  modeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  modeDotHidden: {
    backgroundColor: 'transparent',
  },
  skipButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playShadowDark: {
    boxShadow: '0 12px 30px rgba(0, 0, 0, 0.42)',
  },
  playShadowLight: {
    boxShadow: '0 10px 24px rgba(16, 30, 56, 0.18)',
  },
  playIconOpticalOffset: {
    marginLeft: 3,
  },
  playButtonCompact: {
    width: 68,
    height: 68,
    borderRadius: 34,
  },
  disabledControl: {
    opacity: 0.3,
  },
  pressed: {
    opacity: 0.72,
  },
});
