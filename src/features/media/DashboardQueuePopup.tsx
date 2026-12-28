import { SystemBarsModal } from '../../components/ui/SystemBarsModal';
import { memo, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { fallbackArtworkColors } from '../music/ambientPalette';
import { MusicIcon } from '../music/components/MusicIcon';
import { formatDurationMs, queueDisplayMetadata } from '../music/musicFormat';
import {
  useEffectiveQueue,
  type EffectiveQueueRow,
} from '../music/useEffectiveQueue';
import { useTrackArtwork } from '../music/useTrackArtwork';
import { VideoThumbnail } from '../video/components/VideoThumbnail';
import type { UnifiedMediaSession } from './unifiedMedia';

function QueueSquareArt({
  mediaId,
  sourceId,
  size = 42,
}: {
  mediaId: string;
  sourceId?: string;
  size?: number;
}) {
  const { colors, mode } = useTheme();
  const { artwork } = useTrackArtwork(mediaId, sourceId, {
    maxSize: 160,
    includePalette: false,
  });
  const [failedUri, setFailedUri] = useState<string>();
  const fallback = useMemo(
    () => fallbackArtworkColors(mediaId, mode, colors),
    [colors, mediaId, mode],
  );
  const uri = artwork?.uri && failedUri !== artwork.uri ? artwork.uri : null;

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.artBox,
        {
          width: size,
          height: size,
          backgroundColor: colors.surfaceElevated,
          experimental_backgroundImage: uri
            ? undefined
            : fallback.sleeveGradient,
          borderColor: colors.glassBorder,
        },
      ]}
    >
      {uri ? (
        <Image
          accessible={false}
          source={{ uri }}
          resizeMethod="resize"
          resizeMode="cover"
          fadeDuration={0}
          onError={() => setFailedUri(uri)}
          style={styles.artImage}
        />
      ) : (
        <MusicIcon
          name="media"
          size={Math.round(size * 0.44)}
          color={fallback.primaryHex}
        />
      )}
    </View>
  );
}

