import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import {
  trackIdentityKey,
  type PlaylistRecord,
  type SavedTrackSnapshot,
} from '../collectionsModel';
import { formatDisplayMetadata } from '../mediaDisplayFormatter';
import {
  useMusicCollectionsContext,
  useMusicFeedback,
  useMusicLibrary,
  useMusicSession,
} from '../MusicContext';
import { formatDurationMs } from '../musicFormat';
import { useMusicLayout } from '../musicLayout';
import {
  useResolvedCollectionTracks,
  type ResolvedCollectionTrack,
} from '../useResolvedCollectionTracks';
import { BulkAddSongsModal } from './BulkAddSongsModal';
import { EmptyState } from './EmptyState';
import { MusicIcon } from './MusicIcon';
import { ConfirmActionDialog, PlaylistNameDialog } from './PlaylistDialogs';
import { TrackArtwork } from './TrackArtwork';

const DETAIL_ROW_HEIGHT = 68;

type DraggableCollectionRowProps = {
  item: ResolvedCollectionTrack;
  index: number;
  total: number;
  active: boolean;
  playing: boolean;
  reorderable: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  dragTranslateY: Animated.Value;
  onPress: (item: ResolvedCollectionTrack) => void;
  onMore: (item: ResolvedCollectionTrack, index: number) => void;
  onDragStart: (index: number) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: (commit: boolean) => void;
};

