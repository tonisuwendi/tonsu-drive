import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  artworkViewability,
  useVisibleRows,
} from '../../media-library/useVisibleRows';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import {
  canScan,
  type MediaEntry,
  type MediaSort,
} from '../../media-library/mediaLibrary';
import {
  useCatalogPage,
  type CatalogRow,
} from '../../media-library/useCatalogPage';
import { EmptyState } from '../../music/components/EmptyState';
import { MusicIcon } from '../../music/components/MusicIcon';
import {
  friendlySourceName,
  friendlySourceStatus,
  sourceIconName,
} from '../../music/musicFormat';
import { useLauncherPreferences } from '../../settings/LauncherPreferencesProvider';
import {
  useVideoFeedback,
  useVideoLibrary,
  useVideoProgress,
  useVideoSession,
  type VideoCollectionScope,
} from '../VideoContext';
import {
  formatPositionMs,
  formatVideoDuration,
  videoDisplayTitle,
} from '../videoFormat';
import {
  VIDEO_LIST_ROW_HEIGHT,
  VideoGridCard,
  VideoListRow,
} from './VideoCard';
import { VideoThumbnail } from './VideoThumbnail';

const sortOrder: readonly MediaSort[] = ['name', 'date', 'duration'];
const sortLabels: Record<MediaSort, string> = {
  name: 'Title',
  date: 'Recent',
  duration: 'Duration',
};

/**
 * Compact static-thumbnail resume strip for a previously watched/paused video.
 * Subscribes to progress locally so VideosView never rerenders on playback ticks.
 */