function DashboardQueueRowComponent({
  row,
  videoMode,
  onSelect,
}: {
  row: EffectiveQueueRow;
  videoMode: boolean;
  onSelect: (entryId: string, showVideo: boolean) => void;
}) {
  const { mode } = useTheme();
  const dark = mode === 'dark';
  const entry = row.entry;
  const formatted = useMemo(() => queueDisplayMetadata(entry), [entry]);
  const showVideo = videoMode && entry.kind === 'video';
  const subtitle = showVideo
    ? formatDurationMs(entry.duration)
    : formatted.artist;

  const pressedBg = dark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(16, 24, 36, 0.06)';
  const dividerColor = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.07)';

  return (
    <Pressable
      testID={`dashboard-queue-item-${entry.entryId}`}
      accessibilityRole="button"
      accessibilityLabel={
        formatted.artist
          ? `Play ${formatted.title} by ${formatted.artist}`
          : `Play ${formatted.title}`
      }
      onPress={() => onSelect(entry.entryId, showVideo)}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: pressedBg },
      ]}
    >
      {showVideo ? (
        <VideoThumbnail
          mediaId={entry.mediaId}
          sourceId={entry.sourceId}
          decodeSize={240}
          showDuration={false}
          style={styles.videoArt}
        />
      ) : (
        <QueueSquareArt mediaId={entry.mediaId} sourceId={entry.sourceId} />
      )}
      <View style={[styles.rowMeta, { borderBottomColor: dividerColor }]}>
        <AppText numberOfLines={1} style={styles.rowTitle}>
          {formatted.title}
        </AppText>
        {subtitle && (
          <AppText variant="caption" muted numberOfLines={1}>
            {subtitle}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

const DashboardQueueRow = memo(DashboardQueueRowComponent);

function DashboardQueuePopupBody({
  session,
  onSelectEntry,
  onClose,
}: {
  session: UnifiedMediaSession;
  onSelectEntry: (entryId: string, showVideo: boolean) => void;
  onClose: () => void;
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';

  const queue = useEffectiveQueue(
    true,
    session.queueRevision ?? 0,
    session.queueSize ?? 0,
    session.shuffle,
    session.currentEntryId,
    session.effectiveIndex ?? 0,
  );

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.11)'
    : 'rgba(16, 24, 36, 0.09)';
  const currentBg = dark
    ? 'rgba(255, 255, 255, 0.055)'
    : 'rgba(16, 24, 36, 0.045)';

  const upcomingCount = Math.max(
    0,
    session.effectiveIndex !== undefined &&
      session.effectiveIndex >= 0 &&
      session.queueSize !== undefined
      ? session.queueSize - session.effectiveIndex - 1
      : queue.upcoming.length,
  );

  const video = session.builtInAppId === 'tonsu-video';
  const videoMode = session.requestedMode === 'video';
  const itemLabel = videoMode ? 'item' : 'track';
  const modeNote =
    upcomingCount > 0
      ? [
          session.shuffle ? 'Shuffled order' : undefined,
          session.repeat === 1
            ? 'Repeat one active'
            : session.repeat === 2
            ? 'Repeat all'
            : undefined,
        ]
          .filter(Boolean)
          .join(' · ')
      : '';

  const { hasMore, loadingMore, loadMore } = queue;
  // A current item beyond the first page can leave no rows to scroll yet.
  const needsPage =
    upcomingCount > 0 &&
    queue.upcoming.length === 0 &&
    !queue.loading &&
    !loadingMore &&
    !queue.error &&
    hasMore;
  useEffect(() => {
    if (needsPage) loadMore();
  }, [loadMore, needsPage]);

  const currentSubtitle = video
    ? formatDurationMs(session.durationMs)
    : session.artist;
  const currentStatusLabel =
    session.status === 'unavailable'
      ? 'Unavailable'
      : session.playing
      ? 'Playing'
      : session.buffering
      ? 'Buffering'
      : session.status === 'ended'
      ? 'Ended'
      : 'Paused';

  return (
    <View style={styles.backdrop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close Up Next queue"
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />

      <View
        testID="dashboard-queue-popup"
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, borderColor: hairline },
        ]}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: hairline }]}>
          <View style={styles.headerMeta}>
            <AppText variant="heading" style={styles.headerTitle}>
              Up Next
            </AppText>
            <AppText variant="caption" muted numberOfLines={1}>
              {[
                upcomingCount === 0
                  ? `No upcoming ${itemLabel}s`
                  : `${upcomingCount} upcoming ${itemLabel}${
                      upcomingCount === 1 ? '' : 's'
                    }`,
                modeNote,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
          <Pressable
            testID="dashboard-queue-close"
            accessibilityRole="button"
            accessibilityLabel="Close queue"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon name="close" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>

        {/* Highlighted Current Track */}
        <View
          testID="dashboard-queue-current"
          style={[
            styles.currentBanner,
            { backgroundColor: currentBg, borderBottomColor: hairline },
          ]}
        >
          <View
            style={[
              styles.currentBar,
              {
                backgroundColor: session.playing
                  ? colors.accent
                  : colors.textMuted,
              },
            ]}
          />
          {session.mediaId &&
            (video ? (
              <VideoThumbnail
                mediaId={session.mediaId}
                sourceId={session.mediaSourceId}
                decodeSize={240}
                showDuration={false}
                style={styles.videoArt}
              />
            ) : (
              <QueueSquareArt
                mediaId={session.mediaId}
                sourceId={session.mediaSourceId}
              />
            ))}
          <View style={styles.currentMeta}>
            <AppText
              numberOfLines={1}
              style={[
                styles.currentTitle,
                {
                  color: session.playing ? colors.accent : colors.textPrimary,
                },
              ]}
            >
              {session.title}
            </AppText>
            {currentSubtitle && (
              <AppText variant="caption" muted numberOfLines={1}>
                {currentSubtitle}
              </AppText>
            )}
          </View>
          <View
            style={[
              styles.stateBadge,
              {
                borderColor: session.playing
                  ? colors.glassBorderActive
                  : hairline,
              },
            ]}
          >
            <MusicIcon
              name={session.playing ? 'pause' : 'play'}
              size={10}
              color={session.playing ? colors.accent : colors.textSecondary}
            />
            <AppText
              variant="caption"
              style={[
                styles.stateBadgeText,
                {
                  color: session.playing ? colors.accent : colors.textSecondary,
                },
              ]}
            >
              {currentStatusLabel}
            </AppText>
          </View>
        </View>

        {/* Scrollable Upcoming List */}
        {queue.loading ||
        needsPage ||
        (loadingMore && !queue.upcoming.length) ? (
          <View style={styles.centered}>
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        ) : queue.error ? (
          <View style={styles.centered}>
            <AppText muted>{queue.error}</AppText>
          </View>
        ) : (
          <FlatList
            data={queue.upcoming}
            keyExtractor={row => row.entry.entryId}
            onEndReached={queue.hasMore ? queue.loadMore : undefined}
            onEndReachedThreshold={0.4}
            contentContainerStyle={[
              styles.listContent,
              queue.upcoming.length === 0 && styles.listEmpty,
            ]}
            ListEmptyComponent={
              <View testID="dashboard-queue-empty" style={styles.centered}>
                <MusicIcon name="queue" size={26} color={colors.textMuted} />
                <AppText variant="label">Nothing else queued</AppText>
                <AppText variant="caption" muted style={styles.emptySubtitle}>
                  {videoMode
                    ? 'Open Tonsu Video to browse videos or folders.'
                    : 'Open Tonsu Music to browse songs, folders, or playlists.'}
                </AppText>
              </View>
            }
            renderItem={({ item }) => (
              <DashboardQueueRow
                row={item}
                videoMode={videoMode}
                onSelect={onSelectEntry}
              />
            )}
          />
        )}
      </View>
    </View>
  );
}

