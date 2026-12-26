import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { touchTarget } from '../../../design-system/tokens';
import { BuiltInAppIcon } from '../../dock/AppIcon';
import type { BuiltInAppId } from '../../dock/model';
import type { ResolvedArtwork } from '../../media-library/mediaLibrary';
import { useDelayedBuffering } from '../../media/useDelayedBuffering';
import {
  fallbackArtworkColors,
  resolveAmbientPalette,
} from '../../music/ambientPalette';
import { MusicIcon } from '../../music/components/MusicIcon';
import { WaveProgressBar } from '../../music/components/WaveProgressBar';
import { VideoThumbnail } from '../../video/components/VideoThumbnail';
import { GlassPanel } from './GlassPanel';
import { HudIcon } from './HudIcon';

export type MediaSession = {
  id?: string;
  origin?: 'internal' | 'external';
  sourceName?: string;
  sourceIconUri?: string;
  mediaId?: string;
  mediaSourceId?: string;
  builtInAppId?: BuiltInAppId;
  togglePauses?: boolean;
  title?: string;
  artist?: string;
  artworkUri?: string;
  artworkPalette?: ResolvedArtwork['palette'];
  playing: boolean;
  buffering?: boolean;
  unavailable?: boolean;
  elapsedSeconds?: number;
  durationSeconds?: number;
  positionMs?: number;
  durationMs?: number;
  canSeek?: boolean;
  shuffle?: boolean;
  canShuffle?: boolean;
  canViewQueue?: boolean;
  preview?: boolean;
  previous?: () => void;
  togglePlayback?: () => void;
  next?: () => void;
  seek?: (positionMs: number) => void;
  toggleShuffle?: () => void;
  openQueue?: () => void;
  openApp?: () => void;
};

function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(
      2,
      '0',
    )}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(142, 197, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Refined square dashboard artwork:
 * - Displays real album artwork, static video thumbnail, or external artwork when available.
 * - Falls back to a deliberate tonal square with a clean music-note symbol (no vinyl disc).
 */
function DashboardSquareArtwork({
  session,
  size,
  borderRadius,
}: {
  session: MediaSession;
  size: number;
  borderRadius: number;
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const [failedUri, setFailedUri] = useState<string>();

  const showImage = Boolean(
    session.artworkUri && failedUri !== session.artworkUri,
  );
  const fallback = useMemo(
    () =>
      fallbackArtworkColors(
        session.mediaId ?? session.id ?? session.title ?? 'media',
        mode,
        colors,
      ),
    [colors, mode, session.id, session.mediaId, session.title],
  );

  const fallbackBg = dark
    ? `linear-gradient(145deg, ${hexToRgba(
        fallback.primaryHex,
        0.26,
      )} 0%, rgba(18, 28, 44, 0.92) 100%)`
    : `linear-gradient(145deg, ${hexToRgba(
        fallback.primaryHex,
        0.18,
      )} 0%, rgba(232, 240, 250, 0.96) 100%)`;

  return (
    <View
      testID="dashboard-square-artwork"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.artworkFrame,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: colors.surfaceElevated,
          experimental_backgroundImage: showImage ? undefined : fallbackBg,
          borderColor: colors.glassBorder,
        },
      ]}
    >
      {showImage ? (
        <Image
          accessible={false}
          source={{ uri: session.artworkUri }}
          resizeMethod="resize"
          resizeMode="cover"
          fadeDuration={150}
          onError={() => setFailedUri(session.artworkUri)}
          style={styles.artworkImage}
        />
      ) : (
        <View
          style={[
            styles.fallbackGlyphRing,
            {
              width: Math.round(size * 0.54),
              height: Math.round(size * 0.54),
              borderRadius: Math.round(size * 0.27),
              backgroundColor: hexToRgba(
                fallback.primaryHex,
                dark ? 0.2 : 0.14,
              ),
            },
          ]}
        >
          <MusicIcon
            name="media"
            size={Math.round(size * 0.3)}
            color={dark ? '#F5F7FA' : fallback.primaryHex}
          />
        </View>
      )}
    </View>
  );
}