function VideoResumeStripComponent({
  onResume,
  visible,
}: {
  onResume: () => void;
  visible: boolean;
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const session = useVideoSession();
  const progress = useVideoProgress();

  const current = session.current;
  if (!current || current.kind !== 'video') return null;
  if (session.playing || progress.position <= 0) return null;

  const title = videoDisplayTitle(current.title, current.filename);
  const posLabel = formatPositionMs(progress.position);
  const durLabel = formatVideoDuration(progress.duration);
  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';
  const stripBg = dark
    ? 'rgba(255, 255, 255, 0.045)'
    : 'rgba(16, 24, 36, 0.04)';

  return (
    <Pressable
      testID="video-resume-strip"
      accessibilityRole="button"
      accessibilityLabel={`Resume ${title} from ${posLabel}`}
      onPress={onResume}
      style={({ pressed }) => [
        styles.resumeStrip,
        { backgroundColor: stripBg, borderColor: hairline },
        pressed && styles.pressed,
      ]}
    >
      <VideoThumbnail
        mediaId={current.mediaId}
        loadArtwork={visible}
        sourceId={current.sourceId}
        durationMs={progress.duration}
        decodeSize={240}
        showDuration={false}
        borderRadius={8}
        style={styles.resumeThumb}
      />
      <View style={styles.resumeMeta}>
        <AppText numberOfLines={1} style={styles.resumeTitle}>
          {title}
        </AppText>
        <AppText variant="caption" muted numberOfLines={1}>
          Resume from {posLabel}
          {durLabel ? ` / ${durLabel}` : ''}
        </AppText>
      </View>
      <View style={[styles.resumeBtn, { backgroundColor: colors.accent }]}>
        <MusicIcon name="play" size={14} color={colors.accentContrast} />
        <AppText
          variant="label"
          style={[styles.resumeBtnText, { color: colors.accentContrast }]}
        >
          Resume
        </AppText>
      </View>
    </Pressable>
  );
}

const VideoResumeStrip = memo(VideoResumeStripComponent);

type Props = {
  visible?: boolean;
  onOpenFolders: () => void;
  onPlayVideo: (
    scope: VideoCollectionScope,
    options?: { selected?: MediaEntry; shuffle?: boolean },
  ) => void;
  onResumeCurrent: () => void;
};

export function VideosView({
  visible = true,
  onOpenFolders,
  onPlayVideo,
  onResumeCurrent,
}: Props) {
  const { visibleRows, onViewableItemsChanged } = useVisibleRows();
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const { width } = useWindowDimensions();
  const compact = width < 960;

  const { preferences, setPreference } = useLauncherPreferences();
  const viewMode = preferences.videoViewMode;

  const library = useVideoLibrary();
  const session = useVideoSession();
  const feedback = useVideoFeedback();

  const [sourceId, setSourceId] = useState<string>();
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false);
  const [sort, setSort] = useState<MediaSort>('name');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [gridContainerWidth, setGridContainerWidth] = useState(width);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const selectedSource = useMemo(
    () => library.snapshot.sources.find(item => item.id === sourceId),
    [library.snapshot.sources, sourceId],
  );

  const sourceOffline = Boolean(
    selectedSource && selectedSource.availability === 'offline',
  );
  const sourceBlocked = Boolean(selectedSource && !canScan(selectedSource));

  const query = useMemo<VideoCollectionScope>(
    () => ({
      source: sourceId,
      kind: 'video',
      sort,
      search: debouncedSearch || undefined,
    }),
    [debouncedSearch, sort, sourceId],
  );

  const catalogEnabled = !library.loading && !sourceOffline && !sourceBlocked;
  const page = useCatalogPage(query, library.revision, catalogEnabled);

  const videos = useMemo(
    () =>
      page.rows
        .filter(
          (row): row is Extract<CatalogRow, { type: 'media' }> =>
            row.type === 'media',
        )
        .map(row => row.media),
    [page.rows],
  );

  const columns =
    gridContainerWidth >= 1060 ? 3 : gridContainerWidth >= 680 ? 2 : 1;
  const horizontalPad = compact ? spacing.md : spacing.lg;
  const gridGap = spacing.md;
  const cardWidth = Math.floor(
    (Math.max(320, gridContainerWidth) -
      horizontalPad * 2 -
      gridGap * (columns - 1)) /
      columns,
  );

  const activeMediaId = session.current?.mediaId;
  const activeSourceId = session.current?.sourceId;

  const handleVideoPress = useCallback(
    (entry: MediaEntry) => {
      // If tapping the currently paused video, resume directly without duplicating queue
      if (activeMediaId === entry.id && activeSourceId === entry.sourceId) {
        onResumeCurrent();
        return;
      }
      onPlayVideo(query, { selected: entry });
    },
    [activeMediaId, activeSourceId, onPlayVideo, onResumeCurrent, query],
  );

  const handlePlayAll = useCallback(() => {
    onPlayVideo(query, { shuffle: false });
  }, [onPlayVideo, query]);

  const handleShuffleAll = useCallback(() => {
    onPlayVideo(query, { shuffle: true });
  }, [onPlayVideo, query]);

  const cycleSort = () => {
    const nextIdx = (sortOrder.indexOf(sort) + 1) % sortOrder.length;
    setSort(sortOrder[nextIdx]);
  };

  const toggleViewMode = () => {
    setPreference('videoViewMode', viewMode === 'grid' ? 'list' : 'grid');
  };

  const unscannedSources = useMemo(
    () =>
      library.snapshot.sources.filter(
        src => canScan(src) && src.lastScan === null,
      ),
    [library.snapshot.sources],
  );
  const scannableSources = useMemo(
    () => library.snapshot.sources.filter(canScan),
    [library.snapshot.sources],
  );

  const hasVideos = videos.length > 0;

  const renderGridItem = useCallback(
    ({ item }: { item: MediaEntry }) => {
      const isActive =
        item.id === activeMediaId && item.sourceId === activeSourceId;
      return (
        <VideoGridCard
          entry={item}
          loadArtwork={
            visible && visibleRows.has(`${item.sourceId}:${item.id}`)
          }
          sourceName={sourceId ? null : library.sourceName(item.sourceId)}
          active={isActive}
          playing={isActive && session.playing}
          width={cardWidth}
          onPress={handleVideoPress}
          onMorePress={feedback.openVideoActions}
        />
      );
    },
    [
      visibleRows,
      visible,
      activeMediaId,
      activeSourceId,
      cardWidth,
      feedback.openVideoActions,
      handleVideoPress,
      library,
      session.playing,
      sourceId,
    ],
  );

  const renderListItem = useCallback(
    ({ item }: { item: MediaEntry }) => {
      const isActive =
        item.id === activeMediaId && item.sourceId === activeSourceId;
      return (
        <VideoListRow
          entry={item}
          loadArtwork={
            visible && visibleRows.has(`${item.sourceId}:${item.id}`)
          }
          sourceName={sourceId ? null : library.sourceName(item.sourceId)}
          active={isActive}
          playing={isActive && session.playing}
          onPress={handleVideoPress}
          onMorePress={feedback.openVideoActions}
        />
      );
    },
    [
      visibleRows,
      visible,
      activeMediaId,
      activeSourceId,
      feedback.openVideoActions,
      handleVideoPress,
      library,
      session.playing,
      sourceId,
    ],
  );

  const getListLayout = useCallback(
    (_: unknown, index: number) => ({
      length: VIDEO_LIST_ROW_HEIGHT,
      offset: VIDEO_LIST_ROW_HEIGHT * index,
      index,
    }),
    [],
  );

  const controlSurface = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.055)';
  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';

  const renderEmpty = () => {
    if (library.loading || (page.loading && catalogEnabled)) {
      return (
        <EmptyState
          loading
          title="Loading videos"
          message="Reading local video library…"
        />
      );
    }

    if (library.scanning) {
      const stats = library.progress;
      return (
        <EmptyState
          loading
          title="Scanning storage"
          message={
            stats
              ? `Found ${stats.video} videos across ${stats.folders} folders…`
              : 'Indexing local video files…'
          }
          actions={[{ label: 'Cancel scan', onPress: library.cancelScan }]}
        />
      );
    }

    if (sourceOffline && selectedSource) {
      const label = friendlySourceName(selectedSource) ?? selectedSource.name;
      return (
        <EmptyState
          icon="usb"
          title={`${label} is offline`}
          message="Reconnect the storage device and refresh to browse its videos."
          actions={[
            {
              label: 'Refresh storage',
              onPress: library.refreshStorage,
              primary: true,
            },
            {
              label: 'Show all sources',
              onPress: () => setSourceId(undefined),
            },
          ]}
        />
      );
    }

    if (sourceBlocked && selectedSource) {
      const label = friendlySourceName(selectedSource) ?? selectedSource.name;
      return (
        <EmptyState
          icon="storage"
          title={`${label} needs access`}
          message={friendlySourceStatus(selectedSource)}
          actions={[
            selectedSource.strategy === 'mediaStore'
              ? {
                  label: library.blocked
                    ? 'Open Android Settings'
                    : 'Allow media access',
                  onPress: library.blocked
                    ? library.openSettings
                    : library.requestPermissions,
                  primary: true,
                }
              : {
                  label: 'Add folder',
                  onPress: library.addFolder,
                  primary: true,
                },
            { label: 'Manage in Folders', onPress: onOpenFolders },
          ]}
        />
      );
    }

    if (library.error || page.error) {
      return (
        <EmptyState
          icon="storage"
          title="Unable to load videos"
          message={library.error ?? page.error}
          actions={[
            { label: 'Retry', onPress: library.refreshStorage, primary: true },
          ]}
        />
      );
    }

    if (debouncedSearch) {
      return (
        <EmptyState
          icon="search"
          title={`No videos matching “${debouncedSearch}”`}
          message="Try another title or clear the search filter."
          actions={[
            {
              label: 'Clear search',
              onPress: () => setSearchInput(''),
              primary: true,
            },
          ]}
        />
      );
    }

    const scanCandidate =
      (selectedSource && canScan(selectedSource) ? selectedSource : null) ??
      unscannedSources[0] ??
      scannableSources[0];

    if (!scanCandidate) {
      return (
        <EmptyState
          icon="videoAudio"
          title="Video access needed"
          message="Grant media access or choose a local/USB folder to browse your videos."
          actions={[
            {
              label: library.blocked
                ? 'Open Android Settings'
                : 'Allow media access',
              onPress: library.blocked
                ? library.openSettings
                : library.requestPermissions,
              primary: true,
            },
            { label: 'Add folder', onPress: library.addFolder },
          ]}
        />
      );
    }

    const scanLabel = friendlySourceName(scanCandidate) ?? scanCandidate.name;
    return (
      <EmptyState
        icon="videoAudio"
        title="No videos found"
        message={`Scan ${scanLabel} or add a folder containing local video files.`}
        actions={[
          {
            label: `Scan ${scanLabel}`,
            onPress: () => library.scanSource(scanCandidate.id),
            primary: true,
          },
          { label: 'Open Folders', onPress: onOpenFolders },
        ]}
      />
    );
  };

  return (
    <View
      testID="videos-library-screen"
      style={styles.container}
      onLayout={e => setGridContainerWidth(e.nativeEvent.layout.width)}
    >
      {/* Streamlined single-row toolbar matching Tonsu Music */}
      <View
        style={[
          styles.toolbar,
          compact && styles.toolbarCompact,
          { borderBottomColor: hairline },
        ]}
      >
        <Pressable
          testID="videos-source-picker"
          accessibilityRole="button"
          accessibilityLabel={`Filter by source: ${
            selectedSource
              ? friendlySourceName(selectedSource) ?? selectedSource.name
              : 'All sources'
          }`}
          onPress={() => setSourceMenuOpen(open => !open)}
          style={({ pressed }) => [
            styles.pill,
            {
              backgroundColor: sourceMenuOpen
                ? colors.surfaceElevated
                : controlSurface,
              borderColor: sourceMenuOpen ? colors.accent : 'transparent',
            },
            pressed && styles.pressed,
          ]}
        >
          <MusicIcon
            name={selectedSource ? sourceIconName(selectedSource) : 'storage'}
            size={17}
            color={selectedSource ? colors.accent : colors.textSecondary}
          />
          <AppText
            variant="label"
            numberOfLines={1}
            style={[
              styles.sourcePillLabel,
              selectedSource && { color: colors.accent },
            ]}
          >
            {selectedSource
              ? friendlySourceName(selectedSource) ?? selectedSource.name
              : 'All sources'}
          </AppText>
        </Pressable>

        {/* Search */}
        <View style={[styles.searchBox, { backgroundColor: controlSurface }]}>
          <MusicIcon name="search" size={17} color={colors.textSecondary} />
          <TextInput
            testID="videos-search-input"
            accessibilityLabel="Search videos"
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search videos"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            style={[styles.searchInput, { color: colors.textPrimary }]}
          />
          {searchInput.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearchInput('')}
              style={styles.clearButton}
            >
              <MusicIcon name="close" size={15} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        {/* Sort */}
        <Pressable
          testID="videos-sort-button"
          accessibilityRole="button"
          accessibilityLabel={`Sort by ${sortLabels[sort]}`}
          onPress={cycleSort}
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: controlSurface },
            pressed && styles.pressed,
          ]}
        >
          <MusicIcon name="sort" size={17} color={colors.textSecondary} />
          <AppText variant="label" style={styles.actionText}>
            {sortLabels[sort]}
          </AppText>
        </Pressable>

        {/* Grid / List Toggle */}
        <Pressable
          testID="videos-view-toggle"
          accessibilityRole="button"
          accessibilityLabel={
            viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'
          }
          onPress={toggleViewMode}
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: controlSurface },
            pressed && styles.pressed,
          ]}
        >
          <MusicIcon
            name={viewMode === 'grid' ? 'queue' : 'apps'}
            size={17}
            color={colors.textSecondary}
          />
          <AppText variant="label" style={styles.actionText}>
            {viewMode === 'grid' ? 'List' : 'Grid'}
          </AppText>
        </Pressable>

        {/* Play All / Shuffle */}
        <View style={styles.collectionActions}>
          <Pressable
            testID="videos-play-all"
            accessibilityRole="button"
            accessibilityLabel="Play all videos"
            accessibilityState={{ disabled: !hasVideos }}
            disabled={!hasVideos}
            onPress={handlePlayAll}
            style={({ pressed }) => [
              styles.pill,
              { backgroundColor: controlSurface },
              (!hasVideos || pressed) && {
                opacity: !hasVideos ? 0.36 : 0.72,
              },
            ]}
          >
            <MusicIcon name="play" size={15} color={colors.textPrimary} />
            <AppText variant="label" style={styles.actionText}>
              Play All
            </AppText>
          </Pressable>

          <Pressable
            testID="videos-shuffle-all"
            accessibilityRole="button"
            accessibilityLabel="Shuffle all videos"
            accessibilityState={{ disabled: !hasVideos }}
            disabled={!hasVideos}
            onPress={handleShuffleAll}
            style={({ pressed }) => [
              styles.pill,
              { backgroundColor: hasVideos ? colors.accent : controlSurface },
              (!hasVideos || pressed) && {
                opacity: !hasVideos ? 0.42 : 0.78,
              },
            ]}
          >
            <MusicIcon
              name="shuffle"
              size={16}
              color={hasVideos ? colors.accentContrast : colors.textSecondary}
            />
            <AppText
              variant="label"
              style={[
                styles.actionText,
                {
                  color: hasVideos
                    ? colors.accentContrast
                    : colors.textSecondary,
                },
              ]}
            >
              Shuffle
            </AppText>
          </Pressable>
        </View>
      </View>

      {/* Inline source picker tray */}
      {sourceMenuOpen && (
        <View
          style={[
            styles.sourceTray,
            { backgroundColor: colors.surface, borderBottomColor: hairline },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sourceTrayContent}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: sourceId === undefined }}
              onPress={() => {
                setSourceId(undefined);
                setSourceMenuOpen(false);
              }}
              style={[
                styles.sourceChip,
                {
                  backgroundColor:
                    sourceId === undefined ? colors.accent : controlSurface,
                },
              ]}
            >
              <AppText
                variant="label"
                style={[
                  styles.actionText,
                  {
                    color:
                      sourceId === undefined
                        ? colors.accentContrast
                        : colors.textPrimary,
                  },
                ]}
              >
                All sources
              </AppText>
            </Pressable>

            {library.snapshot.sources.map(src => {
              const selected = src.id === sourceId;
              return (
                <Pressable
                  key={src.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setSourceId(src.id);
                    setSourceMenuOpen(false);
                  }}
                  style={[
                    styles.sourceChip,
                    {
                      backgroundColor: selected
                        ? colors.accent
                        : controlSurface,
                    },
                  ]}
                >
                  <MusicIcon
                    name={sourceIconName(src)}
                    size={15}
                    color={
                      selected ? colors.accentContrast : colors.textSecondary
                    }
                  />
                  <AppText
                    variant="label"
                    numberOfLines={1}
                    style={[
                      styles.actionText,
                      {
                        color: selected
                          ? colors.accentContrast
                          : colors.textPrimary,
                      },
                    ]}
                  >
                    {friendlySourceName(src) ?? src.name}
                  </AppText>
                </Pressable>
              );
            })}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Manage sources in Folders"
              onPress={() => {
                setSourceMenuOpen(false);
                onOpenFolders();
              }}
              style={[
                styles.sourceChip,
                styles.manageChip,
                { borderColor: hairline },
              ]}
            >
              <MusicIcon name="folderAdd" size={15} color={colors.accent} />
              <AppText
                variant="label"
                style={[styles.actionText, { color: colors.accent }]}
              >
                Manage sources
              </AppText>
            </Pressable>
          </ScrollView>
        </View>
      )}

      {/* Virtualized Grid or List */}
      {viewMode === 'grid' ? (
        <FlatList
          key={`videos-grid-${columns}`}
          data={videos}
          numColumns={columns}
          keyExtractor={item => `${item.sourceId}:${item.id}`}
          renderItem={renderGridItem}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={artworkViewability}
          columnWrapperStyle={columns > 1 ? styles.gridRow : undefined}
          onEndReached={page.loadMore}
          onEndReachedThreshold={0.4}
          initialNumToRender={9}
          maxToRenderPerBatch={9}
          windowSize={5}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <VideoResumeStrip onResume={onResumeCurrent} visible={visible} />
          }
          contentContainerStyle={[
            styles.gridContent,
            { paddingHorizontal: horizontalPad },
            videos.length === 0 && styles.listEmpty,
          ]}
          ListEmptyComponent={renderEmpty}
        />
      ) : (
        <FlatList
          key="videos-list"
          data={videos}
          keyExtractor={item => `${item.sourceId}:${item.id}`}
          renderItem={renderListItem}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={artworkViewability}
          getItemLayout={getListLayout}
          onEndReached={page.loadMore}
          onEndReachedThreshold={0.4}
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={styles.listResumeWrap}>
              <VideoResumeStrip onResume={onResumeCurrent} visible={visible} />
            </View>
          }
          contentContainerStyle={[
            styles.listContent,
            videos.length === 0 && styles.listEmpty,
          ]}
          ListEmptyComponent={renderEmpty}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolbarCompact: {
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
  },
  pill: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sourcePillLabel: {
    fontSize: 13,
    maxWidth: 132,
  },
  actionText: {
    fontSize: 13,
  },
  searchBox: {
    flex: 1,
    minWidth: 160,
    minHeight: touchTarget.minimum,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  clearButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sourceTray: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sourceTrayContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  sourceChip: {
    minHeight: 40,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  manageChip: {
    borderWidth: 1,
  },
  resumeStrip: {
    marginTop: 0,
    marginBottom: spacing.sm + 2,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  listResumeWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  resumeThumb: {
    width: 84,
    height: 47,
    flexShrink: 0,
  },
  resumeMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  resumeTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  resumeBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  resumeBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  gridContent: {
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xl,
    gap: spacing.sm + 4,
  },
  gridRow: {
    gap: spacing.md,
  },
  listContent: {
    paddingBottom: spacing.xl,
  },
  listEmpty: {
    flexGrow: 1,
  },
  pressed: {
    opacity: 0.72,
  },
});
