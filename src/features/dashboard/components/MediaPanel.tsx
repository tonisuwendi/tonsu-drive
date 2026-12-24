import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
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
import { GlassPanel } from './GlassPanel';
import { HudIcon, type HudIconName } from './HudIcon';

export type MediaSession = {
  title?: string;
  artist?: string;
  artworkUri?: string;
  playing: boolean;
  elapsedSeconds?: number;
  durationSeconds?: number;
  preview?: boolean;
  previous?: () => void;
  togglePlayback?: () => void;
  next?: () => void;
};

const waveAsset = require('../assets/icons/progress-wave.png');

function formatTime(seconds: number) {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function TrackProgress({
  elapsed,
  duration,
}: {
  elapsed?: number;
  duration?: number;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  if (
    elapsed === undefined ||
    duration === undefined ||
    !Number.isFinite(elapsed) ||
    !Number.isFinite(duration) ||
    elapsed < 0 ||
    duration <= 0
  )
    return null;

  const position = Math.min(elapsed, duration);
  const fraction = position / duration;
  const edge = `${fraction * 100}%` as const;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Track progress"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(fraction * 100),
        text: `${formatTime(position)} of ${formatTime(duration)}`,
      }}
      style={styles.progress}
    >
      <View
        style={styles.waveLane}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
      >
        <Image
          accessible={false}
          source={waveAsset}
          resizeMode="stretch"
          style={[styles.waveTrack, { tintColor: colors.textSecondary }]}
        />
        {width > 0 && position > 0 && (
          <>
            <View style={[styles.waveClip, { width: edge }]}>
              <Image
                accessible={false}
                source={waveAsset}
                resizeMode="stretch"
                style={[styles.wave, { width, tintColor: colors.accent }]}
              />
            </View>
            <View
              style={[
                styles.waveTip,
                {
                  left: edge,
                  top: 3 + 3.25 * Math.sin(20 * Math.PI * fraction),
                  backgroundColor: colors.accent,
                },
              ]}
            />
          </>
        )}
      </View>
      <View style={styles.times}>
        <AppText variant="caption" muted style={styles.time}>
          {formatTime(position)}
        </AppText>
        <AppText variant="caption" muted style={styles.time}>
          {formatTime(duration)}
        </AppText>
      </View>
    </View>
  );
}