function SourceBadge({ session }: { session: MediaSession }) {
  const { colors } = useTheme();
  const [iconFailed, setIconFailed] = useState<string>();

  const label = session.preview
    ? 'Media preview'
    : session.sourceName?.trim() || undefined;
  if (!label) return null;

  return (
    <View style={styles.sourceRow}>
      {session.origin === 'internal' ? (
        <BuiltInAppIcon id={session.builtInAppId ?? 'tonsu-music'} size={14} />
      ) : session.sourceIconUri && iconFailed !== session.sourceIconUri ? (
        <Image
          accessible={false}
          source={{ uri: session.sourceIconUri }}
          fadeDuration={0}
          onError={() => setIconFailed(session.sourceIconUri)}
          style={styles.sourceAppIcon}
        />
      ) : (
        <MusicIcon name="media" size={12} color={colors.textMuted} />
      )}
      <AppText
        variant="caption"
        muted
        numberOfLines={1}
        style={styles.sourceLabel}
      >
        {label}
      </AppText>
    </View>
  );
}

function DashboardProgress({
  positionMs,
  durationMs,
  playing,
  buffering,
  canSeek,
  accentColor,
  onSeek,
}: {
  positionMs?: number;
  durationMs?: number;
  playing: boolean;
  buffering: boolean;
  canSeek: boolean;
  accentColor: string;
  onSeek?: (positionMs: number) => void;
}) {
  const validDuration =
    durationMs !== undefined && Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : 0;
  const validPosition =
    positionMs !== undefined && Number.isFinite(positionMs) && positionMs >= 0
      ? Math.min(positionMs, validDuration || positionMs)
      : undefined;

  if (validDuration <= 0 || validPosition === undefined) return null;

  const fraction = Math.max(0, Math.min(1, validPosition / validDuration));
  const elapsedSec = validPosition / 1000;
  const durationSec = validDuration / 1000;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Track progress"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(fraction * 100),
        text: `${formatTime(elapsedSec)} of ${formatTime(durationSec)}`,
      }}
      style={styles.progressSection}
    >
      <WaveProgressBar
        positionMs={validPosition}
        durationMs={validDuration}
        playing={playing}
        buffering={buffering}
        canSeek={Boolean(canSeek && onSeek)}
        accentColor={accentColor}
        compact
        showTimestamps={false}
        onSeek={onSeek}
      />
      <View style={styles.timesRow}>
        <AppText variant="caption" muted style={styles.timeText}>
          {formatTime(elapsedSec)}
        </AppText>
        <AppText variant="caption" muted style={styles.timeText}>
          {formatTime(durationSec)}
        </AppText>
      </View>
    </View>
  );
}