function CollectionTrackRowComponent({
  item,
  index,
  active,
  playing,
  reorderable,
  isDragging,
  isDropTarget,
  dragTranslateY,
  onPress,
  onMore,
  onDragStart,
  onDragMove,
  onDragEnd,
}: DraggableCollectionRowProps) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const { isNarrow } = useMusicLayout();
  const entry = item.entry;
  const snap = item.snapshot;
  const available = item.status === 'available';

  const formatted = useMemo(
    () =>
      formatDisplayMetadata({
        title: entry?.title ?? snap.title,
        artist: entry?.artist ?? snap.artist,
        album: entry?.album ?? snap.album,
        filename: entry?.filename ?? snap.filename,
        folderName: entry?.folderId,
      }),
    [entry, snap],
  );

  const duration = formatDurationMs(entry?.duration ?? snap.duration);
  const subtitleParts: string[] = [];
  if (formatted.artist) subtitleParts.push(formatted.artist);
  if ((entry?.kind ?? snap.kind) === 'video') subtitleParts.push('Video');
  const subtitle = subtitleParts.length > 0 ? subtitleParts.join(' · ') : null;

  const callbacksRef = useRef({ onDragStart, onDragMove, onDragEnd, index });
  callbacksRef.current = { onDragStart, onDragMove, onDragEnd, index };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => reorderable,
        onMoveShouldSetPanResponder: () => reorderable,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          callbacksRef.current.onDragStart(callbacksRef.current.index);
        },
        onPanResponderMove: (_evt, gesture) => {
          callbacksRef.current.onDragMove(gesture.dy);
        },
        onPanResponderRelease: () => {
          callbacksRef.current.onDragEnd(true);
        },
        onPanResponderTerminate: () => {
          callbacksRef.current.onDragEnd(false);
        },
      }),
    [reorderable],
  );

  const activeBg = dark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(16, 24, 36, 0.06)';
  const pressedBg = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.05)';
  const dividerColor = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.07)';

  return (
    <Animated.View
      style={[
        styles.rowShell,
        active && { backgroundColor: activeBg },
        isDropTarget &&
          !isDragging && [
            styles.rowDropTarget,
            { borderTopColor: colors.accent },
          ],
        isDragging && [
          styles.rowDragging,
          {
            backgroundColor: colors.surfaceElevated,
            transform: [{ translateY: dragTranslateY }, { scale: 1.01 }],
          },
        ],
      ]}
    >
      {active && (
        <View style={[styles.activeBar, { backgroundColor: colors.accent }]} />
      )}

      {reorderable && (
        <View
          testID={`playlist-drag-handle-${index}`}
          accessible
          accessibilityLabel={`Drag to reorder ${formatted.title}`}
          style={styles.dragHandle}
          {...panResponder.panHandlers}
        >
          <MusicIcon name="dragHandle" size={18} color={colors.textMuted} />
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          available
            ? `${formatted.title}${subtitle ? `, ${subtitle}` : ''}`
            : `${formatted.title}, unavailable`
        }
        onPress={() => onPress(item)}
        style={({ pressed }) => [
          styles.rowMain,
          !reorderable &&
            (isNarrow ? styles.rowMainIndentedNarrow : styles.rowMainIndented),
          !available && styles.unavailableRow,
          pressed && { backgroundColor: pressedBg },
        ]}
      >
        <View style={[styles.artWrap, isNarrow && styles.artWrapNarrow]}>
          <TrackArtwork
            mediaId={snap.mediaId}
            sourceId={snap.sourceId}
            kind={entry?.kind ?? snap.kind}
            size={isNarrow ? 44 : 46}
            borderRadius={isNarrow ? 8 : 9}
          />
        </View>

        <View
          style={[
            styles.rowContent,
            isNarrow && styles.rowContentNarrow,
            { borderBottomColor: dividerColor },
          ]}
        >
          <View style={styles.meta}>
            <AppText
              numberOfLines={1}
              style={[
                styles.title,
                active && styles.activeTitle,
                active && { color: colors.accent },
              ]}
            >
              {formatted.title}
            </AppText>
            {subtitle && (
              <AppText variant="caption" muted numberOfLines={1}>
                {subtitle}
              </AppText>
            )}
          </View>

          <View style={[styles.trailing, isNarrow && styles.trailingNarrow]}>
            {!available ? (
              <View style={[styles.statusChip, { borderColor: dividerColor }]}>
                <AppText variant="caption" muted style={styles.statusChipText}>
                  {item.status === 'offline' ? 'Offline' : 'Unavailable'}
                </AppText>
              </View>
            ) : active ? (
              <View
                style={[
                  styles.liveBadge,
                  isNarrow && styles.liveBadgeNarrow,
                  dark ? styles.liveBadgeDark : styles.liveBadgeLight,
                  { borderColor: colors.glassBorderActive },
                ]}
              >
                <MusicIcon
                  name={playing ? 'pause' : 'play'}
                  size={11}
                  color={colors.accent}
                />
                {!isNarrow && (
                  <AppText
                    variant="caption"
                    style={[styles.liveBadgeText, { color: colors.accent }]}
                  >
                    {playing ? 'Playing' : 'Paused'}
                  </AppText>
                )}
              </View>
            ) : null}

            {available && duration && (
              <AppText
                variant="caption"
                muted
                style={[styles.duration, active && { color: colors.accent }]}
              >
                {duration}
              </AppText>
            )}
          </View>
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More options for ${formatted.title}`}
        onPress={() => onMore(item, index)}
        style={({ pressed }) => [
          styles.moreButton,
          isNarrow && styles.moreButtonNarrow,
          { borderBottomColor: dividerColor },
          pressed && { backgroundColor: pressedBg },
        ]}
      >
        <MusicIcon name="more" size={18} color={colors.textSecondary} />
      </Pressable>
    </Animated.View>
  );
}

const CollectionTrackRow = memo(CollectionTrackRowComponent);

type Props = {
  kind: 'favorites' | 'playlist';
  playlist?: PlaylistRecord;
  onBack: () => void;
  onBrowseSongs: () => void;
};

export function CollectionDetailView({
  kind,
  playlist,
  onBack,
  onBrowseSongs,
}: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();
  const session = useMusicSession();
  const library = useMusicLibrary();
  const collections = useMusicCollectionsContext();
  const feedback = useMusicFeedback();

  const [renaming, setRenaming] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [addingSongs, setAddingSongs] = useState(false);

  const rawItems: readonly SavedTrackSnapshot[] =
    kind === 'favorites' ? collections.favorites : playlist?.items ?? [];

  const { tracks } = useResolvedCollectionTracks(rawItems, library.revision);

  const playableTracks = useMemo(
    () => tracks.filter(item => item.status === 'available'),
    [tracks],
  );
  const unavailableCount = tracks.length - playableTracks.length;

  // Drag-and-drop state for playlists
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const dragTranslateY = useRef(new Animated.Value(0)).current;
  const dragStateRef = useRef({ start: -1, target: -1 });

  const handleDragStart = useCallback(
    (idx: number) => {
      dragStateRef.current = { start: idx, target: idx };
      dragTranslateY.setValue(0);
      setDraggingIdx(idx);
      setDropIdx(idx);
    },
    [dragTranslateY],
  );

  const handleDragMove = useCallback(
    (dy: number) => {
      dragTranslateY.setValue(dy);
      const { start } = dragStateRef.current;
      if (start < 0) return;
      const offset = Math.round(dy / DETAIL_ROW_HEIGHT);
      const target = Math.max(0, Math.min(tracks.length - 1, start + offset));
      if (target !== dragStateRef.current.target) {
        dragStateRef.current.target = target;
        setDropIdx(target);
      }
    },
    [dragTranslateY, tracks.length],
  );

  const handleDragEnd = useCallback(
    (commit: boolean) => {
      const { start, target } = dragStateRef.current;
      dragStateRef.current = { start: -1, target: -1 };
      dragTranslateY.setValue(0);
      setDraggingIdx(null);
      setDropIdx(null);
      if (commit && playlist && start >= 0 && target >= 0 && start !== target) {
        collections.reorderPlaylist(playlist.id, start, target);
      }
    },
    [collections, dragTranslateY, playlist],
  );

  const handleTrackPress = useCallback(
    (item: ResolvedCollectionTrack) => {
      if (item.status !== 'available') {
        feedback.showToast(
          item.status === 'offline'
            ? 'Storage offline — reconnect drive to play'
            : 'This track is currently unavailable',
        );
        return;
      }
      const refs = playableTracks.map(row => ({
        mediaId: row.snapshot.mediaId,
        sourceId: row.snapshot.sourceId,
      }));
      const startIndex = playableTracks.findIndex(
        row =>
          row.snapshot.mediaId === item.snapshot.mediaId &&
          row.snapshot.sourceId === item.snapshot.sourceId,
      );
      session.controls.playRefs(refs, { startIndex: Math.max(0, startIndex) });
    },
    [feedback, playableTracks, session.controls],
  );

  const handlePlayAll = () => {
    const refs = playableTracks.map(row => ({
      mediaId: row.snapshot.mediaId,
      sourceId: row.snapshot.sourceId,
    }));
    session.controls.playRefs(refs, { shuffle: false });
  };

  const handleShuffleAll = () => {
    const refs = playableTracks.map(row => ({
      mediaId: row.snapshot.mediaId,
      sourceId: row.snapshot.sourceId,
    }));
    session.controls.playRefs(refs, { shuffle: true });
  };

  const handleMore = useCallback(
    (item: ResolvedCollectionTrack, index: number) => {
      feedback.openTrackActions({
        snapshot: item.snapshot,
        available: item.status === 'available',
        playlistContext: playlist
          ? {
              playlistId: playlist.id,
              playlistName: playlist.name,
              index,
              total: tracks.length,
            }
          : undefined,
      });
    },
    [feedback, playlist, tracks.length],
  );

  const handleDeletePlaylist = async () => {
    if (!playlist) return;
    setConfirmingDelete(false);
    await collections.deletePlaylist(playlist.id);
    feedback.showToast('Playlist deleted');
    onBack();
  };

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';
  const controlSurface = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.055)';

  const title =
    kind === 'favorites' ? 'Favorites' : playlist?.name ?? 'Playlist';
  const countText = tracks.length === 1 ? '1 track' : `${tracks.length} tracks`;
  const hasPlayable = playableTracks.length > 0;
  const activeMediaId = session.current?.mediaId;
  const activeSourceId = session.current?.sourceId;

  const playlistManagementButtons =
    kind === 'playlist' && playlist ? (
      <>
        <Pressable
          testID="playlist-rename-button"
          accessibilityRole="button"
          accessibilityLabel="Rename playlist"
          onPress={() => setRenaming(true)}
          style={({ pressed }) => [
            styles.iconPill,
            { backgroundColor: controlSurface },
            pressed && styles.pressed,
          ]}
        >
          <MusicIcon name="edit" size={17} color={colors.textPrimary} />
        </Pressable>
        <Pressable
          testID="playlist-delete-button"
          accessibilityRole="button"
          accessibilityLabel="Delete playlist"
          onPress={() => setConfirmingDelete(true)}
          style={({ pressed }) => [
            styles.iconPill,
            { backgroundColor: controlSurface },
            pressed && styles.pressed,
          ]}
        >
          <MusicIcon name="trash" size={17} color={colors.textSecondary} />
        </Pressable>
      </>
    ) : null;

  const addSongsButton =
    kind === 'playlist' && playlist ? (
      <Pressable
        testID="playlist-add-songs-button"
        accessibilityRole="button"
        accessibilityLabel="Add songs to playlist"
        onPress={() => setAddingSongs(true)}
        style={({ pressed }) => [
          styles.pill,
          { backgroundColor: controlSurface },
          pressed && styles.pressed,
        ]}
      >
        <MusicIcon name="plus" size={16} color={colors.textPrimary} />
        <AppText variant="label" style={styles.pillText}>
          Add Songs
        </AppText>
      </Pressable>
    ) : null;

  const playAllButton = (
    <Pressable
      testID="collection-play-all"
      accessibilityRole="button"
      accessibilityLabel="Play all"
      accessibilityState={{ disabled: !hasPlayable }}
      disabled={!hasPlayable}
      onPress={handlePlayAll}
      style={({ pressed }) => [
        styles.pill,
        layout.isNarrow && styles.pillFlex,
        { backgroundColor: controlSurface },
        (!hasPlayable || pressed) && {
          opacity: !hasPlayable ? 0.36 : 0.72,
        },
      ]}
    >
      <MusicIcon name="play" size={15} color={colors.textPrimary} />
      <AppText variant="label" style={styles.pillText}>
        Play All
      </AppText>
    </Pressable>
  );

  const shuffleButton = (
    <Pressable
      testID="collection-shuffle-all"
      accessibilityRole="button"
      accessibilityLabel="Shuffle all"
      accessibilityState={{ disabled: !hasPlayable }}
      disabled={!hasPlayable}
      onPress={handleShuffleAll}
      style={({ pressed }) => [
        styles.pill,
        layout.isNarrow && styles.pillFlex,
        { backgroundColor: hasPlayable ? colors.accent : controlSurface },
        (!hasPlayable || pressed) && {
          opacity: !hasPlayable ? 0.42 : 0.78,
        },
      ]}
    >
      <MusicIcon
        name="shuffle"
        size={16}
        color={hasPlayable ? colors.accentContrast : colors.textSecondary}
      />
      <AppText
        variant="label"
        style={[
          styles.pillText,
          {
            color: hasPlayable ? colors.accentContrast : colors.textSecondary,
          },
        ]}
      >
        Shuffle
      </AppText>
    </Pressable>
  );

  return (
    <View testID={`collection-detail-${kind}`} style={styles.container}>
      {/* Collection Header Bar */}
      {layout.isExpanded ? (
        <View style={[styles.headerBar, { borderBottomColor: hairline }]}>
          <Pressable
            testID="collection-detail-back"
            accessibilityRole="button"
            accessibilityLabel="Back to Collections"
            onPress={onBack}
            style={({ pressed }) => [
              styles.backButton,
              { backgroundColor: controlSurface },
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon name="back" size={18} color={colors.textPrimary} />
          </Pressable>

          <View style={styles.headerMeta}>
            <AppText numberOfLines={1} style={styles.headerTitle}>
              {title}
            </AppText>
            <AppText variant="caption" muted numberOfLines={1}>
              {unavailableCount > 0
                ? `${countText} · ${unavailableCount} unavailable`
                : countText}
            </AppText>
          </View>

          <View style={styles.headerActions}>
            {addSongsButton}
            {playlistManagementButtons}
            {playAllButton}
            {shuffleButton}
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.headerBarStacked,
            {
              paddingHorizontal: layout.horizontalPadding,
              borderBottomColor: hairline,
            },
          ]}
        >
          <View style={styles.headerTopRow}>
            <Pressable
              testID="collection-detail-back"
              accessibilityRole="button"
              accessibilityLabel="Back to Collections"
              onPress={onBack}
              style={({ pressed }) => [
                styles.backButton,
                { backgroundColor: controlSurface },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="back" size={18} color={colors.textPrimary} />
            </Pressable>

            <View style={styles.headerMeta}>
              <AppText
                numberOfLines={1}
                style={[
                  styles.headerTitle,
                  layout.isNarrow && styles.headerTitleNarrow,
                ]}
              >
                {title}
              </AppText>
              <AppText variant="caption" muted numberOfLines={1}>
                {unavailableCount > 0
                  ? `${countText} · ${unavailableCount} unavailable`
                  : countText}
              </AppText>
            </View>

            {playlistManagementButtons && (
              <View style={styles.headerActions}>
                {playlistManagementButtons}
              </View>
            )}
          </View>

          <View style={styles.headerActionsWrap}>
            {playAllButton}
            {shuffleButton}
            {addSongsButton}
          </View>
        </View>
      )}

      <FlatList
        data={tracks}
        scrollEnabled={draggingIdx === null}
        keyExtractor={item =>
          trackIdentityKey(item.snapshot.mediaId, item.snapshot.sourceId)
        }
        contentContainerStyle={[
          styles.listContent,
          tracks.length === 0 && styles.listEmpty,
        ]}
        ListEmptyComponent={
          <EmptyState
            icon={kind === 'favorites' ? 'heart' : 'collections'}
            title={
              kind === 'favorites'
                ? 'No favorites yet'
                : 'This playlist is empty'
            }
            message={
              kind === 'favorites'
                ? 'Tap the heart on Now Playing or use the track menu in Songs or Folders.'
                : 'Use the track menu in Songs or Folders to add local tracks to this playlist.'
            }
            actions={
              kind === 'playlist'
                ? [
                    {
                      label: 'Add Songs',
                      onPress: () => setAddingSongs(true),
                      primary: true,
                    },
                  ]
                : [
                    {
                      label: 'Browse Songs',
                      onPress: onBrowseSongs,
                      primary: true,
                    },
                  ]
            }
          />
        }
        renderItem={({ item, index }) => {
          const isActive =
            item.snapshot.mediaId === activeMediaId &&
            item.snapshot.sourceId === activeSourceId;
          return (
            <CollectionTrackRow
              item={item}
              index={index}
              total={tracks.length}
              active={isActive}
              playing={isActive && session.playing}
              reorderable={kind === 'playlist' && tracks.length > 1}
              isDragging={draggingIdx === index}
              isDropTarget={dropIdx === index && draggingIdx !== null}
              dragTranslateY={dragTranslateY}
              onPress={handleTrackPress}
              onMore={handleMore}
              onDragStart={handleDragStart}
              onDragMove={handleDragMove}
              onDragEnd={handleDragEnd}
            />
          );
        }}
      />

      {kind === 'playlist' && playlist && (
        <>
          <PlaylistNameDialog
            visible={renaming}
            title="Rename Playlist"
            initialName={playlist.name}
            confirmLabel="Save"
            onCancel={() => setRenaming(false)}
            onConfirm={async nextName => {
              setRenaming(false);
              const ok = await collections.renamePlaylist(
                playlist.id,
                nextName,
              );
              if (ok) feedback.showToast('Playlist renamed');
            }}
          />
          <ConfirmActionDialog
            visible={confirmingDelete}
            testID="playlist-delete-dialog"
            title={`Delete “${playlist.name}”?`}
            message="This removes the playlist only. Your music files remain untouched on storage."
            confirmLabel="Delete"
            destructive
            onCancel={() => setConfirmingDelete(false)}
            onConfirm={handleDeletePlaylist}
          />
          <BulkAddSongsModal
            visible={addingSongs}
            playlist={playlist}
            onClose={() => setAddingSongs(false)}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBarStacked: {
    paddingVertical: spacing.xs + 2,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerActionsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  backButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: -0.4,
  },
  headerTitleNarrow: {
    fontSize: 19,
    lineHeight: 24,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  iconPill: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  pillFlex: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
  pillText: {
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
  },
  listEmpty: {
    flexGrow: 1,
  },
  rowShell: {
    height: DETAIL_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  rowDragging: {
    zIndex: 20,
    elevation: 10,
    boxShadow: '0 10px 26px rgba(0, 0, 0, 0.35)',
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3.5,
    borderRadius: 2,
    zIndex: 1,
  },
  dragHandle: {
    width: 44,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMain: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowMainIndented: {
    paddingLeft: spacing.md,
  },
  rowMainIndentedNarrow: {
    paddingLeft: spacing.sm,
  },
  unavailableRow: {
    opacity: 0.56,
  },
  artWrap: {
    marginRight: spacing.sm + 2,
  },
  artWrapNarrow: {
    marginRight: spacing.sm,
  },
  rowContent: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingRight: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowContentNarrow: {
    gap: spacing.xs,
    paddingRight: spacing.xxs,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  activeTitle: {
    fontWeight: '600',
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  trailingNarrow: {
    gap: spacing.xs,
  },
  statusChip: {
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
  },
  statusChipText: {
    fontSize: 11,
    lineHeight: 14,
  },
  liveBadge: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  liveBadgeNarrow: {
    width: 26,
    paddingHorizontal: 0,
    gap: 0,
  },
  liveBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  liveBadgeDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  liveBadgeLight: {
    backgroundColor: 'rgba(16, 24, 36, 0.05)',
  },
  duration: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    minWidth: 38,
    textAlign: 'right',
  },
  moreButton: {
    width: touchTarget.minimum,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginRight: spacing.xs,
  },
  moreButtonNarrow: {
    marginRight: 0,
  },
  pressed: {
    opacity: 0.72,
  },
  rowDropTarget: {
    borderTopWidth: 2,
  },
});
