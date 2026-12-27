import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
import { radius, spacing } from '../../../design-system/tokens';
import {
  canScan,
  type MediaEntry,
  type MediaFolder,
  type MediaSort,
  type MediaSource,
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
  useVideoSession,
  type VideoCollectionScope,
} from '../VideoContext';
import { VideoGridCard, VideoListRow } from './VideoCard';

type Breadcrumb = {
  id: string;
  name: string;
};

const sortOrder: readonly MediaSort[] = ['name', 'date', 'duration'];
const sortLabels: Record<MediaSort, string> = {
  name: 'Title',
  date: 'Recent',
  duration: 'Duration',
};

type Props = {
  visible?: boolean;
  onBackChange?: (back: (() => void) | null) => void;
  onPlayVideo: (
    scope: VideoCollectionScope,
    options?: { selected?: MediaEntry; shuffle?: boolean },
  ) => void;
  onResumeCurrent: () => void;
};

export function VideoFoldersView({
  visible = true,
  onBackChange,
  onPlayVideo,
  onResumeCurrent,
}: Props) {
  const { visibleRows, onViewableItemsChanged } = useVisibleRows();
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const { width } = useWindowDimensions();
  const wide = width >= 820;

  const { preferences, setPreference } = useLauncherPreferences();
  const viewMode = preferences.videoViewMode;

  const library = useVideoLibrary();
  const session = useVideoSession();
  const feedback = useVideoFeedback();

  const [selectedSourceId, setSelectedSourceId] = useState<string>();
  const [trail, setTrail] = useState<Breadcrumb[]>([]);
  const [sort, setSort] = useState<MediaSort>('name');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [workspaceWidth, setWorkspaceWidth] = useState(
    wide ? width - 236 : width,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (selectedSourceId !== undefined) return;
    if (library.snapshot.sources.length === 0) return;
    const preferred =
      library.snapshot.sources.find(src => canScan(src)) ??
      library.snapshot.sources[0];
    if (preferred) setSelectedSourceId(preferred.id);
  }, [library.snapshot.sources, selectedSourceId]);

  const selectedSource: MediaSource | undefined = useMemo(
    () => library.snapshot.sources.find(item => item.id === selectedSourceId),
    [library.snapshot.sources, selectedSourceId],
  );

  const currentFolderId = trail.length > 0 ? trail[trail.length - 1].id : '';
  const sourceReadable = Boolean(selectedSource && canScan(selectedSource));
  const isScanningThisSource =
    selectedSource !== undefined && library.scanning === selectedSource.id;

  const browseQuery = useMemo<VideoCollectionScope>(
    () => ({
      source: selectedSource?.id,
      folder: currentFolderId,
      kind: 'video',
      sort,
      search: debouncedSearch || undefined,
    }),
    [currentFolderId, debouncedSearch, selectedSource?.id, sort],
  );

  const folderPlaybackScope = useMemo<VideoCollectionScope>(
    () => ({
      source: selectedSource?.id,
      folder: currentFolderId,
      includeSubfolders: true,
      kind: 'video',
      sort,
      search: debouncedSearch || undefined,
    }),
    [currentFolderId, debouncedSearch, selectedSource?.id, sort],
  );

  const page = useCatalogPage(
    browseQuery,
    library.revision,
    !library.loading && sourceReadable,
  );

  const folders = useMemo(
    () =>
      page.rows
        .filter(
          (row): row is Extract<CatalogRow, { type: 'folder' }> =>
            row.type === 'folder',
        )
        .map(row => row.folder),
    [page.rows],
  );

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

  const hasAnyRows = page.rows.length > 0;
  const gridColumns = workspaceWidth >= 900 ? 3 : workspaceWidth >= 520 ? 2 : 1;
  const gridPad = spacing.md;
  const gridGap = spacing.md;
  const cardWidth = Math.floor(
    (Math.max(280, workspaceWidth) -
      gridPad * 2 -
      gridGap * (gridColumns - 1)) /
      gridColumns,
  );

  const selectSource = (source: MediaSource) => {
    if (source.id === selectedSourceId) return;
    setSelectedSourceId(source.id);
    setTrail([]);
    setSearchInput('');
    setDebouncedSearch('');
  };

  const openFolder = useCallback((folder: MediaFolder) => {
    setTrail(prev => [...prev, { id: folder.id, name: folder.name }]);
  }, []);

  const navigateUp = useCallback(() => setTrail(prev => prev.slice(0, -1)), []);
  useEffect(() => {
    onBackChange?.(trail.length > 0 ? navigateUp : null);
    return () => onBackChange?.(null);
  }, [navigateUp, onBackChange, trail.length]);
  const jumpToBreadcrumb = (index: number) => {
    if (index < 0) setTrail([]);
    else setTrail(prev => prev.slice(0, index + 1));
  };

  const activeMediaId = session.current?.mediaId;
  const activeSourceId = session.current?.sourceId;

  const handleVideoPress = useCallback(
    (entry: MediaEntry) => {
      if (activeMediaId === entry.id && activeSourceId === entry.sourceId) {
        onResumeCurrent();
        return;
      }
      onPlayVideo(browseQuery, { selected: entry });
    },
    [activeMediaId, activeSourceId, browseQuery, onPlayVideo, onResumeCurrent],
  );

  const confirmRemoveSource = (source: MediaSource) => {
    Alert.alert(
      `Remove ${source.name}?`,
      'This removes the folder from Tonsu Drive’s library. Your original files on storage are untouched.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            library.removeSource(source.id);
            setSelectedSourceId(undefined);
            setTrail([]);
          },
        },
      ],
      { cancelable: true },
    );
  };

  const cycleSort = () => {
    const nextIdx = (sortOrder.indexOf(sort) + 1) % sortOrder.length;
    setSort(sortOrder[nextIdx]);
  };

  const toggleViewMode = () => {
    setPreference('videoViewMode', viewMode === 'grid' ? 'list' : 'grid');
  };

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';
  const controlSurface = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.055)';
  const railSurface = dark
    ? 'rgba(255, 255, 255, 0.025)'
    : 'rgba(16, 24, 36, 0.025)';

  const formatVideoCount = (count?: number) => {
    if (!count || count <= 0) return null;
    return count === 1 ? '1 video' : `${count} videos`;
  };

  const renderFolderChip = (folder: MediaFolder) => {
    const countLabel = formatVideoCount(folder.videoCount);
    return (
      <Pressable
        key={folder.id}
        testID={`video-folder-${folder.id}`}
        accessibilityRole="button"
        accessibilityLabel={
          countLabel
            ? `Open folder ${folder.name}, ${countLabel}`
            : `Open folder ${folder.name}`
        }
        onPress={() => openFolder(folder)}
        style={({ pressed }) => [
          styles.folderChip,
          { backgroundColor: controlSurface, borderColor: hairline },
          pressed && styles.pressed,
        ]}
      >
        <MusicIcon name="folder" size={18} color={colors.accent} />
        <AppText numberOfLines={1} style={styles.folderChipLabel}>
          {folder.name}
        </AppText>
        {countLabel && (
          <AppText variant="caption" muted style={styles.folderChipCount}>
            {folder.videoCount}
          </AppText>
        )}
        <MusicIcon name="forward" size={14} color={colors.textMuted} />
      </Pressable>
    );
  };

  const renderListRow = useCallback(
    ({ item }: { item: CatalogRow }) => {
      if (item.type === 'folder') {
        const folder = item.folder;
        const countLabel = formatVideoCount(folder.videoCount);
        return (
          <Pressable
            testID={`video-folder-${folder.id}`}
            accessibilityRole="button"
            accessibilityLabel={
              countLabel
                ? `Open folder ${folder.name}, ${countLabel}`
                : `Open folder ${folder.name}`
            }
            onPress={() => openFolder(folder)}
            style={({ pressed }) => [
              styles.folderRow,
              pressed && {
                backgroundColor: dark
                  ? 'rgba(255, 255, 255, 0.06)'
                  : 'rgba(16, 24, 36, 0.05)',
              },
            ]}
          >
            <View
              style={[
                styles.folderIconBox,
                dark ? styles.folderIconDark : styles.folderIconLight,
              ]}
            >
              <MusicIcon name="folder" size={22} color={colors.accent} />
            </View>
            <View
              style={[styles.folderRowContent, { borderBottomColor: hairline }]}
            >
              <View style={styles.folderRowMeta}>
                <AppText numberOfLines={1} style={styles.folderName}>
                  {folder.name}
                </AppText>
                {countLabel && (
                  <AppText variant="caption" muted numberOfLines={1}>
                    {countLabel}
                  </AppText>
                )}
              </View>
              <MusicIcon name="forward" size={16} color={colors.textMuted} />
            </View>
          </Pressable>
        );
      }

      const entry = item.media;
      const isActive =
        entry.id === activeMediaId && entry.sourceId === activeSourceId;
      return (
        <VideoListRow
          entry={entry}
          loadArtwork={
            visible && visibleRows.has(`media:${entry.sourceId}:${entry.id}`)
          }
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
      colors.accent,
      colors.textMuted,
      dark,
      feedback.openVideoActions,
      hairline,
      handleVideoPress,
      openFolder,
      session.playing,
    ],
  );

  const renderGridVideo = useCallback(
    ({ item }: { item: MediaEntry }) => {
      const isActive =
        item.id === activeMediaId && item.sourceId === activeSourceId;
      return (
        <VideoGridCard
          entry={item}
          loadArtwork={
            visible && visibleRows.has(`${item.sourceId}:${item.id}`)
          }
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
      session.playing,
    ],
  );

  const renderWorkspaceEmpty = () => {
    if (library.loading) {
      return (
        <EmptyState
          loading
          title="Checking storage"
          message="Looking for internal storage and connected USB drives…"
        />
      );
    }

    if (!selectedSource) {
      return (
        <EmptyState
          icon="folderAdd"
          title="No storage sources"
          message="Add a folder from internal storage or a USB drive to browse your videos."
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

    const selectedName =
      friendlySourceName(selectedSource) ?? selectedSource.name;

    if (isScanningThisSource) {
      const stats = library.progress;
      return (
        <EmptyState
          loading
          title={`Scanning ${selectedName}`}
          message={
            stats
              ? `${stats.video} videos · ${stats.folders} folders indexed`
              : 'Indexing folders and videos…'
          }
          actions={[{ label: 'Cancel scan', onPress: library.cancelScan }]}
        />
      );
    }

    if (selectedSource.availability === 'offline') {
      return (
        <EmptyState
          icon="usb"
          title={`${selectedName} is disconnected`}
          message="Reconnect your USB drive or storage device, then refresh to resume browsing."
          actions={[
            {
              label: 'Refresh storage',
              onPress: library.refreshStorage,
              primary: true,
            },
          ]}
        />
      );
    }

    if (!canScan(selectedSource)) {
      const isSaf = selectedSource.strategy === 'saf';
      return (
        <EmptyState
          icon={sourceIconName(selectedSource)}
          title={`${selectedName} needs access`}
          message={
            selectedSource.access === 'unsupported'
              ? 'This storage volume is not exposed directly. Choose a folder on it to browse.'
              : isSaf
              ? 'Folder permission expired. Re-authorize the folder to access your videos.'
              : 'Allow media access so Tonsu Video can read videos on this storage.'
          }
          actions={[
            selectedSource.access === 'unsupported' || isSaf
              ? {
                  label: 'Add folder',
                  onPress: library.addFolder,
                  primary: true,
                }
              : {
                  label: library.blocked
                    ? 'Open Android Settings'
                    : 'Allow media access',
                  onPress: library.blocked
                    ? library.openSettings
                    : library.requestPermissions,
                  primary: true,
                },
          ]}
        />
      );
    }

    if (page.loading) {
      return <EmptyState loading title="Opening folder" />;
    }

    if (page.error) {
      return (
        <EmptyState
          icon="folder"
          title="Unable to read folder"
          message={page.error}
          actions={[
            {
              label: 'Refresh',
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
          title={`No videos matching “${debouncedSearch}”`}
          message="No videos in this folder match your search."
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

    if (selectedSource.lastScan === null && trail.length === 0) {
      return (
        <EmptyState
          icon={sourceIconName(selectedSource)}
          title={`Ready to scan ${selectedName}`}
          message="Scan this storage once to index its folders and local videos."
          actions={[
            {
              label: 'Scan now',
              onPress: () => library.scanSource(selectedSource.id),
              primary: true,
            },
          ]}
        />
      );
    }

    return (
      <EmptyState
        icon="folder"
        title="No videos in this folder"
        message={
          trail.length > 0
            ? 'No video files were found in this folder.'
            : 'No video files were found on this source. Try rescanning if you added files.'
        }
        actions={
          trail.length > 0
            ? [{ label: 'Go back', onPress: navigateUp, primary: true }]
            : [
                {
                  label: 'Rescan source',
                  onPress: () => library.scanSource(selectedSource.id),
                  primary: true,
                },
              ]
        }
      />
    );
  };

  return (
    <View
      testID="video-folders-screen"
      style={[styles.layout, !wide && styles.layoutStacked]}
    >
      {/* Left Source Rail (compact 232px) */}
      <View
        style={[
          wide ? styles.sourceRail : styles.sourceStrip,
          {
            backgroundColor: railSurface,
            borderRightColor: hairline,
            borderBottomColor: hairline,
          },
        ]}
      >
        <View style={styles.railHeader}>
          <AppText variant="overline" muted style={styles.railTitle}>
            SOURCES
          </AppText>
          <View style={styles.railHeaderButtons}>
            <Pressable
              testID="video-folders-refresh"
              accessibilityRole="button"
              accessibilityLabel="Refresh storage sources"
              onPress={library.refreshStorage}
              style={({ pressed }) => [
                styles.iconAction,
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name="refresh"
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
            <Pressable
              testID="video-folders-add"
              accessibilityRole="button"
              accessibilityLabel="Add folder"
              onPress={library.addFolder}
              style={({ pressed }) => [
                styles.addFolderBtn,
                { backgroundColor: controlSurface },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="folderAdd" size={16} color={colors.accent} />
              <AppText
                variant="label"
                style={[styles.toolLabel, { color: colors.accent }]}
              >
                Add
              </AppText>
            </Pressable>
          </View>
        </View>

        <ScrollView
          horizontal={!wide}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={
            wide ? styles.sourceList : styles.sourceListHorizontal
          }
        >
          {library.snapshot.sources.map(src => {
            const selected = src.id === selectedSourceId;
            const scanningThis = library.scanning === src.id;
            return (
              <Pressable
                key={src.id}
                testID={`video-folder-source-${src.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => selectSource(src)}
                style={({ pressed }) => [
                  styles.sourceItem,
                  !wide && styles.sourceItemHorizontal,
                  selected && {
                    backgroundColor: dark
                      ? 'rgba(255, 255, 255, 0.08)'
                      : colors.surface,
                  },
                  pressed && styles.pressed,
                ]}
              >
                {selected && wide && (
                  <View
                    style={[
                      styles.sourceIndicator,
                      { backgroundColor: colors.accent },
                    ]}
                  />
                )}
                <MusicIcon
                  name={sourceIconName(src)}
                  size={20}
                  color={
                    src.availability === 'offline'
                      ? colors.textMuted
                      : selected
                      ? colors.accent
                      : colors.textSecondary
                  }
                />
                <View style={styles.sourceItemMeta}>
                  <AppText
                    variant="label"
                    numberOfLines={1}
                    style={[
                      styles.sourceItemName,
                      selected && { color: colors.accent },
                    ]}
                  >
                    {friendlySourceName(src) ?? src.name}
                  </AppText>
                  <AppText
                    variant="caption"
                    muted
                    numberOfLines={1}
                    style={styles.sourceItemStatus}
                  >
                    {scanningThis ? 'Scanning…' : friendlySourceStatus(src)}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {selectedSource && wide && (
          <View style={[styles.railFooter, { borderTopColor: hairline }]}>
            {isScanningThisSource ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel scan"
                onPress={library.cancelScan}
                style={({ pressed }) => [
                  styles.railActionBtn,
                  { backgroundColor: controlSurface },
                  pressed && styles.pressed,
                ]}
              >
                <AppText variant="label" style={styles.railActionText}>
                  Cancel scan
                </AppText>
              </Pressable>
            ) : canScan(selectedSource) && selectedSource.lastScan !== null ? (
              <Pressable
                testID="video-folders-rescan"
                accessibilityRole="button"
                accessibilityLabel="Rescan source"
                disabled={Boolean(library.scanning) || library.busy}
                onPress={() => library.scanSource(selectedSource.id)}
                style={({ pressed }) => [
                  styles.railActionBtn,
                  { backgroundColor: controlSurface },
                  (Boolean(library.scanning) || library.busy || pressed) && {
                    opacity:
                      Boolean(library.scanning) || library.busy ? 0.45 : 0.72,
                  },
                ]}
              >
                <MusicIcon name="refresh" size={16} color={colors.accent} />
                <AppText
                  variant="label"
                  style={[styles.railActionText, { color: colors.accent }]}
                >
                  Rescan
                </AppText>
              </Pressable>
            ) : selectedSource.strategy === 'mediaStore' &&
              selectedSource.availability === 'available' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Allow media access"
                onPress={
                  library.blocked
                    ? library.openSettings
                    : library.requestPermissions
                }
                style={({ pressed }) => [
                  styles.railActionBtn,
                  { backgroundColor: colors.accent },
                  pressed && styles.pressed,
                ]}
              >
                <AppText
                  variant="label"
                  style={[
                    styles.railActionText,
                    { color: colors.accentContrast },
                  ]}
                >
                  {library.blocked ? 'Android Settings' : 'Allow access'}
                </AppText>
              </Pressable>
            ) : null}

            {selectedSource.rootUri && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${selectedSource.name}`}
                onPress={() => confirmRemoveSource(selectedSource)}
                style={({ pressed }) => [
                  styles.railSecondaryBtn,
                  pressed && styles.pressed,
                ]}
              >
                <AppText variant="caption" muted style={styles.removeLabel}>
                  Remove folder
                </AppText>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Right Folder Workspace */}
      <View
        style={styles.workspace}
        onLayout={e => setWorkspaceWidth(e.nativeEvent.layout.width)}
      >
        <View style={[styles.workspaceBar, { borderBottomColor: hairline }]}>
          <View style={styles.breadcrumbArea}>
            {trail.length > 0 && (
              <Pressable
                testID="video-folders-back"
                accessibilityRole="button"
                accessibilityLabel="Go up one folder"
                onPress={navigateUp}
                style={({ pressed }) => [
                  styles.upButton,
                  { backgroundColor: controlSurface },
                  pressed && styles.pressed,
                ]}
              >
                <MusicIcon name="back" size={18} color={colors.textPrimary} />
              </Pressable>
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.breadcrumbs}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => jumpToBreadcrumb(-1)}
                style={styles.crumbButton}
              >
                <AppText
                  variant="label"
                  style={[
                    styles.crumbText,
                    {
                      color:
                        trail.length === 0
                          ? colors.textPrimary
                          : colors.textSecondary,
                    },
                  ]}
                >
                  {selectedSource
                    ? friendlySourceName(selectedSource) ?? selectedSource.name
                    : 'Folders'}
                </AppText>
              </Pressable>

              {trail.map((crumb, idx) => {
                const isLast = idx === trail.length - 1;
                return (
                  <View key={crumb.id} style={styles.crumbSegment}>
                    <AppText variant="caption" muted>
                      /
                    </AppText>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => jumpToBreadcrumb(idx)}
                      style={styles.crumbButton}
                    >
                      <AppText
                        variant="label"
                        numberOfLines={1}
                        style={[
                          styles.crumbText,
                          {
                            color: isLast
                              ? colors.textPrimary
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {crumb.name}
                      </AppText>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.workspaceTools}>
            <View
              style={[
                styles.searchCompact,
                { backgroundColor: controlSurface },
              ]}
            >
              <MusicIcon name="search" size={16} color={colors.textSecondary} />
              <TextInput
                testID="video-folders-search"
                accessibilityLabel="Filter folder videos"
                value={searchInput}
                onChangeText={setSearchInput}
                placeholder="Filter"
                placeholderTextColor={colors.textMuted}
                returnKeyType="search"
                style={[styles.searchInput, { color: colors.textPrimary }]}
              />
              {searchInput.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear folder filter"
                  onPress={() => setSearchInput('')}
                  style={styles.clearBtn}
                >
                  <MusicIcon
                    name="close"
                    size={14}
                    color={colors.textSecondary}
                  />
                </Pressable>
              )}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort by ${sortLabels[sort]}`}
              onPress={cycleSort}
              style={({ pressed }) => [
                styles.toolPill,
                { backgroundColor: controlSurface },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="sort" size={16} color={colors.textSecondary} />
              <AppText variant="label" style={styles.toolLabel}>
                {sortLabels[sort]}
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                viewMode === 'grid'
                  ? 'Switch to list view'
                  : 'Switch to grid view'
              }
              onPress={toggleViewMode}
              style={({ pressed }) => [
                styles.toolPill,
                { backgroundColor: controlSurface },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name={viewMode === 'grid' ? 'queue' : 'apps'}
                size={16}
                color={colors.textSecondary}
              />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Play all videos in folder"
              disabled={!hasAnyRows}
              onPress={() =>
                onPlayVideo(folderPlaybackScope, { shuffle: false })
              }
              style={({ pressed }) => [
                styles.toolPill,
                { backgroundColor: controlSurface },
                (!hasAnyRows || pressed) && {
                  opacity: !hasAnyRows ? 0.38 : 0.72,
                },
              ]}
            >
              <MusicIcon name="play" size={14} color={colors.textPrimary} />
              <AppText variant="label" style={styles.toolLabel}>
                Play
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Shuffle videos in folder"
              disabled={!hasAnyRows}
              onPress={() =>
                onPlayVideo(folderPlaybackScope, { shuffle: true })
              }
              style={({ pressed }) => [
                styles.toolPill,
                {
                  backgroundColor: hasAnyRows ? colors.accent : controlSurface,
                },
                (!hasAnyRows || pressed) && {
                  opacity: !hasAnyRows ? 0.42 : 0.78,
                },
              ]}
            >
              <MusicIcon
                name="shuffle"
                size={15}
                color={
                  hasAnyRows ? colors.accentContrast : colors.textSecondary
                }
              />
            </Pressable>
          </View>
        </View>

        {/* Folder & Video Content */}
        {!hasAnyRows ? (
          renderWorkspaceEmpty()
        ) : viewMode === 'grid' ? (
          <FlatList
            key={`folder-grid-${gridColumns}`}
            data={videos}
            numColumns={gridColumns}
            keyExtractor={item => `${item.sourceId}:${item.id}`}
            renderItem={renderGridVideo}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={artworkViewability}
            columnWrapperStyle={gridColumns > 1 ? styles.gridRow : undefined}
            onEndReached={page.loadMore}
            onEndReachedThreshold={0.4}
            removeClippedSubviews
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              folders.length > 0 ? (
                <View style={styles.foldersGridWrap}>
                  {folders.map(renderFolderChip)}
                </View>
              ) : undefined
            }
            contentContainerStyle={[
              styles.gridContent,
              { paddingHorizontal: gridPad },
            ]}
          />
        ) : (
          <FlatList
            key="folder-list"
            data={page.rows}
            keyExtractor={row =>
              row.type === 'folder'
                ? `folder:${row.folder.id}`
                : `media:${row.media.sourceId}:${row.media.id}`
            }
            renderItem={renderListRow}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={artworkViewability}
            onEndReached={page.loadMore}
            onEndReachedThreshold={0.4}
            removeClippedSubviews
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layout: {
    flex: 1,
    flexDirection: 'row',
  },
  layoutStacked: {
    flexDirection: 'column',
  },
  sourceRail: {
    width: 232,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  sourceStrip: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  railHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xs,
  },
  railTitle: {
    letterSpacing: 1.2,
  },
  railHeaderButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  iconAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFolderBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sourceList: {
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
    gap: 2,
  },
  sourceListHorizontal: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  sourceItem: {
    minHeight: 54,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    overflow: 'hidden',
  },
  sourceItemHorizontal: {
    maxWidth: 200,
  },
  sourceIndicator: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
  },
  sourceItemMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  sourceItemName: {
    fontSize: 14,
    lineHeight: 18,
  },
  sourceItemStatus: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  railFooter: {
    padding: spacing.sm,
    gap: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  railActionBtn: {
    minHeight: 42,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  railActionText: {
    fontSize: 13,
  },
  railSecondaryBtn: {
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeLabel: {
    fontSize: 12,
  },
  workspace: {
    flex: 1,
    minWidth: 0,
  },
  workspaceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  breadcrumbArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  upButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  breadcrumbs: {
    alignItems: 'center',
    gap: spacing.xxs,
  },
  crumbSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
  },
  crumbButton: {
    minHeight: 36,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  crumbText: {
    fontSize: 14,
    maxWidth: 160,
  },
  workspaceTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  searchCompact: {
    width: 148,
    minHeight: 42,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  clearBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolPill: {
    minHeight: 42,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toolLabel: {
    fontSize: 13,
  },
  foldersGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginBottom: spacing.sm,
  },
  folderChip: {
    minHeight: 44,
    maxWidth: 230,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  folderChipLabel: {
    fontSize: 14,
    fontWeight: '500',
    flexShrink: 1,
  },
  folderChipCount: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  folderRow: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.lg,
    gap: spacing.md,
  },
  folderIconBox: {
    width: 44,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderIconDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  folderIconLight: {
    backgroundColor: 'rgba(16, 24, 36, 0.05)',
  },
  folderRowContent: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  folderRowMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  folderName: {
    fontSize: 15,
    fontWeight: '500',
  },
  gridContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  gridRow: {
    gap: spacing.md,
  },
  listContent: {
    paddingBottom: spacing.xl,
  },
  pressed: {
    opacity: 0.72,
  },
});
