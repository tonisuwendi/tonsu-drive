import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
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
  type MediaKind,
  type MediaSort,
} from '../../media-library/mediaLibrary';
import {
  useCatalogPage,
  type CatalogRow,
} from '../../media-library/useCatalogPage';
import { snapshotFromMediaEntry } from '../collectionsModel';
import {
  useMusicFeedback,
  useMusicLibrary,
  useMusicSession,
} from '../MusicContext';
import {
  friendlySourceName,
  friendlySourceStatus,
  sourceIconName,
} from '../musicFormat';
import { useMusicLayout } from '../musicLayout';
import { EmptyState } from './EmptyState';
import { MusicIcon } from './MusicIcon';
import { TRACK_ROW_HEIGHT, TrackRow } from './TrackRow';

type FilterMode = 'all' | MediaKind;

const sortOrder: readonly MediaSort[] = ['name', 'date', 'duration'];
const sortLabels: Record<MediaSort, string> = {
  name: 'Title',
  date: 'Recent',
  duration: 'Duration',
};

type Props = {
  visible?: boolean;
  onOpenFolders: () => void;
};

export function SongsView({ onOpenFolders, visible = true }: Props) {
  const { visibleRows, onViewableItemsChanged } = useVisibleRows();
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();

  const library = useMusicLibrary();
  const session = useMusicSession();
  const feedback = useMusicFeedback();

  const [sourceId, setSourceId] = useState<string>();
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false);
  const [narrowFiltersOpen, setNarrowFiltersOpen] = useState(false);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [sort, setSort] = useState<MediaSort>('name');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const activeFilterCount =
    (sourceId ? 1 : 0) + (filter !== 'all' ? 1 : 0) + (sort !== 'name' ? 1 : 0);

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

  const query = useMemo(
    () => ({
      source: sourceId,
      kind: filter === 'all' ? undefined : filter,
      sort,
      search: debouncedSearch || undefined,
    }),
    [debouncedSearch, filter, sort, sourceId],
  );

  const catalogEnabled = !library.loading && !sourceOffline && !sourceBlocked;
  const page = useCatalogPage(query, library.revision, catalogEnabled);

  const tracks = useMemo(
    () =>
      page.rows
        .filter(
          (row): row is Extract<CatalogRow, { type: 'media' }> =>
            row.type === 'media',
        )
        .map(row => row.media),
    [page.rows],
  );

  const handleTrackPress = useCallback(
    (entry: MediaEntry) => {
      session.controls.playCollection(query, { selected: entry });
    },
    [query, session.controls],
  );

  const handlePlayAll = useCallback(() => {
    session.controls.playCollection(query, { shuffle: false });
  }, [query, session.controls]);

  const handleShuffleAll = useCallback(() => {
    session.controls.playCollection(query, { shuffle: true });
  }, [query, session.controls]);

  const cycleSort = () => {
    const nextIdx = (sortOrder.indexOf(sort) + 1) % sortOrder.length;
    setSort(sortOrder[nextIdx]);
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

  const hasTracks = tracks.length > 0;
  const activeMediaId = session.current?.mediaId;
  const activeSourceId = session.current?.sourceId;

  const handleTrackMore = useCallback(
    (entry: MediaEntry) => {
      feedback.openTrackActions({
        snapshot: snapshotFromMediaEntry(entry),
        available: true,
      });
    },
    [feedback],
  );

  const renderItem = useCallback(
    ({ item }: { item: MediaEntry }) => {
      const isActive =
        item.id === activeMediaId && item.sourceId === activeSourceId;
      return (
        <TrackRow
          entry={item}
          loadArtwork={
            visible && visibleRows.has(`${item.sourceId}:${item.id}`)
          }
          active={isActive}
          playing={isActive && session.playing}
          onPress={handleTrackPress}
          onMorePress={handleTrackMore}
        />
      );
    },
    [
      visible,
      visibleRows,
      activeMediaId,
      activeSourceId,
      handleTrackMore,
      handleTrackPress,
      session.playing,
    ],
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: TRACK_ROW_HEIGHT,
      offset: TRACK_ROW_HEIGHT * index,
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
          title="Loading your music"
          message="Reading local library…"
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
              ? `Found ${stats.audio} audio and ${stats.video} video files across ${stats.folders} folders…`
              : 'Indexing local media files…'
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
          message="Reconnect the storage device and refresh to browse its tracks."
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
          title="Unable to load library"
          message={library.error ?? page.error}
          actions={[
            {
              label: 'Retry',
              onPress: library.refreshStorage,
              primary: true,
            },
          ]}
        />
      );
    }

    if (debouncedSearch) {
      return (
        <EmptyState
          icon="search"
          title={`No matches for “${debouncedSearch}”`}
          message="Try another title, artist, or clear the search filter."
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

    if (filter !== 'all' && library.counts.audio + library.counts.video > 0) {
      return (
        <EmptyState
          icon={filter === 'video' ? 'videoAudio' : 'media'}
          title={
            filter === 'video'
              ? 'No video tracks found'
              : 'No audio tracks found'
          }
          message="Switch to All to see every playable item in your library."
          actions={[
            {
              label: 'Show all tracks',
              onPress: () => setFilter('all'),
              primary: true,
            },
          ]}
        />
      );
    }

    if (library.snapshot.sources.length === 0) {
      return (
        <EmptyState
          icon="folderAdd"
          title="No music sources yet"
          message="Add a USB or device folder, or allow media access to build your local music library."
          actions={[
            { label: 'Add folder', onPress: library.addFolder, primary: true },
            {
              label: library.blocked
                ? 'Open Android Settings'
                : 'Allow media access',
              onPress: library.blocked
                ? library.openSettings
                : library.requestPermissions,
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
          icon="storage"
          title="Media access needed"
          message="Grant media access or choose a local/USB folder to discover your music."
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

    const scanCandidateLabel =
      friendlySourceName(scanCandidate) ?? scanCandidate.name;

    return (
      <EmptyState
        icon="media"
        title="No music indexed yet"
        message={`Scan ${scanCandidateLabel} to discover local songs and audio-capable videos.`}
        actions={[
          {
            label: `Scan ${scanCandidateLabel}`,
            onPress: () => library.scanSource(scanCandidate.id),
            primary: true,
          },
          { label: 'Manage in Folders', onPress: onOpenFolders },
        ]}
      />
    );
  };

  const sourcePickerNode = (
    <Pressable
      testID="songs-source-picker"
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
  );

  const mediaKindSegmentNode = (
    <View
      accessibilityRole="tablist"
      style={[
        styles.segmentGroup,
        layout.isNarrow && styles.segmentGroupNarrow,
        { backgroundColor: controlSurface },
      ]}
    >
      {(
        [
          { id: 'all', label: 'All' },
          { id: 'audio', label: 'Audio' },
          { id: 'video', label: 'Video' },
        ] as const
      ).map(item => {
        const active = filter === item.id;
        return (
          <Pressable
            key={item.id}
            testID={`songs-filter-${item.id}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => setFilter(item.id)}
            style={[
              styles.segmentButton,
              layout.isNarrow && styles.segmentButtonNarrow,
              active &&
                (dark
                  ? styles.segmentActiveDark
                  : { backgroundColor: colors.surface }),
            ]}
          >
            <AppText
              variant="label"
              style={[
                styles.actionText,
                {
                  color: active ? colors.textPrimary : colors.textSecondary,
                },
              ]}
            >
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  const searchBoxNode = (
    <View
      style={[
        styles.searchBox,
        layout.isNarrow && styles.searchBoxNarrow,
        { backgroundColor: controlSurface },
      ]}
    >
      <MusicIcon name="search" size={17} color={colors.textSecondary} />
      <TextInput
        testID="songs-search-input"
        accessibilityLabel="Search songs"
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder="Search songs or artists"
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
  );

  const sortButtonNode = (
    <Pressable
      testID="songs-sort-button"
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
  );

  const playAllButtonNode = (
    <Pressable
      testID="songs-play-all"
      accessibilityRole="button"
      accessibilityLabel="Play all"
      accessibilityState={{ disabled: !hasTracks }}
      disabled={!hasTracks}
      onPress={handlePlayAll}
      style={({ pressed }) => [
        styles.pill,
        layout.isNarrow && styles.pillFlex,
        { backgroundColor: controlSurface },
        (!hasTracks || pressed) && { opacity: !hasTracks ? 0.36 : 0.72 },
      ]}
    >
      <MusicIcon name="play" size={15} color={colors.textPrimary} />
      <AppText variant="label" style={styles.actionText}>
        Play All
      </AppText>
    </Pressable>
  );

  const shuffleButtonNode = (
    <Pressable
      testID="songs-shuffle-all"
      accessibilityRole="button"
      accessibilityLabel="Shuffle all"
      accessibilityState={{ disabled: !hasTracks }}
      disabled={!hasTracks}
      onPress={handleShuffleAll}
      style={({ pressed }) => [
        styles.pill,
        layout.isNarrow && styles.pillFlex,
        { backgroundColor: hasTracks ? colors.accent : controlSurface },
        (!hasTracks || pressed) && { opacity: !hasTracks ? 0.42 : 0.78 },
      ]}
    >
      <MusicIcon
        name="shuffle"
        size={16}
        color={hasTracks ? colors.accentContrast : colors.textSecondary}
      />
      <AppText
        variant="label"
        style={[
          styles.actionText,
          {
            color: hasTracks ? colors.accentContrast : colors.textSecondary,
          },
        ]}
      >
        Shuffle
      </AppText>
    </Pressable>
  );

  return (
    <View testID="songs-screen" style={styles.container}>
      {/* Adaptive Control Bar */}
      {layout.isExpanded ? (
        <View style={[styles.toolbar, { borderBottomColor: hairline }]}>
          {sourcePickerNode}
          {mediaKindSegmentNode}
          {searchBoxNode}
          {sortButtonNode}
          <View style={styles.collectionActions}>
            {playAllButtonNode}
            {shuffleButtonNode}
          </View>
        </View>
      ) : layout.isCompact ? (
        <View
          style={[
            styles.toolbarStacked,
            {
              paddingHorizontal: layout.horizontalPadding,
              borderBottomColor: hairline,
            },
          ]}
        >
          <View style={styles.toolbarRow}>
            {searchBoxNode}
            <View style={styles.collectionActions}>
              {playAllButtonNode}
              {shuffleButtonNode}
            </View>
          </View>
          <View style={styles.toolbarRowWrap}>
            {sourcePickerNode}
            {mediaKindSegmentNode}
            {sortButtonNode}
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.toolbarStacked,
            {
              paddingHorizontal: layout.horizontalPadding,
              borderBottomColor: hairline,
            },
          ]}
        >
          <View style={styles.toolbarRow}>{searchBoxNode}</View>
          <View style={styles.toolbarRow}>
            {playAllButtonNode}
            {shuffleButtonNode}
            <Pressable
              testID="songs-filters-toggle"
              accessibilityRole="button"
              accessibilityLabel={
                activeFilterCount > 0
                  ? `Filters, ${activeFilterCount} active`
                  : 'Filters'
              }
              accessibilityState={{ expanded: narrowFiltersOpen }}
              onPress={() => {
                setNarrowFiltersOpen(open => {
                  if (open) setSourceMenuOpen(false);
                  return !open;
                });
              }}
              style={({ pressed }) => [
                styles.pill,
                {
                  backgroundColor:
                    narrowFiltersOpen || activeFilterCount > 0
                      ? colors.surfaceElevated
                      : controlSurface,
                  borderColor:
                    narrowFiltersOpen || activeFilterCount > 0
                      ? colors.accent
                      : 'transparent',
                },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name="sort"
                size={16}
                color={
                  narrowFiltersOpen || activeFilterCount > 0
                    ? colors.accent
                    : colors.textSecondary
                }
              />
              <AppText
                variant="label"
                style={[
                  styles.actionText,
                  (narrowFiltersOpen || activeFilterCount > 0) && {
                    color: colors.accent,
                  },
                ]}
              >
                {activeFilterCount > 0
                  ? `Filters · ${activeFilterCount}`
                  : 'Filters'}
              </AppText>
            </Pressable>
          </View>
          {narrowFiltersOpen && (
            <View
              testID="songs-filters-tray"
              style={[styles.narrowFiltersTray, { borderTopColor: hairline }]}
            >
              <View style={styles.toolbarRowWrap}>
                {sourcePickerNode}
                {sortButtonNode}
              </View>
              {mediaKindSegmentNode}
            </View>
          )}
        </View>
      )}

      {/* Inline source picker tray */}
      {sourceMenuOpen && (!layout.isNarrow || narrowFiltersOpen) && (
        <View
          style={[
            styles.sourceTray,
            {
              backgroundColor: colors.surface,
              borderBottomColor: hairline,
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.sourceTrayContent,
              { paddingHorizontal: layout.horizontalPadding },
            ]}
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
                  {src.availability === 'offline' && (
                    <AppText
                      variant="caption"
                      style={[
                        styles.offlineSuffix,
                        {
                          color: selected
                            ? colors.accentContrast
                            : colors.textMuted,
                        },
                      ]}
                    >
                      · Offline
                    </AppText>
                  )}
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

      {/* Action / notice banner if any */}
      {session.actionError && (
        <View style={[styles.noticeBar, { backgroundColor: controlSurface }]}>
          <AppText variant="caption" accessibilityRole="alert">
            {session.actionError}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss notice"
            onPress={session.controls.clearActionError}
            style={styles.dismissBtn}
          >
            <MusicIcon name="close" size={14} color={colors.textSecondary} />
          </Pressable>
        </View>
      )}

      {/* Virtualized Track List */}
      <FlatList
        data={tracks}
        keyExtractor={item => `${item.sourceId}:${item.id}`}
        renderItem={renderItem}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={artworkViewability}
        getItemLayout={getItemLayout}
        onEndReached={page.loadMore}
        onEndReachedThreshold={0.4}
        initialNumToRender={10}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.listContent,
          tracks.length === 0 && styles.listEmpty,
        ]}
        ListEmptyComponent={renderEmpty}
      />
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
  toolbarStacked: {
    paddingVertical: spacing.xs + 2,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  toolbarRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  narrowFiltersTray: {
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  pill: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  pillFlex: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
  sourcePillLabel: {
    fontSize: 13,
    maxWidth: 132,
  },
  actionText: {
    fontSize: 13,
  },
  segmentGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    padding: 3,
    minHeight: touchTarget.minimum,
  },
  segmentGroupNarrow: {
    width: '100%',
  },
  segmentButton: {
    minHeight: 42,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonNarrow: {
    flex: 1,
  },
  segmentActiveDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  searchBox: {
    flex: 1,
    minWidth: 160,
    minHeight: touchTarget.minimum,
    borderRadius: radius.pill,
    paddingLeft: spacing.sm + 4,
    paddingRight: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  searchBoxNarrow: {
    minWidth: 0,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  clearButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  sourceTray: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.xs + 2,
  },
  sourceTrayContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
    alignItems: 'center',
  },
  sourceChip: {
    minHeight: 42,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  manageChip: {
    borderWidth: 1,
  },
  offlineSuffix: {
    fontSize: 11,
  },
  noticeBar: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dismissBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
  },
  listEmpty: {
    flexGrow: 1,
  },
  pressed: {
    opacity: 0.72,
  },
});