export function MediaPanel({
  compact,
  featured = false,
  session,
  onOpenMusic,
  backdrop,
  statusMessage,
  accessRequired,
  onEnableMediaAccess,
}: {
  compact: boolean;
  featured?: boolean;
  statusMessage?: string;
  accessRequired?: boolean;
  onEnableMediaAccess?: () => void;
  session?: MediaSession;
  onOpenMusic?: () => void;
  backdrop?: {
    root: RefObject<ComponentRef<typeof View> | null>;
    source: ImageSourcePropType;
  };
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const { width, height } = useWindowDimensions();
  const featuredFull = featured && !compact;
  const surfaceRef = useRef<ComponentRef<typeof View>>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number }>();
  const [panelWidth, setPanelWidth] = useState(0);
  const playScale = useRef(new Animated.Value(1)).current;

  // Delayed buffering presentation (500ms) prevents transient flicker on track changes/resume.
  const showBufferingIndicator = useDelayedBuffering(
    Boolean(session?.buffering),
    session?.id,
    500,
  );

  const root = backdrop?.root;
  const measureBackdrop = useCallback(() => {
    if (!root?.current) return;
    surfaceRef.current?.measureLayout(root.current, (x, y) =>
      setOrigin(current =>
        current && current.x === x && current.y === y ? current : { x, y },
      ),
    );
  }, [root]);

  useLayoutEffect(() => {
    measureBackdrop();
  }, [measureBackdrop, width, height]);

  const ambientTint = useMemo(() => {
    if (!session) return undefined;
    const seed = session.mediaId ?? session.id ?? session.title ?? 'media';
    const resolved = resolveAmbientPalette(
      session.artworkPalette ?? null,
      seed,
      mode,
      colors,
    );
    const primary = resolved.atmosphericTint || colors.accent;
    return dark
      ? `linear-gradient(135deg, ${hexToRgba(primary, 0.2)} 0%, ${hexToRgba(
          primary,
          0.06,
        )} 46%, rgba(8, 14, 24, 0.0) 100%)`
      : `linear-gradient(135deg, ${hexToRgba(primary, 0.12)} 0%, ${hexToRgba(
          primary,
          0.03,
        )} 48%, rgba(255, 255, 255, 0.0) 100%)`;
  }, [colors, dark, mode, session]);

  const animatePlay = (toValue: number) => {
    Animated.spring(playScale, {
      toValue,
      useNativeDriver: true,
      speed: 38,
      bounciness: 4,
    }).start();
  };

  const positionMs =
    session?.positionMs !== undefined
      ? session.positionMs
      : session?.elapsedSeconds !== undefined
      ? session.elapsedSeconds * 1000
      : undefined;
  const durationMs =
    session?.durationMs !== undefined
      ? session.durationMs
      : session?.durationSeconds !== undefined
      ? session.durationSeconds * 1000
      : undefined;

  const hasTransport = Boolean(
    session && (session.previous || session.togglePlayback || session.next),
  );
  // Show Shuffle & Queue for supported internal sessions whenever width comfortably fits 5 controls.
  const showExtendedControls = Boolean(
    session &&
      (session.canShuffle || session.canViewQueue) &&
      (!compact || panelWidth === 0 || panelWidth >= 220),
  );

  const artworkSize = featuredFull ? 84 : compact ? 46 : 58;
  const artworkRadius = featuredFull ? 15 : compact ? 10 : 12;
  const openTarget =
    session?.openApp ?? (session?.preview ? onOpenMusic : undefined);
  const togglePauses = session?.togglePauses ?? session?.playing;
  const unsupportedTransportStyle =
    session?.origin === 'external'
      ? styles.hiddenControl
      : styles.disabledControl;

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';
  const subtlePill = dark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(16, 24, 36, 0.06)';
  const mutedControlColor = dark
    ? 'rgba(245, 247, 250, 0.64)'
    : 'rgba(16, 24, 36, 0.56)';

  return (
    <View
      ref={surfaceRef}
      collapsable={false}
      onLayout={event => {
        setPanelWidth(event.nativeEvent.layout.width);
        measureBackdrop();
      }}
    >
      <GlassPanel
        style={[
          styles.panel,
          dark ? styles.panelDark : styles.panelLight,
          compact && styles.compact,
        ]}
      >
        {backdrop && origin && (
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            style={StyleSheet.absoluteFill}
          >
            <Image
              accessible={false}
              source={backdrop.source}
              resizeMode="cover"
              blurRadius={6}
              fadeDuration={0}
              style={[
                styles.backdrop,
                { width, height, left: -origin.x, top: -origin.y },
              ]}
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                dark ? styles.tintDark : styles.tintLight,
              ]}
            />
          </View>
        )}

        {/* Restrained artwork-derived ambient wash */}
        {ambientTint && (
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            style={[
              StyleSheet.absoluteFill,
              { experimental_backgroundImage: ambientTint },
            ]}
          />
        )}

        {/* IDLE STATE */}
        {!session && (
          <View
            testID="media-panel-idle"
            style={[
              styles.idleContainer,
              compact && styles.idleCompact,
              featuredFull && styles.idleFeatured,
            ]}
          >
            <View style={styles.idleHeader}>
              <View
                style={[
                  styles.idleEmblem,
                  featuredFull && styles.idleEmblemFeatured,
                  {
                    backgroundColor: hexToRgba(
                      colors.accent,
                      dark ? 0.16 : 0.12,
                    ),
                    borderColor: hexToRgba(colors.accent, dark ? 0.28 : 0.2),
                  },
                ]}
              >
                <MusicIcon
                  name="media"
                  color={colors.accent}
                  size={featuredFull ? 26 : 21}
                />
              </View>
              <View style={styles.idleCopy}>
                <AppText
                  variant="heading"
                  style={[
                    styles.idleTitle,
                    compact && styles.compactTitle,
                    featuredFull && styles.featuredIdleTitle,
                  ]}
                >
                  No media playing
                </AppText>
                <AppText
                  variant="caption"
                  muted
                  numberOfLines={2}
                  style={styles.idleSubtitle}
                >
                  {statusMessage || 'Play local music or open an app'}
                </AppText>
              </View>
            </View>

            <View style={[styles.idleFooter, { borderTopColor: hairline }]}>
              {onOpenMusic && (
                <Pressable
                  testID="media-panel-open-music"
                  accessibilityRole="button"
                  accessibilityLabel="Open Music"
                  onPress={onOpenMusic}
                  style={({ pressed }) => [
                    styles.idleActionRow,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.idleActionLeft}>
                    <BuiltInAppIcon id="tonsu-music" size={20} />
                    <AppText
                      variant="label"
                      style={[styles.openLabel, { color: colors.accent }]}
                    >
                      Open Music
                    </AppText>
                  </View>
                  <HudIcon name="arrow" color={colors.textMuted} size={14} />
                </Pressable>
              )}

              {onEnableMediaAccess && accessRequired && (
                <Pressable
                  testID="media-panel-enable-external"
                  accessibilityRole="button"
                  accessibilityLabel="Enable Media Access"
                  onPress={onEnableMediaAccess}
                  style={({ pressed }) => [
                    styles.secondaryActionRow,
                    { borderTopColor: hairline },
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText
                    variant="caption"
                    muted
                    numberOfLines={1}
                    style={styles.secondaryActionLabel}
                  >
                    Allow external media apps
                  </AppText>
                  <HudIcon name="arrow" color={colors.textMuted} size={12} />
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* ACTIVE MEDIA SESSION */}
        {session && (
          <View
            testID="media-panel-active"
            style={[
              styles.activeBody,
              compact && styles.activeBodyCompact,
              featuredFull && styles.activeBodyFeatured,
            ]}
          >
            {/* Tappable Source + Metadata (left) + Square Artwork (right) */}
            <Pressable
              testID="media-panel-header-open"
              accessibilityRole={openTarget ? 'button' : 'none'}
              accessibilityLabel={
                openTarget
                  ? `Open ${session.sourceName || 'music app'}`
                  : undefined
              }
              disabled={!openTarget}
              onPress={openTarget}
              style={({ pressed }) => [
                styles.headerPressable,
                pressed && openTarget && styles.pressed,
              ]}
            >
              <SourceBadge session={session} />

              <View
                style={[
                  styles.heroRow,
                  compact && styles.heroRowCompact,
                  featuredFull && styles.heroRowFeatured,
                ]}
              >
                <View style={styles.metaColumn}>
                  <AppText
                    variant="heading"
                    numberOfLines={2}
                    style={[
                      styles.title,
                      compact && styles.compactTitle,
                      featuredFull && styles.featuredTitle,
                    ]}
                  >
                    {session.title || 'Untitled track'}
                  </AppText>
                  {!!session.artist && (
                    <AppText
                      variant={featuredFull ? 'label' : 'caption'}
                      muted
                      numberOfLines={1}
                      style={styles.artist}
                    >
                      {session.artist}
                    </AppText>
                  )}
                  {!!statusMessage && (
                    <AppText
                      variant="caption"
                      numberOfLines={1}
                      style={[
                        styles.statusLine,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {statusMessage}
                    </AppText>
                  )}
                </View>

                {session.builtInAppId === 'tonsu-video' && session.mediaId ? (
                  <VideoThumbnail
                    mediaId={session.mediaId}
                    sourceId={session.mediaSourceId}
                    decodeSize={240}
                    showDuration={false}
                    resizeMode="contain"
                    borderRadius={artworkRadius}
                    style={[
                      styles.videoArtwork,
                      {
                        width:
                          artworkSize + (compact ? 16 : featuredFull ? 36 : 24),
                      },
                    ]}
                  />
                ) : (
                  <DashboardSquareArtwork
                    session={session}
                    size={artworkSize}
                    borderRadius={artworkRadius}
                  />
                )}
              </View>
            </Pressable>

            {/* Full-width Signature Native Wave Progress Bar */}
            <DashboardProgress
              positionMs={positionMs}
              durationMs={durationMs}
              playing={session.playing}
              buffering={Boolean(session.buffering)}
              canSeek={Boolean(session.canSeek && session.seek)}
              accentColor={colors.accent}
              onSeek={session.seek}
            />

            {/* Balanced Playback Controls Row */}
            {hasTransport && (
              <View
                style={[
                  styles.transportRow,
                  showExtendedControls && styles.transportRowExtended,
                  compact && styles.transportRowCompact,
                  featuredFull && styles.transportRowFeatured,
                ]}
              >
                {/* Shuffle (Internal Tonsu Music only) */}
                {showExtendedControls && (
                  <Pressable
                    testID="media-panel-shuffle"
                    accessibilityRole="button"
                    accessibilityLabel={
                      session.shuffle ? 'Shuffle on' : 'Shuffle off'
                    }
                    accessibilityState={{
                      selected: Boolean(session.shuffle),
                      disabled: !session.toggleShuffle,
                    }}
                    disabled={!session.toggleShuffle}
                    onPress={session.toggleShuffle}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.auxButton,
                      featuredFull && styles.auxButtonFeatured,
                      session.shuffle && { backgroundColor: subtlePill },
                      !session.toggleShuffle && styles.disabledControl,
                      pressed && { backgroundColor: subtlePill },
                    ]}
                  >
                    <MusicIcon
                      name="shuffle"
                      size={featuredFull ? 20 : 17}
                      color={
                        session.shuffle ? colors.accent : mutedControlColor
                      }
                    />
                    <View
                      style={[
                        styles.shuffleDot,
                        session.shuffle
                          ? { backgroundColor: colors.accent }
                          : styles.shuffleDotHidden,
                      ]}
                    />
                  </Pressable>
                )}

                {/* Previous */}
                {session.previous ? (
                  <Pressable
                    testID="media-panel-previous"
                    accessibilityRole="button"
                    accessibilityLabel="Previous track"
                    onPress={session.previous}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.skipButton,
                      showExtendedControls && styles.skipButtonCompact,
                      featuredFull && styles.skipButtonFeatured,
                      pressed && { backgroundColor: subtlePill },
                    ]}
                  >
                    <MusicIcon
                      name="prev"
                      size={featuredFull ? 24 : compact ? 18 : 20}
                      color={colors.textPrimary}
                    />
                  </Pressable>
                ) : (
                  <View
                    style={[
                      styles.skipButton,
                      showExtendedControls && styles.skipButtonCompact,
                      featuredFull && styles.skipButtonFeatured,
                      unsupportedTransportStyle,
                    ]}
                    importantForAccessibility="no-hide-descendants"
                  >
                    <MusicIcon
                      name="prev"
                      size={featuredFull ? 24 : compact ? 18 : 20}
                      color={colors.textMuted}
                    />
                  </View>
                )}

                {/* Primary Play / Pause (hosts unobtrusive delayed buffering spinner) */}
                {session.togglePlayback ? (
                  <Animated.View style={{ transform: [{ scale: playScale }] }}>
                    <Pressable
                      testID="media-panel-toggle"
                      accessibilityRole="button"
                      accessibilityLabel={
                        togglePauses ? 'Pause playback' : 'Play'
                      }
                      onPress={session.togglePlayback}
                      onPressIn={() => animatePlay(0.92)}
                      onPressOut={() => animatePlay(1)}
                      style={[
                        styles.playButton,
                        compact && styles.playButtonCompact,
                        featuredFull && styles.playButtonFeatured,
                        dark ? styles.playShadowDark : styles.playShadowLight,
                        { backgroundColor: colors.accent },
                      ]}
                    >
                      {showBufferingIndicator ? (
                        <ActivityIndicator
                          testID="media-panel-buffering-indicator"
                          size="small"
                          color={colors.accentContrast}
                        />
                      ) : (
                        <View
                          style={
                            !togglePauses
                              ? styles.playIconOpticalOffset
                              : undefined
                          }
                        >
                          <MusicIcon
                            name={togglePauses ? 'pause' : 'play'}
                            size={featuredFull ? 26 : compact ? 19 : 21}
                            color={colors.accentContrast}
                          />
                        </View>
                      )}
                    </Pressable>
                  </Animated.View>
                ) : (
                  <View
                    style={[
                      styles.playButton,
                      compact && styles.playButtonCompact,
                      featuredFull && styles.playButtonFeatured,
                      unsupportedTransportStyle,
                      { backgroundColor: subtlePill },
                    ]}
                    importantForAccessibility="no-hide-descendants"
                  >
                    <MusicIcon
                      name={session.playing ? 'pause' : 'play'}
                      size={featuredFull ? 26 : compact ? 19 : 21}
                      color={colors.textMuted}
                    />
                  </View>
                )}

                {/* Next */}
                {session.next ? (
                  <Pressable
                    testID="media-panel-next"
                    accessibilityRole="button"
                    accessibilityLabel="Next track"
                    onPress={session.next}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.skipButton,
                      showExtendedControls && styles.skipButtonCompact,
                      featuredFull && styles.skipButtonFeatured,
                      pressed && { backgroundColor: subtlePill },
                    ]}
                  >
                    <MusicIcon
                      name="next"
                      size={featuredFull ? 24 : compact ? 18 : 20}
                      color={colors.textPrimary}
                    />
                  </Pressable>
                ) : (
                  <View
                    style={[
                      styles.skipButton,
                      showExtendedControls && styles.skipButtonCompact,
                      featuredFull && styles.skipButtonFeatured,
                      unsupportedTransportStyle,
                    ]}
                    importantForAccessibility="no-hide-descendants"
                  >
                    <MusicIcon
                      name="next"
                      size={featuredFull ? 24 : compact ? 18 : 20}
                      color={colors.textMuted}
                    />
                  </View>
                )}

                {/* Queue Popup Button (internal session) */}
                {showExtendedControls && (
                  <Pressable
                    testID="media-panel-queue"
                    accessibilityRole="button"
                    accessibilityLabel="Open Up Next queue"
                    accessibilityState={{ disabled: !session.openQueue }}
                    disabled={!session.openQueue}
                    onPress={session.openQueue}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.auxButton,
                      featuredFull && styles.auxButtonFeatured,
                      !session.openQueue && styles.disabledControl,
                      pressed && { backgroundColor: subtlePill },
                    ]}
                  >
                    <MusicIcon
                      name="queue"
                      size={featuredFull ? 20 : 18}
                      color={mutedControlColor}
                    />
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
      </GlassPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  panelDark: {
    backgroundColor: 'rgba(11, 18, 30, 0.80)',
    experimental_backgroundImage: undefined,
  },
  panelLight: {
    backgroundColor: 'rgba(246, 250, 254, 0.84)',
    experimental_backgroundImage: undefined,
  },
  compact: {
    borderRadius: 18,
  },
  backdrop: {
    position: 'absolute',
  },
  tintDark: {
    backgroundColor: 'rgba(9, 15, 26, 0.72)',
  },
  tintLight: {
    backgroundColor: 'rgba(248, 252, 255, 0.72)',
  },
  // Idle state
  idleContainer: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 6,
    gap: 14,
  },
  idleCompact: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 10,
  },
  idleFeatured: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 8,
    gap: 18,
  },
  idleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  idleEmblem: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  idleEmblemFeatured: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  idleCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  idleTitle: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  featuredIdleTitle: {
    fontSize: 20,
    lineHeight: 25,
  },
  idleSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  idleFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  idleActionRow: {
    minHeight: touchTarget.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  idleActionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  openLabel: {
    fontSize: 13.5,
  },
  secondaryActionRow: {
    minHeight: 38,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  secondaryActionLabel: {
    fontSize: 11.5,
  },
  // Active state
  activeBody: {
    paddingHorizontal: 15,
    paddingTop: 13,
    paddingBottom: 12,
    gap: 6,
  },
  activeBodyCompact: {
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 9,
    gap: 5,
  },
  activeBodyFeatured: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 11,
  },
  headerPressable: {
    gap: 6,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroRowCompact: {
    gap: 8,
  },
  heroRowFeatured: {
    gap: 16,
  },
  videoArtwork: { flexShrink: 0 },
  artworkFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
    boxShadow: '0 6px 16px rgba(0, 0, 0, 0.20)',
  },
  artworkImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  fallbackGlyphRing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaColumn: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sourceAppIcon: {
    width: 14,
    height: 14,
    borderRadius: 4,
  },
  sourceLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '500',
    flexShrink: 1,
  },
  title: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '600',
    letterSpacing: -0.35,
  },
  compactTitle: {
    fontSize: 14.5,
    lineHeight: 18,
  },
  featuredTitle: {
    fontSize: 21,
    lineHeight: 25,
    letterSpacing: -0.45,
  },
  artist: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  statusLine: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
    marginTop: 1,
  },
  progressSection: {
    gap: 1,
    marginTop: 2,
  },
  timesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -2,
  },
  timeText: {
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    marginTop: 2,
  },
  transportRowExtended: {
    justifyContent: 'space-between',
  },
  transportRowCompact: {
    justifyContent: 'space-between',
    marginTop: 0,
  },
  transportRowFeatured: {
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 4,
  },
  auxButton: {
    width: 40,
    height: 44,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  auxButtonFeatured: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  shuffleDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  shuffleDotHidden: {
    backgroundColor: 'transparent',
  },
  skipButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButtonCompact: {
    width: 42,
    height: 44,
    borderRadius: 21,
  },
  skipButtonFeatured: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  playButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonCompact: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  playButtonFeatured: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  playShadowDark: {
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.36)',
  },
  playShadowLight: {
    boxShadow: '0 6px 16px rgba(16, 30, 56, 0.16)',
  },
  playIconOpticalOffset: {
    marginLeft: 2,
  },
  hiddenControl: { opacity: 0 },
  disabledControl: {
    opacity: 0.28,
  },
  pressed: {
    opacity: 0.72,
  },
});