function TrackControl({
  action,
  icon,
  label,
  preview,
  featured,
}: {
  action?: () => void;
  icon: HudIconName;
  label: string;
  preview?: boolean;
  featured: boolean;
}) {
  const { colors } = useTheme();
  if (!action) {
    return (
      <View
        style={[styles.control, featured && styles.featuredControl]}
        importantForAccessibility="no-hide-descendants"
      >
        {preview && <HudIcon name={icon} color={colors.textMuted} size={21} />}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={action}
      style={({ pressed }) => [
        styles.control,
        featured && styles.featuredControl,
        pressed && styles.pressed,
      ]}
    >
      <HudIcon
        name={icon}
        color={colors.textPrimary}
        size={featured ? 25 : 21}
      />
    </Pressable>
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
  const showTransport =
    session && (session.previous || session.togglePlayback || session.next);

  return (
    <View ref={surfaceRef} collapsable={false} onLayout={measureBackdrop}>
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
        {!session && (
          <View
            style={[
              styles.emptyState,
              compact && styles.emptyCompact,
              featuredFull && styles.featuredEmpty,
            ]}
          >
            <View style={styles.emptyHeader}>
              <View
                style={[
                  styles.emptyIcon,
                  { backgroundColor: colors.glassHighlight },
                ]}
              >
                <HudIcon name="media" color={colors.accent} size={22} />
              </View>
              <View style={styles.emptyCopy}>
                <AppText
                  variant="heading"
                  style={[styles.emptyTitle, compact && styles.compactTitle]}
                >
                  {accessRequired ? 'Connect your music' : 'Nothing playing'}
                </AppText>
                <AppText
                  variant="caption"
                  muted
                  style={styles.emptyDescription}
                >
                  {statusMessage ||
                    (accessRequired
                      ? 'Allow access to control playback.'
                      : 'Choose a music app')}
                </AppText>
              </View>
            </View>
            {(onEnableMediaAccess || onOpenMusic) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  onEnableMediaAccess ? 'Enable Media Access' : 'Open Music'
                }
                onPress={onEnableMediaAccess || onOpenMusic}
                style={({ pressed }) => [
                  styles.emptyAction,
                  {
                    borderTopColor: colors.glassBorder,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <AppText
                  variant="label"
                  style={[styles.openLabel, { color: colors.accent }]}
                >
                  {onEnableMediaAccess ? 'Enable Media Access' : 'Open Music'}
                </AppText>
                <HudIcon name="arrow" color={colors.textMuted} size={14} />
              </Pressable>
            )}
          </View>
        )}
        {session && (
          <View
            style={[
              styles.cover,
              compact && styles.compactCover,
              featuredFull && styles.featuredCover,
            ]}
          >
            <View style={styles.metadata}>
              {session?.preview && (
                <AppText variant="caption" muted style={styles.kickerText}>
                  Media preview
                </AppText>
              )}
              <AppText
                variant="heading"
                numberOfLines={2}
                style={[
                  styles.title,
                  compact && styles.compactTitle,
                  featured &&
                    (compact
                      ? styles.featuredTitleCompact
                      : styles.featuredTitle),
                ]}
              >
                {session
                  ? session.title || 'Untitled track'
                  : accessRequired
                  ? 'Media access required'
                  : 'Nothing playing'}
              </AppText>
              {!!statusMessage && (
                <AppText variant="caption" muted>
                  {statusMessage}
                </AppText>
              )}
              {!!session?.artist && (
                <AppText
                  variant={featuredFull ? 'label' : 'caption'}
                  muted
                  numberOfLines={1}
                >
                  {session.artist}
                </AppText>
              )}
            </View>
            <View
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.artworkFrame,
                compact && styles.artworkFrameCompact,
                featured &&
                  (compact
                    ? styles.featuredArtworkCompact
                    : styles.featuredArtwork),
                { borderColor: colors.glassBorder },
              ]}
            >
              <View
                style={[
                  styles.record,
                  dark ? styles.recordDark : styles.recordLight,
                  { borderColor: colors.glassBorderActive },
                ]}
              >
                <View
                  style={[
                    styles.groove,
                    { borderColor: colors.glassBorderActive },
                  ]}
                >
                  <View
                    style={[
                      styles.recordLabel,
                      { backgroundColor: colors.glassHighlight },
                    ]}
                  >
                    <HudIcon
                      name="media"
                      color={colors.accent}
                      size={compact ? 16 : 23}
                    />
                  </View>
                </View>
              </View>
              {session?.artworkUri && (
                <Image
                  accessible={false}
                  source={{ uri: session.artworkUri }}
                  resizeMethod="resize"
                  resizeMode="cover"
                  fadeDuration={0}
                  style={styles.artwork}
                />
              )}
            </View>
          </View>
        )}
        {(showTransport ||
          (session?.elapsedSeconds !== undefined &&
            session.durationSeconds !== undefined)) && (
          <View
            style={[
              styles.deck,
              compact && styles.compactDeck,
              featuredFull && styles.featuredDeck,
            ]}
          >
            {session && (
              <TrackProgress
                elapsed={session.elapsedSeconds}
                duration={session.durationSeconds}
              />
            )}
            {showTransport && (
              <View
                style={[styles.transport, compact && styles.compactTransport]}
              >
                <TrackControl
                  action={session.previous}
                  preview={session.preview}
                  featured={featuredFull}
                  icon="prev"
                  label="Previous track"
                />
                {session.togglePlayback && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      session.playing ? 'Pause playback' : 'Play'
                    }
                    onPress={session.togglePlayback}
                    style={({ pressed }) => [
                      styles.transportButton,
                      featured && styles.featuredPlay,
                      featuredFull && styles.featuredPlayFull,
                      featured && { backgroundColor: colors.accent },
                      pressed && styles.pressed,
                    ]}
                  >
                    <HudIcon
                      name={session.playing ? 'pause' : 'play'}
                      color={
                        featured ? colors.accentContrast : colors.textPrimary
                      }
                      size={featuredFull ? 34 : compact ? 24 : 29}
                    />
                  </Pressable>
                )}
                <TrackControl
                  action={session.next}
                  preview={session.preview}
                  featured={featuredFull}
                  icon="next"
                  label="Next track"
                />
              </View>
            )}
          </View>
        )}
      </GlassPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyState: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 4,
    gap: 14,
  },
  emptyCompact: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 2,
    gap: 10,
  },
  emptyHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  emptyIcon: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCopy: { flex: 1, gap: 3 },
  emptyTitle: { fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  emptyDescription: { fontSize: 12, lineHeight: 18 },
  emptyAction: {
    minHeight: 48,
    paddingHorizontal: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  panel: { borderRadius: 23, overflow: 'hidden' },
  panelDark: {
    backgroundColor: 'rgba(11,19,32,0.78)',
    experimental_backgroundImage: undefined,
  },
  panelLight: {
    backgroundColor: 'rgba(245,249,253,0.81)',
    experimental_backgroundImage: undefined,
  },
  compact: { borderRadius: 16 },
  backdrop: { position: 'absolute' },
  tintDark: { backgroundColor: 'rgba(10,18,32,0.72)' },
  tintLight: { backgroundColor: 'rgba(249,252,255,0.71)' },
  cover: {
    paddingHorizontal: 15,
    paddingTop: 14,
    paddingBottom: 8,
    gap: 11,
    flexDirection: 'row',
    alignItems: 'center',
  },
  compactCover: {
    paddingHorizontal: 9,
    paddingTop: 9,
    paddingBottom: 6,
    gap: 7,
  },
  artworkFrame: {
    width: 70,
    height: 70,
    borderWidth: 1,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    boxShadow: '0 5px 12px rgba(2, 10, 28, 0.22)',
  },
  artworkFrameCompact: { width: 49, height: 49, borderRadius: 7 },
  artwork: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  kickerText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    marginBottom: 3,
  },
  record: {
    width: '90%',
    height: '90%',
    borderRadius: 50,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordDark: {
    experimental_backgroundImage:
      'linear-gradient(132deg, #0D192E, #254561 48%, #11233A 66%, #081529)',
  },
  recordLight: {
    experimental_backgroundImage:
      'linear-gradient(132deg, #B9DAF0, #F8FCFF 48%, #BCD8ED 66%, #E4F4FB)',
  },
  groove: {
    width: '81%',
    height: '81%',
    borderRadius: 50,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordLabel: {
    width: '68%',
    height: '68%',
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deck: { gap: 4, paddingHorizontal: 15, paddingBottom: 8 },
  compactDeck: {
    paddingHorizontal: 8,
    paddingBottom: 4,
    gap: 4,
  },
  metadata: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 20, lineHeight: 23, letterSpacing: -0.4 },
  compactTitle: { fontSize: 16, lineHeight: 19 },
  progress: { gap: 4 },
  waveLane: { height: 12, justifyContent: 'center' },
  waveTrack: { width: '100%', height: 12, opacity: 0.47 },
  waveClip: {
    position: 'absolute',
    height: 12,
    left: 0,
    top: 0,
    overflow: 'hidden',
  },
  wave: { height: 12 },
  waveTip: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    marginLeft: -3,
  },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { fontSize: 11, lineHeight: 15, fontVariant: ['tabular-nums'] },
  transport: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  compactTransport: { gap: 0, marginHorizontal: -8 },
  control: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transportButton: {
    minWidth: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredEmpty: { padding: 22, paddingBottom: 8, gap: 18 },
  featuredCover: { padding: 18, gap: 16 },
  featuredArtwork: { width: 126, height: 126, borderRadius: 15 },
  featuredArtworkCompact: { width: 74, height: 74, borderRadius: 10 },
  featuredTitle: { fontSize: 26, lineHeight: 30 },
  featuredTitleCompact: { fontSize: 18, lineHeight: 21 },
  featuredDeck: { paddingHorizontal: 18, paddingBottom: 14, gap: 10 },
  featuredControl: { width: 56, height: 56 },
  featuredPlay: { borderRadius: 30 },
  featuredPlayFull: { minWidth: 66, minHeight: 60 },
  openLabel: { fontSize: 13 },
  pressed: { opacity: 0.72 },
});
