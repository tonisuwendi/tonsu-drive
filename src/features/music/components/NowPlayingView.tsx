import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import type { ResolvedAmbient } from '../ambientPalette';
import { snapshotFromQueueEntry } from '../collectionsModel';
import {
  useMusicCollectionsContext,
  useMusicFeedback,
  useMusicLibrary,
  useMusicProgress,
  useMusicReducedMotion,
  useMusicSession,
} from '../MusicContext';
import { useDelayedBuffering } from '../../media/useDelayedBuffering';
import {
  friendlyPlaybackError,
  playbackStatusNote,
  queueDisplayMetadata,
} from '../musicFormat';
import { useMusicLayout } from '../musicLayout';
import { EmptyState } from './EmptyState';
import { MusicIcon } from './MusicIcon';
import { QueuePanel } from './QueuePanel';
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
  onWatchVideo?: () => void;
  onBackChange?: (back: (() => void) | null) => void;
};

export function NowPlayingView({
  ambient,
  artworkUri,
  topInsetOffset,
  onBrowseSongs,
  onBrowseFolders,
  onWatchVideo,
  onBackChange,
}: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const session = useMusicSession();
  const library = useMusicLibrary();
  const collections = useMusicCollectionsContext();
  const feedback = useMusicFeedback();
  const reducedMotion = useMusicReducedMotion();
  const layout = useMusicLayout();
  const width = layout.contentWidth;
  const height = layout.windowHeight;

  const [queueOpen, setQueueOpen] = useState(false);
  const [secondaryMenuOpen, setSecondaryMenuOpen] = useState(false);
  useEffect(() => {
    if (!layout.isUltraNarrow && secondaryMenuOpen) {
      setSecondaryMenuOpen(false);
    }
  }, [layout.isUltraNarrow, secondaryMenuOpen]);
  useEffect(() => {
    onBackChange?.(
      secondaryMenuOpen
        ? () => setSecondaryMenuOpen(false)
        : queueOpen
        ? () => setQueueOpen(false)
        : null,
    );
    return () => onBackChange?.(null);
  }, [onBackChange, queueOpen, secondaryMenuOpen]);

  const isLoadingAudio = session.buffering || session.status === 'loading';
  const showLoadingSpinner = useDelayedBuffering(
    isLoadingAudio,
    session.current?.entryId,
    500,
  );

  const current = session.current;
  const playScale = useRef(new Animated.Value(1)).current;
  const heartScale = useRef(new Animated.Value(1)).current;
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

  const splitActive = queueOpen && layout.isExpanded && Boolean(current);
  const narrowQueueOnly = queueOpen && !splitActive && Boolean(current);
  const stacked = !layout.isExpanded;
  const compact = !layout.isExpanded || height < 540;
  const availableHeight = Math.max(280, height - topInsetOffset - 24);
  const horizontalPad = layout.isNarrow
    ? spacing.md
    : layout.isCompact
    ? layout.isTightCompact
      ? spacing.lg
      : spacing.xl
    : Math.min(64, Math.round(width * 0.05));
  const stageWidth = Math.max(240, width - horizontalPad * 2);
  const artworkSize = splitActive
    ? Math.round(Math.min(availableHeight * 0.375, width * 0.185, 232))
    : layout.isNarrow
    ? Math.max(
        120,
        Math.round(Math.min(availableHeight * 0.27, stageWidth * 0.48, 176)),
      )
    : layout.isCompact
    ? Math.max(
        132,
        Math.round(Math.min(availableHeight * 0.33, stageWidth * 0.44, 232)),
      )
    : Math.round(
        Math.min(
          availableHeight * (compact ? 0.62 : 0.67),
          stageWidth * (compact ? 0.34 : 0.365),
          408,
        ),
      );
  const gap = layout.isNarrow
    ? spacing.md
    : layout.isCompact
    ? spacing.md + 4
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

  const isFavorite = current
    ? collections.isFavorited(current.mediaId, current.sourceId)
    : false;

  const handleToggleFavorite = async () => {
    if (!current) return;
    if (!reducedMotion) {
      heartScale.setValue(0.8);
      Animated.spring(heartScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 30,
        bounciness: 8,
      }).start();
    }
    const snapshot = snapshotFromQueueEntry(current, session.duration);
    const res = await collections.toggleFavorite(snapshot);
    if (res.ok) {
      feedback.showToast(
        res.favorited ? 'Added to Favorites' : 'Removed from Favorites',
      );
    } else {
      feedback.showToast('Unable to update Favorites');
    }
  };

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

  const upcomingCount = Math.max(
    0,
    session.effectiveIndex >= 0
      ? session.queueSize - session.effectiveIndex - 1
      : Math.max(0, session.queueSize - 1),
  );

  const isVideoTrack = current?.kind === 'video';
  const artworkWidth = isVideoTrack
    ? splitActive
      ? Math.round(Math.min(width * 0.28, 320))
      : layout.isNarrow
      ? Math.max(180, Math.round(Math.min(stageWidth * 0.86, 310)))
      : layout.isCompact
      ? Math.max(
          220,
          Math.round(Math.min(stageWidth * 0.64, availableHeight * 0.56, 360)),
        )
      : Math.round(
          Math.min(
            availableHeight * (compact ? 0.92 : 1.05),
            stageWidth * (compact ? 0.4 : 0.43),
            480,
          ),
        )
    : artworkSize;
  const artworkHeight = isVideoTrack
    ? Math.round((artworkWidth * 9) / 16)
    : artworkSize;
  const useSecondaryMenu = layout.isUltraNarrow;
  const showWatchVideo =
    current.kind === 'video' && Boolean(onWatchVideo) && !isSourceProblem;

  const artworkNode = (
    <TrackArtwork
      mediaId={current.mediaId}
      sourceId={current.sourceId}
      kind={current.kind}
      artworkUri={artworkUri}
      size={artworkSize}
      width={artworkWidth}
      height={artworkHeight}
      borderRadius={isVideoTrack ? 16 : splitActive ? 16 : compact ? 16 : 22}
      hero
      spinning={session.playing && !session.buffering}
      reducedMotion={reducedMotion}
    />
  );

  const metadataNode = (
    <View
      style={[styles.metadataBlock, stacked && styles.metadataBlockStacked]}
    >
      <AppText
        accessibilityRole="header"
        numberOfLines={2}
        style={[
          styles.title,
          (compact || splitActive) && styles.titleCompact,
          layout.isNarrow && styles.titleNarrow,
        ]}
      >
        {formatted.title}
      </AppText>

      {!!secondaryMeta && (
        <AppText
          numberOfLines={1}
          style={[
            styles.artist,
            (compact || splitActive) && styles.artistCompact,
            layout.isNarrow && styles.artistNarrow,
            { color: colors.textSecondary },
          ]}
        >
          {secondaryMeta}
        </AppText>
      )}

      {/* Source context & Favorite / Queue / Watch Video actions */}
      <View
        style={[styles.metaActionRow, stacked && styles.metaActionRowStacked]}
      >
        {contextLine && (
          <View
            style={[styles.contextRow, stacked && styles.contextRowStacked]}
          >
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

        <View
          style={[
            styles.utilityButtons,
            stacked && styles.utilityButtonsStacked,
          ]}
        >
          {showWatchVideo && !useSecondaryMenu && (
            <Pressable
              testID="np-watch-video"
              accessibilityRole="button"
              accessibilityLabel="Watch Video"
              onPress={onWatchVideo}
              style={({ pressed }) => [
                styles.utilityPill,
                layout.isNarrow && styles.utilityPillNarrow,
                {
                  backgroundColor: subtlePillBg,
                  borderColor: 'transparent',
                },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name="videoAudio"
                size={18}
                color={colors.textPrimary}
              />
              <AppText
                variant="label"
                style={[styles.utilityPillText, { color: colors.textPrimary }]}
              >
                Watch Video
              </AppText>
            </Pressable>
          )}

          <Animated.View style={{ transform: [{ scale: heartScale }] }}>
            <Pressable
              testID="np-favorite"
              accessibilityRole="button"
              accessibilityLabel={
                isFavorite ? 'Remove from Favorites' : 'Add to Favorites'
              }
              accessibilityState={{ selected: isFavorite }}
              onPress={handleToggleFavorite}
              style={({ pressed }) => [
                styles.utilityCircle,
                {
                  backgroundColor: isFavorite
                    ? activeModeSurface
                    : subtlePillBg,
                  borderColor: isFavorite ? activeModeBorder : 'transparent',
                },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name={isFavorite ? 'heartFilled' : 'heart'}
                size={21}
                color={isFavorite ? controlAccent : colors.textPrimary}
              />
            </Pressable>
          </Animated.View>

          {!splitActive && (
            <Pressable
              testID="np-queue-toggle"
              accessibilityRole="button"
              accessibilityLabel={queueOpen ? 'Hide Queue' : 'Show Queue'}
              accessibilityState={{ selected: queueOpen }}
              onPress={() => setQueueOpen(open => !open)}
              style={({ pressed }) => [
                styles.utilityPill,
                layout.isNarrow && styles.utilityPillNarrow,
                {
                  backgroundColor: queueOpen ? activeModeSurface : subtlePillBg,
                  borderColor: queueOpen ? activeModeBorder : 'transparent',
                },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name="queue"
                size={19}
                color={queueOpen ? controlAccent : colors.textPrimary}
              />
              <AppText
                variant="label"
                style={[
                  styles.utilityPillText,
                  { color: queueOpen ? controlAccent : colors.textPrimary },
                ]}
              >
                {upcomingCount > 0 ? `Queue · ${upcomingCount}` : 'Queue'}
              </AppText>
            </Pressable>
          )}

          {useSecondaryMenu && (
            <Pressable
              testID="np-more-actions"
              accessibilityRole="button"
              accessibilityLabel="More playback controls"
              accessibilityState={{ expanded: secondaryMenuOpen }}
              onPress={() => setSecondaryMenuOpen(open => !open)}
              style={({ pressed }) => [
                styles.utilityCircle,
                {
                  backgroundColor: secondaryMenuOpen
                    ? activeModeSurface
                    : subtlePillBg,
                  borderColor: secondaryMenuOpen
                    ? activeModeBorder
                    : 'transparent',
                },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name="more"
                size={20}
                color={secondaryMenuOpen ? controlAccent : colors.textPrimary}
              />
            </Pressable>
          )}
        </View>
      </View>

      {useSecondaryMenu && secondaryMenuOpen && (
        <View
          testID="np-secondary-menu"
          style={[
            styles.secondaryMenu,
            { backgroundColor: subtlePillBg, borderColor: activeModeBorder },
          ]}
        >
          <Pressable
            testID="np-shuffle"
            accessibilityRole="button"
            accessibilityLabel={session.shuffle ? 'Shuffle on' : 'Shuffle off'}
            accessibilityState={{ selected: session.shuffle }}
            onPress={session.controls.toggleShuffle}
            style={({ pressed }) => [
              styles.secondaryMenuPill,
              session.shuffle && {
                backgroundColor: activeModeSurface,
                borderColor: activeModeBorder,
              },
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon
              name="shuffle"
              size={18}
              color={session.shuffle ? controlAccent : mutedControlColor}
            />
            <AppText
              variant="label"
              style={[
                styles.utilityPillText,
                { color: session.shuffle ? controlAccent : colors.textPrimary },
              ]}
            >
              Shuffle
            </AppText>
          </Pressable>

          <Pressable
            testID="np-repeat"
            accessibilityRole="button"
            accessibilityLabel={repeatLabel}
            accessibilityState={{ selected: session.repeat !== 0 }}
            onPress={session.controls.cycleRepeat}
            style={({ pressed }) => [
              styles.secondaryMenuPill,
              session.repeat !== 0 && {
                backgroundColor: activeModeSurface,
                borderColor: activeModeBorder,
              },
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon
              name={session.repeat === 1 ? 'repeatOne' : 'repeat'}
              size={18}
              color={session.repeat !== 0 ? controlAccent : mutedControlColor}
            />
            <AppText
              variant="label"
              style={[
                styles.utilityPillText,
                {
                  color:
                    session.repeat !== 0 ? controlAccent : colors.textPrimary,
                },
              ]}
            >
              {repeatLabel}
            </AppText>
          </Pressable>

          {showWatchVideo && (
            <Pressable
              testID="np-watch-video"
              accessibilityRole="button"
              accessibilityLabel="Watch Video"
              onPress={() => {
                setSecondaryMenuOpen(false);
                onWatchVideo?.();
              }}
              style={({ pressed }) => [
                styles.secondaryMenuPill,
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name="videoAudio"
                size={18}
                color={colors.textPrimary}
              />
              <AppText variant="label" style={styles.utilityPillText}>
                Watch Video
              </AppText>
            </Pressable>
          )}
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
  );

  const controlsNode = (
    <>
      <View style={styles.progressSection}>
        <NowPlayingProgress
          waveAccent={controlAccent}
          onSeek={session.controls.seek}
        />
      </View>

      <View
        style={[
          styles.transportRow,
          (compact || splitActive) && styles.transportRowCompact,
          stacked && styles.transportRowStacked,
          useSecondaryMenu && styles.transportRowUltraNarrow,
        ]}
      >
        {/* Shuffle */}
        {!useSecondaryMenu && (
          <Pressable
            testID="np-shuffle"
            accessibilityRole="button"
            accessibilityLabel={session.shuffle ? 'Shuffle on' : 'Shuffle off'}
            accessibilityState={{ selected: session.shuffle }}
            onPress={session.controls.toggleShuffle}
            style={({ pressed }) => [
              styles.modeButton,
              layout.isNarrow && styles.modeButtonNarrow,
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
              size={layout.isNarrow ? 22 : compact || splitActive ? 24 : 26}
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
        )}

        {/* Previous */}
        <Pressable
          testID="np-previous"
          accessibilityRole="button"
          accessibilityLabel="Previous track"
          disabled={!session.hasPrevious}
          onPress={session.controls.previous}
          style={({ pressed }) => [
            styles.skipButton,
            layout.isNarrow && styles.skipButtonNarrow,
            pressed && { backgroundColor: subtlePillBg },
            !session.hasPrevious && styles.disabledControl,
          ]}
        >
          <MusicIcon
            name="prev"
            size={layout.isNarrow ? 26 : compact || splitActive ? 28 : 32}
            color={colors.textPrimary}
          />
        </Pressable>

        {/* Primary Play / Pause */}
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
              (compact || splitActive) && styles.playButtonCompact,
              layout.isNarrow && styles.playButtonNarrow,
              dark ? styles.playShadowDark : styles.playShadowLight,
              { backgroundColor: controlAccent },
            ]}
          >
            {showLoadingSpinner ? (
              <ActivityIndicator
                testID="np-loading-indicator"
                size="small"
                color={controlAccentContrast}
              />
            ) : (
              <Animated.View
                style={[
                  !session.togglePauses && styles.playIconOpticalOffset,
                  { transform: [{ scale: iconFlip }] },
                ]}
              >
                <MusicIcon
                  name={session.togglePauses ? 'pause' : 'play'}
                  size={layout.isNarrow ? 28 : compact || splitActive ? 30 : 36}
                  color={controlAccentContrast}
                />
              </Animated.View>
            )}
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
            layout.isNarrow && styles.skipButtonNarrow,
            pressed && { backgroundColor: subtlePillBg },
            !session.hasNext && styles.disabledControl,
          ]}
        >
          <MusicIcon
            name="next"
            size={layout.isNarrow ? 26 : compact || splitActive ? 28 : 32}
            color={colors.textPrimary}
          />
        </Pressable>

        {/* Repeat */}
        {!useSecondaryMenu && (
          <Pressable
            testID="np-repeat"
            accessibilityRole="button"
            accessibilityLabel={repeatLabel}
            accessibilityState={{ selected: session.repeat !== 0 }}
            onPress={session.controls.cycleRepeat}
            style={({ pressed }) => [
              styles.modeButton,
              layout.isNarrow && styles.modeButtonNarrow,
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
              size={layout.isNarrow ? 22 : compact || splitActive ? 24 : 26}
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
        )}
      </View>
    </>
  );

  // Single unified ScrollView tree so resizing across breakpoints and toggling
  // Split Player preserves TrackArtwork (vinyl rotation) and WaveProgressBar
  // animation continuity without unmounting or remounting, while allowing
  // smooth vertical scrolling whenever vertical space is constrained.
  return (
    <View testID="now-playing-screen" style={styles.splitRoot}>
      <ScrollView
        scrollEnabled={stacked && !narrowQueueOnly}
        bounces={false}
        showsVerticalScrollIndicator={false}
        style={[
          splitActive ? styles.splitPlayerPaneWrap : styles.stageWrap,
          narrowQueueOnly && styles.hiddenPane,
        ]}
        contentContainerStyle={[
          splitActive
            ? styles.splitPlayerPane
            : stacked
            ? styles.stageStacked
            : styles.stage,
          !splitActive && {
            paddingHorizontal: horizontalPad,
            gap,
          },
        ]}
      >
        <View style={styles.artColumn}>{artworkNode}</View>
        <View
          style={
            splitActive
              ? styles.infoColumnSplit
              : stacked
              ? styles.infoColumnStacked
              : styles.infoColumn
          }
        >
          {metadataNode}
          {controlsNode}
        </View>
      </ScrollView>

      {queueOpen && (
        <View
          style={splitActive ? styles.splitQueuePane : styles.fullQueuePane}
        >
          <QueuePanel
            fullPane={!splitActive}
            onClose={() => setQueueOpen(false)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stageWrap: {
    flex: 1,
  },
  stage: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: spacing.lg,
  },
  stageStacked: {
    flexGrow: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  splitRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  splitPlayerPaneWrap: {
    flex: 1.32,
  },
  splitPlayerPane: {
    flexGrow: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl + 4,
    paddingBottom: spacing.lg + 6,
    gap: spacing.sm + 4,
  },
  hiddenPane: {
    display: 'none',
  },
  splitQueuePane: {
    flex: 1,
  },
  fullQueuePane: {
    flex: 1,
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
  infoColumnSplit: {
    width: '100%',
    maxWidth: 620,
    justifyContent: 'center',
    gap: spacing.md - 2,
  },
  infoColumnStacked: {
    width: '100%',
    maxWidth: 540,
    justifyContent: 'center',
    gap: spacing.sm + 2,
  },
  metadataBlock: {
    gap: spacing.xs,
  },
  metadataBlockStacked: {
    gap: 6,
  },
  title: {
    fontSize: 35,
    lineHeight: 42,
    fontWeight: '600',
    letterSpacing: -0.75,
  },
  titleCompact: {
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.45,
  },
  titleNarrow: {
    fontSize: 21,
    lineHeight: 27,
    letterSpacing: -0.35,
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
  artistNarrow: {
    fontSize: 15,
    lineHeight: 20,
  },
  metaActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  metaActionRowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.xs + 2,
  },
  contextRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contextRowStacked: {
    flex: 0,
  },
  contextText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    flexShrink: 1,
  },
  utilityButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  utilityButtonsStacked: {
    flexWrap: 'wrap',
  },
  utilityCircle: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityPill: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.sm + 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  utilityPillNarrow: {
    paddingHorizontal: spacing.sm + 2,
  },
  utilityPillText: {
    fontSize: 13,
  },
  secondaryMenu: {
    marginTop: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  secondaryMenuPill: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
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
  transportRowStacked: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  transportRowUltraNarrow: {
    justifyContent: 'space-evenly',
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
  modeButtonNarrow: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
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
  skipButtonNarrow: {
    width: 52,
    height: 52,
    borderRadius: 26,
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
  playButtonNarrow: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  disabledControl: {
    opacity: 0.3,
  },
  pressed: {
    opacity: 0.72,
  },
});
