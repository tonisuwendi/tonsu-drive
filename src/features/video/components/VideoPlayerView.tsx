import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import { useDelayedBuffering } from '../../media/useDelayedBuffering';
import { MusicIcon } from '../../music/components/MusicIcon';
import { friendlyPlaybackError } from '../../music/musicFormat';
import { VideoSurfaceView } from '../../playback/VideoSurfaceView';
import {
  useVideoLibrary,
  useVideoReducedMotion,
  useVideoSession,
} from '../VideoContext';
import { videoDisplayTitle, videoResolutionLabel } from '../videoFormat';
import { VideoQueuePanel } from './VideoQueuePanel';
import { VideoSeekBar } from './VideoSeekBar';

const AUTO_HIDE_MS = 4000;

type Props = {
  /** When true (e.g. arriving from Tonsu Music Watch Video), switches session to video mode once mounted. */
  autoSwitchToVideo?: boolean;
  onExit: () => void;
  onListenAsAudio: () => void;
};

/**
 * Immersive fullscreen video player with optional 60/40 split-view Up Next queue.
 * Keeps one stable VideoSurfaceView mounted across overlay toggles and split-view
 * transitions so playback never restarts or loses its native surface.
 */
export function VideoPlayerView({
  autoSwitchToVideo = false,
  onExit,
  onListenAsAudio,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const session = useVideoSession();
  const library = useVideoLibrary();
  const reducedMotion = useVideoReducedMotion();

  const [controlsVisible, setControlsVisible] = useState(true);
  const [queueOpen, setQueueOpen] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [interactionTick, setInteractionTick] = useState(0);

  const switchingToAudioRef = useRef(false);
  const autoSwitchedRef = useRef(false);
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isLoading = session.buffering || session.status === 'loading';
  const showBuffering = useDelayedBuffering(
    isLoading,
    session.current?.entryId,
    500,
  );

  // If entering from Tonsu Music ("Watch Video"), switch the shared session into
  // video mode once the surface view mounts, preserving queue & play/pause state.
  useEffect(() => {
    if (!autoSwitchToVideo || autoSwitchedRef.current || !session.hydrated) {
      return;
    }
    autoSwitchedRef.current = true;
    if (session.requestedMode !== 'video') {
      session.controls.setMode('video');
    }
  }, [
    autoSwitchToVideo,
    session.controls,
    session.hydrated,
    session.requestedMode,
  ]);

  // Pause video presentation cleanly on background or unmount UNLESS transitioning
  // explicitly via Listen as Audio.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next !== 'active' && !switchingToAudioRef.current) {
        session.controls.suspendVideo();
      }
    });
    return () => {
      sub.remove();
      if (!switchingToAudioRef.current) {
        session.controls.suspendVideo();
      }
    };
  }, [session.controls]);

  const mustKeepControls =
    !session.playing ||
    scrubbing ||
    queueOpen ||
    Boolean(session.error) ||
    session.status === 'error' ||
    session.status === 'sourceUnavailable' ||
    session.mode === 'audioOnly';

  const effectiveControlsVisible = controlsVisible || mustKeepControls;

  // Manage 4-second auto-hide timer cleanly
  useEffect(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (!effectiveControlsVisible || mustKeepControls) return;
    hideTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
      hideTimerRef.current = null;
    }, AUTO_HIDE_MS);
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [effectiveControlsVisible, interactionTick, mustKeepControls]);

  // Subtle fade transition for controls overlay
  useEffect(() => {
    if (reducedMotion) {
      overlayOpacity.setValue(effectiveControlsVisible ? 1 : 0);
      return;
    }
    const anim = Animated.timing(overlayOpacity, {
      toValue: effectiveControlsVisible ? 1 : 0,
      duration: effectiveControlsVisible ? 160 : 220,
      useNativeDriver: true,
      isInteraction: false,
    });
    anim.start();
    return () => anim.stop();
  }, [effectiveControlsVisible, overlayOpacity, reducedMotion]);

  const bumpInteraction = useCallback(() => {
    setControlsVisible(true);
    setInteractionTick(t => t + 1);
  }, []);

  const handleStageTap = useCallback(() => {
    if (mustKeepControls) {
      setControlsVisible(true);
      return;
    }
    setControlsVisible(prev => {
      const next = !prev;
      if (next) setInteractionTick(t => t + 1);
      return next;
    });
  }, [mustKeepControls]);

  const handleBack = useCallback(async () => {
    switchingToAudioRef.current = false;
    await session.controls.suspendVideo();
    onExit();
  }, [onExit, session.controls]);

  const canListenAsAudio =
    session.canListenAsAudio && session.status !== 'error';

  const handleListenAsAudio = useCallback(async () => {
    if (!canListenAsAudio) return;
    bumpInteraction();
    switchingToAudioRef.current = true;
    const ok = await session.controls.setMode('audioOnly');
    if (ok) {
      onListenAsAudio();
    } else {
      switchingToAudioRef.current = false;
    }
  }, [bumpInteraction, canListenAsAudio, onListenAsAudio, session.controls]);

  const current = session.current;
  const title = useMemo(
    () =>
      current
        ? videoDisplayTitle(current.title, current.filename)
        : 'No video playing',
    [current],
  );
  const sourceLabel = library.sourceName(current?.sourceId);
  const resLabel = videoResolutionLabel(
    session.videoWidth,
    session.videoHeight,
  );
  const secondaryLine = useMemo(() => {
    const parts: string[] = [];
    if (sourceLabel) parts.push(sourceLabel);
    if (resLabel) parts.push(resLabel);
    if (session.hasAudio === false) parts.push('Silent video');
    return parts.length > 0 ? parts.join(' · ') : null;
  }, [resLabel, session.hasAudio, sourceLabel]);

  const upcomingCount = Math.max(
    0,
    session.effectiveIndex >= 0
      ? session.queueSize - session.effectiveIndex - 1
      : Math.max(0, session.queueSize - 1),
  );

  const errorMessage =
    session.actionError ??
    (session.error ? friendlyPlaybackError(session.error) : null);

  const repeatLabel =
    session.repeat === 1
      ? 'Repeat one'
      : session.repeat === 2
      ? 'Repeat all'
      : 'Repeat off';

  const splitActive = queueOpen && width >= 760;
  const topPad = Math.max(insets.top, 12);
  const bottomPad = Math.max(insets.bottom, 14);
  const leftPad = Math.max(insets.left, 18);
  const rightPad = Math.max(insets.right, 18);

  const isAudioTrackInMixedQueue =
    Boolean(current) &&
    current?.kind === 'audio' &&
    session.mode === 'audioOnly';

  const transportRow = (compact: boolean) => (
    <View
      style={[
        styles.transportControls,
        compact && styles.transportControlsCompact,
      ]}
    >
      <Pressable
        testID="video-prev"
        accessibilityRole="button"
        accessibilityLabel="Previous video"
        disabled={!session.hasPrevious}
        onPress={() => {
          bumpInteraction();
          session.controls.previous();
        }}
        style={({ pressed }) => [
          styles.skipBtn,
          compact && styles.skipBtnCompact,
          pressed && styles.btnPressed,
          !session.hasPrevious && styles.disabled,
        ]}
      >
        <MusicIcon name="prev" size={compact ? 24 : 30} color="#F5F7FA" />
      </Pressable>

      <Pressable
        testID="video-toggle"
        accessibilityRole="button"
        accessibilityLabel={session.togglePauses ? 'Pause' : 'Play'}
        disabled={!current}
        onPress={() => {
          bumpInteraction();
          session.controls.toggle();
        }}
        style={({ pressed }) => [
          styles.playBtn,
          compact && styles.playBtnCompact,
          pressed && styles.playPressed,
          !current && styles.disabled,
        ]}
      >
        {showBuffering ? (
          <ActivityIndicator
            testID="video-buffering-indicator"
            size="small"
            color="#FFFFFF"
          />
        ) : (
          <View
            style={!session.togglePauses ? styles.playOpticalOffset : undefined}
          >
            <MusicIcon
              name={session.togglePauses ? 'pause' : 'play'}
              size={compact ? 25 : 32}
              color="#FFFFFF"
            />
          </View>
        )}
      </Pressable>

      <Pressable
        testID="video-next"
        accessibilityRole="button"
        accessibilityLabel="Next video"
        disabled={!session.hasNext}
        onPress={() => {
          bumpInteraction();
          session.controls.next();
        }}
        style={({ pressed }) => [
          styles.skipBtn,
          compact && styles.skipBtnCompact,
          pressed && styles.btnPressed,
          !session.hasNext && styles.disabled,
        ]}
      >
        <MusicIcon name="next" size={compact ? 24 : 30} color="#F5F7FA" />
      </Pressable>
    </View>
  );

  return (
    <View testID="tonsu-video-player" style={styles.root}>
      <StatusBar hidden />

      {/* Left / Fullscreen Video Stage — single stable VideoSurfaceView instance */}
      <View style={splitActive ? styles.splitLeft : styles.fullStage}>
        <View style={styles.surfaceContainer}>
          <VideoSurfaceView
            testID="fullscreen-video-surface"
            active
            style={StyleSheet.absoluteFill}
          />

          {/* Audio-only track inside mixed queue */}
          {isAudioTrackInMixedQueue && (
            <View pointerEvents="none" style={styles.mixedAudioPlaceholder}>
              <View style={styles.mixedAudioBadge}>
                <MusicIcon name="media" size={32} color="#F5F7FA" />
              </View>
              <AppText style={styles.mixedAudioTitle}>{title}</AppText>
              <AppText variant="caption" style={styles.mixedAudioSub}>
                Playing audio track in queue
              </AppText>
            </View>
          )}

          {/* Gesture tap target layer (prepared for M6.3 swipe/double-tap extensions) */}
          {!splitActive && (
            <Pressable
              testID="video-stage-tap"
              accessibilityRole="button"
              accessibilityLabel={
                effectiveControlsVisible ? 'Hide controls' : 'Show controls'
              }
              onPress={handleStageTap}
              style={StyleSheet.absoluteFill}
            />
          )}

          {/* Fullscreen Cinematic Controls Overlay */}
          {!splitActive && (
            <Animated.View
              testID="video-controls-overlay"
              pointerEvents={effectiveControlsVisible ? 'box-none' : 'none'}
              style={[styles.overlayLayer, { opacity: overlayOpacity }]}
            >
              {/* Subtle top directional scrim */}
              <View
                pointerEvents="none"
                style={[styles.topScrim, styles.topScrimGradient]}
              />
              {/* Subtle bottom directional scrim */}
              <View
                pointerEvents="none"
                style={[styles.bottomScrim, styles.bottomScrimGradient]}
              />

              {/* Top Controls Bar */}
              <View
                style={[
                  styles.topBar,
                  {
                    paddingTop: topPad,
                    paddingLeft: leftPad,
                    paddingRight: rightPad,
                  },
                ]}
              >
                <View style={styles.topLeft}>
                  <Pressable
                    testID="video-player-back"
                    accessibilityRole="button"
                    accessibilityLabel="Back to video library"
                    onPress={handleBack}
                    style={({ pressed }) => [
                      styles.circleBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <MusicIcon name="back" size={22} color="#F5F7FA" />
                  </Pressable>
                  <View style={styles.topTitleBlock}>
                    <AppText numberOfLines={1} style={styles.playerTitle}>
                      {title}
                    </AppText>
                    {secondaryLine && (
                      <AppText
                        variant="caption"
                        numberOfLines={1}
                        style={styles.playerSubtitle}
                      >
                        {secondaryLine}
                      </AppText>
                    )}
                  </View>
                </View>

                {current && session.status !== 'error' && (
                  <Pressable
                    testID="video-listen-as-audio"
                    accessibilityRole="button"
                    accessibilityLabel={
                      canListenAsAudio
                        ? 'Listen as Audio'
                        : 'Listen as Audio unavailable'
                    }
                    accessibilityState={{
                      disabled: !canListenAsAudio,
                    }}
                    disabled={!canListenAsAudio}
                    onPress={handleListenAsAudio}
                    style={({ pressed }) => [
                      styles.pillBtn,
                      !canListenAsAudio && styles.disabledPill,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <MusicIcon
                      name="headphones"
                      size={17}
                      color={
                        canListenAsAudio
                          ? '#F5F7FA'
                          : 'rgba(245, 247, 250, 0.45)'
                      }
                    />
                    <AppText
                      variant="label"
                      style={[
                        styles.pillText,
                        !canListenAsAudio && styles.pillTextDisabled,
                      ]}
                    >
                      {canListenAsAudio ? 'Listen as Audio' : 'No Audio Track'}
                    </AppText>
                  </Pressable>
                )}
              </View>

              {/* Center Transport Controls */}
              <View pointerEvents="box-none" style={styles.centerArea}>
                {errorMessage ? (
                  <View testID="video-player-error" style={styles.errorCard}>
                    <AppText style={styles.errorText}>{errorMessage}</AppText>
                    <View style={styles.errorActions}>
                      {session.hasNext && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            bumpInteraction();
                            session.controls.next();
                          }}
                          style={[
                            styles.errorActionBtn,
                            { backgroundColor: colors.accent },
                          ]}
                        >
                          <AppText
                            variant="label"
                            style={{ color: colors.accentContrast }}
                          >
                            Next video
                          </AppText>
                        </Pressable>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        onPress={handleBack}
                        style={styles.errorSecondaryBtn}
                      >
                        <AppText variant="label" style={styles.pillText}>
                          Back to Library
                        </AppText>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  transportRow(false)
                )}
              </View>

              {/* Bottom Controls Area: Straight Seek Bar + Shuffle / Repeat / Queue */}
              <View
                style={[
                  styles.bottomBar,
                  {
                    paddingBottom: bottomPad,
                    paddingLeft: leftPad,
                    paddingRight: rightPad,
                  },
                ]}
              >
                <VideoSeekBar
                  entryId={current?.entryId}
                  hasMedia={Boolean(current) && !errorMessage}
                  onSeek={pos => {
                    bumpInteraction();
                    session.controls.seek(pos);
                  }}
                  onScrubbingChange={setScrubbing}
                />

                <View style={styles.bottomActions}>
                  <View style={styles.bottomLeftModes}>
                    <Pressable
                      testID="video-shuffle"
                      accessibilityRole="button"
                      accessibilityLabel={
                        session.shuffle ? 'Shuffle on' : 'Shuffle off'
                      }
                      accessibilityState={{ selected: session.shuffle }}
                      onPress={() => {
                        bumpInteraction();
                        session.controls.toggleShuffle();
                      }}
                      style={({ pressed }) => [
                        styles.modeBtn,
                        session.shuffle && styles.modeBtnActive,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <MusicIcon
                        name="shuffle"
                        size={20}
                        color={
                          session.shuffle
                            ? colors.accent
                            : 'rgba(245, 247, 250, 0.78)'
                        }
                      />
                    </Pressable>

                    <Pressable
                      testID="video-repeat"
                      accessibilityRole="button"
                      accessibilityLabel={repeatLabel}
                      accessibilityState={{ selected: session.repeat !== 0 }}
                      onPress={() => {
                        bumpInteraction();
                        session.controls.cycleRepeat();
                      }}
                      style={({ pressed }) => [
                        styles.modeBtn,
                        session.repeat !== 0 && styles.modeBtnActive,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <MusicIcon
                        name={session.repeat === 1 ? 'repeatOne' : 'repeat'}
                        size={20}
                        color={
                          session.repeat !== 0
                            ? colors.accent
                            : 'rgba(245, 247, 250, 0.78)'
                        }
                      />
                    </Pressable>
                  </View>

                  <Pressable
                    testID="video-queue-toggle"
                    accessibilityRole="button"
                    accessibilityLabel="Show Up Next queue"
                    onPress={() => {
                      bumpInteraction();
                      setQueueOpen(true);
                    }}
                    style={({ pressed }) => [
                      styles.pillBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <MusicIcon name="queue" size={18} color="#F5F7FA" />
                    <AppText variant="label" style={styles.pillText}>
                      {upcomingCount > 0
                        ? `Up Next · ${upcomingCount}`
                        : 'Up Next'}
                    </AppText>
                  </Pressable>
                </View>
              </View>
            </Animated.View>
          )}
        </View>

        {/* Compact Docked Controls below video when 60/40 Split-View Queue is open */}
        {splitActive && (
          <View
            testID="video-split-controls"
            style={[
              styles.splitDock,
              {
                paddingLeft: leftPad,
                paddingRight: spacing.lg,
                paddingBottom: bottomPad,
              },
            ]}
          >
            <View style={styles.splitMetaRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to video library"
                onPress={handleBack}
                style={({ pressed }) => [
                  styles.splitBackBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <MusicIcon name="back" size={20} color="#F5F7FA" />
              </Pressable>
              <View style={styles.splitTitleCol}>
                <AppText numberOfLines={1} style={styles.splitTitle}>
                  {title}
                </AppText>
                {secondaryLine && (
                  <AppText
                    variant="caption"
                    numberOfLines={1}
                    style={styles.playerSubtitle}
                  >
                    {secondaryLine}
                  </AppText>
                )}
              </View>
              {current && canListenAsAudio && (
                <Pressable
                  testID="video-split-listen-as-audio"
                  accessibilityRole="button"
                  accessibilityLabel="Listen as Audio"
                  onPress={handleListenAsAudio}
                  style={({ pressed }) => [
                    styles.splitAudioBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <MusicIcon name="headphones" size={16} color="#F5F7FA" />
                  <AppText variant="caption" style={styles.pillText}>
                    Listen as Audio
                  </AppText>
                </Pressable>
              )}
            </View>

            <VideoSeekBar
              entryId={current?.entryId}
              hasMedia={Boolean(current) && !errorMessage}
              compact
              onSeek={session.controls.seek}
              onScrubbingChange={setScrubbing}
            />

            <View style={styles.splitTransportRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  session.shuffle ? 'Shuffle on' : 'Shuffle off'
                }
                onPress={session.controls.toggleShuffle}
                style={styles.modeBtn}
              >
                <MusicIcon
                  name="shuffle"
                  size={19}
                  color={
                    session.shuffle
                      ? colors.accent
                      : 'rgba(245, 247, 250, 0.72)'
                  }
                />
              </Pressable>
              {transportRow(true)}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={repeatLabel}
                onPress={session.controls.cycleRepeat}
                style={styles.modeBtn}
              >
                <MusicIcon
                  name={session.repeat === 1 ? 'repeatOne' : 'repeat'}
                  size={19}
                  color={
                    session.repeat !== 0
                      ? colors.accent
                      : 'rgba(245, 247, 250, 0.72)'
                  }
                />
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {/* Right Split-View Up Next Queue (~40% width) */}
      {queueOpen && (
        <View
          style={[
            splitActive ? styles.splitRight : styles.narrowQueueOverlay,
            { paddingTop: insets.top, paddingRight: insets.right },
          ]}
        >
          <VideoQueuePanel onClose={() => setQueueOpen(false)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#000000',
  },
  fullStage: {
    flex: 1,
  },
  splitLeft: {
    flex: 1.5,
    backgroundColor: '#000000',
  },
  splitRight: {
    flex: 1,
    backgroundColor: '#0D121B',
  },
  narrowQueueOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0D121B',
  },
  surfaceContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  mixedAudioPlaceholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0A0F18',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.xl,
  },
  mixedAudioBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  mixedAudioTitle: {
    color: '#F5F7FA',
    fontSize: 20,
    fontWeight: '600',
  },
  mixedAudioSub: {
    color: 'rgba(245, 247, 250, 0.65)',
  },
  overlayLayer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
  },
  topScrimGradient: {
    experimental_backgroundImage:
      'linear-gradient(180deg, rgba(0, 0, 0, 0.72) 0%, rgba(0, 0, 0, 0.28) 58%, rgba(0, 0, 0, 0) 100%)',
  },
  bottomScrim: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 160,
  },
  bottomScrimGradient: {
    experimental_backgroundImage:
      'linear-gradient(0deg, rgba(0, 0, 0, 0.78) 0%, rgba(0, 0, 0, 0.34) 62%, rgba(0, 0, 0, 0) 100%)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  topLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  circleBtn: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    backgroundColor: 'rgba(12, 16, 24, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  topTitleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  playerTitle: {
    color: '#F5F7FA',
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '600',
  },
  playerSubtitle: {
    color: 'rgba(245, 247, 250, 0.70)',
    fontSize: 12.5,
    lineHeight: 16,
  },
  pillBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(12, 16, 24, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 0,
  },
  disabledPill: {
    opacity: 0.55,
  },
  pillText: {
    color: '#F5F7FA',
    fontSize: 13.5,
    fontWeight: '600',
  },
  pillTextDisabled: {
    color: 'rgba(245, 247, 250, 0.55)',
  },
  centerArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  transportControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 36,
  },
  transportControlsCompact: {
    gap: 20,
  },
  skipBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(10, 14, 22, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnCompact: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  playBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(10, 14, 22, 0.68)',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnCompact: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  playOpticalOffset: {
    transform: [{ translateX: 2 }],
  },
  playPressed: {
    transform: [{ scale: 0.94 }],
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
  },
  errorCard: {
    backgroundColor: 'rgba(12, 16, 24, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: radius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
    maxWidth: 440,
  },
  errorText: {
    color: '#F5F7FA',
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  errorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorActionBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md + 4,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  errorSecondaryBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    justifyContent: 'center',
  },
  bottomBar: {
    gap: spacing.xs,
  },
  bottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  bottomLeftModes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  modeBtn: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  splitDock: {
    backgroundColor: '#0A0E16',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.10)',
    paddingTop: spacing.xs + 4,
    gap: 6,
  },
  splitMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  splitBackBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  splitTitle: {
    color: '#F5F7FA',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  splitAudioBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  splitTransportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  btnPressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.34,
  },
});