export function DashboardQueuePopup({
  visible,
  session,
  onSelectEntry,
  onClose,
}: {
  visible: boolean;
  session?: UnifiedMediaSession;
  onSelectEntry?: (entryId: string, showVideo: boolean) => void;
  onClose: () => void;
}) {
  const supported = Boolean(
    session &&
      session.origin === 'internal' &&
      session.canViewQueue &&
      onSelectEntry,
  );

  // Close safely if active session switches to an external source or becomes idle.
  useEffect(() => {
    if (visible && !supported) {
      onClose();
    }
  }, [onClose, supported, visible]);

  if (!visible || !supported || !session || !onSelectEntry) return null;

  return (
    <SystemBarsModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onClose}
    >
      <DashboardQueuePopupBody
        session={session}
        onSelectEntry={onSelectEntry}
        onClose={onClose}
      />
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 6, 12, 0.60)',
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '82%',
    minHeight: 300,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 24px 56px rgba(0, 0, 0, 0.45)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontSize: 18,
    lineHeight: 23,
  },
  closeButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  currentBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
  },
  currentMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  currentTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '600',
  },
  stateBadge: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  stateBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  listContent: {
    paddingVertical: spacing.xxs,
  },
  listEmpty: {
    flexGrow: 1,
  },
  row: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md + 2,
    paddingRight: spacing.lg,
    gap: spacing.sm + 2,
  },
  rowMeta: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  rowTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  videoArt: {
    width: 75,
    flexShrink: 0,
  },
  artBox: {
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  artImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.xs,
  },
  emptySubtitle: {
    textAlign: 'center',
    maxWidth: 280,
  },
  pressed: {
    opacity: 0.72,
  },
});
