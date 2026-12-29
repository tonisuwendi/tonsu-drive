import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
  type MediaFolder,
  type MediaSort,
  type MediaSource,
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
import { TrackRow } from './TrackRow';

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

export function FoldersView({
  visible = true,
  onBackChange,
}: {
  visible?: boolean;
  onBackChange?: (back: (() => void) | null) => void;
}) {
  const { visibleRows, onViewableItemsChanged } = useVisibleRows();
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();
  const wide = layout.isExpanded;

  const library = useMusicLibrary();
  const session = useMusicSession();
  const feedback = useMusicFeedback();

  const [selectedSourceId, setSelectedSourceId] = useState<string>();
  const [trail, setTrail] = useState<Breadcrumb[]>([]);
  const [sort, setSort] = useState<MediaSort>('name');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Pick an initial source once sources load, but NEVER silently switch away if
  // the user's selected source disconnects or goes offline!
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

  const browseQuery = useMemo(
    () => ({
      source: selectedSource?.id,
      folder: currentFolderId,
      sort,
      search: debouncedSearch || undefined,
    }),
    [currentFolderId, debouncedSearch, selectedSource?.id, sort],
  );

  // Folder playback scope includes the selected folder and all nested subfolders
  // so playing an artist/USB root folder naturally queues its nested albums.
  const folderPlaybackScope = useMemo(
    () => ({
      source: selectedSource?.id,
      folder: currentFolderId,
      includeSubfolders: true,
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

  const hasSubfolders = useMemo(
    () => page.rows.some(row => row.type === 'folder'),
    [page.rows],
  );
  const hasAnyRows = page.rows.length > 0;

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

  const navigateUp = useCallback(() => {
    setTrail(prev => prev.slice(0, -1));
  }, []);
  useEffect(() => {
    onBackChange?.(trail.length > 0 ? navigateUp : null);
    return () => onBackChange?.(null);
  }, [navigateUp, onBackChange, trail.length]);

  const jumpToBreadcrumb = (index: number) => {
    // index === -1 means source root
    if (index < 0) setTrail([]);
    else setTrail(prev => prev.slice(0, index + 1));
  };

  const handleTrackPress = useCallback(
    (entry: MediaEntry) => {
      // Queue tracks in the current folder scope starting with the chosen track
      session.controls.playCollection(
        {
          source: selectedSource?.id,
          folder: currentFolderId,
          sort,
          search: debouncedSearch || undefined,
        },
        { selected: entry },
      );
    },
    [
      currentFolderId,
      debouncedSearch,
      selectedSource?.id,
      session.controls,
      sort,
    ],
  );

  const handlePlayFolder = () => {
    session.controls.playCollection(folderPlaybackScope, { shuffle: false });
  };

  const handleShuffleFolder = () => {
    session.controls.playCollection(folderPlaybackScope, { shuffle: true });
  };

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

  const activeMediaId = session.current?.mediaId;
  const activeSourceId = session.current?.sourceId;

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';
  const controlSurface = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.055)';
  const railSurface = dark
    ? 'rgba(255, 255, 255, 0.025)'
    : 'rgba(16, 24, 36, 0.025)';

  const handleTrackMore = useCallback(
    (entry: MediaEntry) => {
      feedback.openTrackActions({
        snapshot: snapshotFromMediaEntry(entry),
        available: true,
      });
    },
    [feedback],
  );

  const renderRow = useCallback(
    ({ item }: { item: CatalogRow }) => {
      if (item.type === 'folder') {
        const folder = item.folder;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open folder ${folder.name}`}
            onPress={() => openFolder(folder)}
            style={({ pressed }) => [
              styles.folderRow,
              layout.isNarrow && styles.folderRowNarrow,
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
              <AppText numberOfLines={1} style={styles.folderName}>
                {folder.name}
              </AppText>
              <MusicIcon name="forward" size={16} color={colors.textMuted} />
            </View>
          </Pressable>
        );
      }

      const entry = item.media;
      const isActive =
        entry.id === activeMediaId && entry.sourceId === activeSourceId;
      return (
        <TrackRow
          entry={entry}
          loadArtwork={
            visible && visibleRows.has(`media:${entry.sourceId}:${entry.id}`)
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
      colors.accent,
      colors.textMuted,
      dark,
      handleTrackMore,
      handleTrackPress,
      hairline,
      layout.isNarrow,
      openFolder,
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
          message="Add a folder from internal storage or a USB drive to browse your music by folder."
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
              ? `${stats.audio} audio · ${stats.video} video · ${stats.folders} folders indexed`
              : 'Indexing folders and media…'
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
              ? 'Folder permission expired. Re-authorize the folder to access your music.'
              : 'Allow media access so Tonsu Music can read tracks on this storage.'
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
          title={`No matches for “${debouncedSearch}”`}
          message="No tracks in this folder match your search."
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
          message="Scan this storage once to index its folders and local tracks."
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
        title="This folder is empty"
        message={
          trail.length > 0
            ? 'No audio or video files were found in this folder.'
            : 'No audio or video files were found on this source. Try rescanning if you added files.'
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
      testID="folders-screen"
      style={[styles.layout, !wide && styles.layoutStacked]}
    >
      {/* Left Source Rail */}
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
        <View
          style={[
            styles.railHeader,
            !wide && { paddingHorizontal: layout.horizontalPadding },
          ]}
        >
          <AppText variant="overline" muted style={styles.railTitle}>
            SOURCES
          </AppText>
          <View style={styles.railHeaderButtons}>
            {!wide && selectedSource && (
              <>
                {isScanningThisSource ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancel scan"
                    onPress={library.cancelScan}
                    style={({ pressed }) => [
                      styles.compactSourceAction,
                      { backgroundColor: controlSurface },
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppText variant="label" style={styles.toolLabel}>
                      Cancel
                    </AppText>
                  </Pressable>
                ) : canScan(selectedSource) &&
                  selectedSource.lastScan !== null ? (
                  <Pressable
                    testID="folders-scan-source"
                    accessibilityRole="button"
                    accessibilityLabel="Rescan source"
                    disabled={Boolean(library.scanning) || library.busy}
                    onPress={() => library.scanSource(selectedSource.id)}
                    style={({ pressed }) => [
                      styles.compactSourceAction,
                      { backgroundColor: controlSurface },
                      (Boolean(library.scanning) ||
                        library.busy ||
                        pressed) && {
                        opacity:
                          Boolean(library.scanning) || library.busy
                            ? 0.45
                            : 0.72,
                      },
                    ]}
                  >
                    <MusicIcon name="refresh" size={15} color={colors.accent} />
                    <AppText
                      variant="label"
                      style={[styles.toolLabel, { color: colors.accent }]}
                    >
                      Rescan
                    </AppText>
                  </Pressable>
                ) : null}
                {selectedSource.rootUri && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${selectedSource.name}`}
                    onPress={() => confirmRemoveSource(selectedSource)}
                    style={({ pressed }) => [
                      styles.iconAction,
                      pressed && styles.pressed,
                    ]}
                  >
                    <MusicIcon
                      name="trash"
                      size={17}
                      color={colors.textSecondary}
                    />
                  </Pressable>
                )}
              </>
            )}
            <Pressable
              testID="folders-refresh-sources"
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
              testID="folders-add-folder"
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
            wide
              ? styles.sourceList
              : [
                  styles.sourceListHorizontal,
                  { paddingHorizontal: layout.horizontalPadding },
                ]
          }
        >
          {library.snapshot.sources.map(src => {
            const selected = src.id === selectedSourceId;
            const scanningThis = library.scanning === src.id;
            return (
              <Pressable
                key={src.id}
                testID={`folder-source-${src.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => selectSource(src)}
                style={({ pressed }) => [
                  styles.sourceItem,
                  !wide && styles.sourceItemHorizontal,
                  layout.isNarrow && styles.sourceItemNarrow,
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
                <View
                  style={[
                    styles.sourceItemMeta,
                    !wide && styles.sourceItemMetaHorizontal,
                  ]}
                >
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

        {/* Selected source actions footer (wide rail) */}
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
                testID="folders-scan-source"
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
      <View style={styles.workspace}>
        {/* Breadcrumb & Folder Actions Header */}
        <View
          style={[
            wide ? styles.workspaceBar : styles.workspaceBarStacked,
            !wide && { paddingHorizontal: layout.horizontalPadding },
            { borderBottomColor: hairline },
          ]}
        >
          <View style={[styles.breadcrumbRow, wide && styles.breadcrumbArea]}>
            <View style={styles.breadcrumbAreaInner}>
              {trail.length > 0 && (
                <Pressable
                  testID="folders-back"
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
                      ? friendlySourceName(selectedSource) ??
                        selectedSource.name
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

            {layout.isCompact && (
              <View style={styles.workspacePlaybackGroup}>
                <Pressable
                  testID="folders-play-folder"
                  accessibilityRole="button"
                  accessibilityLabel={
                    hasSubfolders
                      ? 'Play folder including subfolders'
                      : 'Play folder'
                  }
                  accessibilityState={{
                    disabled: !sourceReadable || !hasAnyRows,
                  }}
                  disabled={!sourceReadable || !hasAnyRows}
                  onPress={handlePlayFolder}
                  style={({ pressed }) => [
                    styles.toolPill,
                    { backgroundColor: controlSurface },
                    (!sourceReadable || !hasAnyRows || pressed) && {
                      opacity: !sourceReadable || !hasAnyRows ? 0.36 : 0.72,
                    },
                  ]}
                >
                  <MusicIcon name="play" size={14} color={colors.textPrimary} />
                  <AppText variant="label" style={styles.toolLabel}>
                    Play
                  </AppText>
                </Pressable>

                <Pressable
                  testID="folders-shuffle-folder"
                  accessibilityRole="button"
                  accessibilityLabel={
                    hasSubfolders
                      ? 'Shuffle folder including subfolders'
                      : 'Shuffle folder'
                  }
                  accessibilityState={{
                    disabled: !sourceReadable || !hasAnyRows,
                  }}
                  disabled={!sourceReadable || !hasAnyRows}
                  onPress={handleShuffleFolder}
                  style={({ pressed }) => [
                    styles.toolPill,
                    {
                      backgroundColor:
                        sourceReadable && hasAnyRows
                          ? colors.accent
                          : controlSurface,
                    },
                    (!sourceReadable || !hasAnyRows || pressed) && {
                      opacity: !sourceReadable || !hasAnyRows ? 0.42 : 0.78,
                    },
                  ]}
                >
                  <MusicIcon
                    name="shuffle"
                    size={15}
                    color={
                      sourceReadable && hasAnyRows
                        ? colors.accentContrast
                        : colors.textSecondary
                    }
                  />
                  <AppText
                    variant="label"
                    style={[
                      styles.toolLabel,
                      {
                        color:
                          sourceReadable && hasAnyRows
                            ? colors.accentContrast
                            : colors.textSecondary,
                      },
                    ]}
                  >
                    Shuffle
                  </AppText>
                </Pressable>
              </View>
            )}
          </View>

          <View
            style={[styles.workspaceTools, !wide && styles.workspaceToolsRow]}
          >
            <View
              style={[
                styles.searchCompact,
                !wide && styles.searchFlexible,
                { backgroundColor: controlSurface },
              ]}
            >
              <MusicIcon name="search" size={16} color={colors.textSecondary} />
              <TextInput
                testID="folders-search-input"
                accessibilityLabel="Search in folder"
                value={searchInput}
                onChangeText={setSearchInput}
                placeholder="Filter folder"
                placeholderTextColor={colors.textMuted}
                returnKeyType="search"
                style={[styles.searchInput, { color: colors.textPrimary }]}
              />
              {searchInput.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear folder filter"
                  onPress={() => setSearchInput('')}
                  style={styles.clearButton}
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
              testID="folders-sort-button"
              accessibilityRole="button"
              accessibilityLabel={`Sort folder by ${sortLabels[sort]}`}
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

            {wide && (
              <>
                <Pressable
                  testID="folders-play-folder"
                  accessibilityRole="button"
                  accessibilityLabel={
                    hasSubfolders
                      ? 'Play folder including subfolders'
                      : 'Play folder'
                  }
                  accessibilityState={{
                    disabled: !sourceReadable || !hasAnyRows,
                  }}
                  disabled={!sourceReadable || !hasAnyRows}
                  onPress={handlePlayFolder}
                  style={({ pressed }) => [
                    styles.toolPill,
                    { backgroundColor: controlSurface },
                    (!sourceReadable || !hasAnyRows || pressed) && {
                      opacity: !sourceReadable || !hasAnyRows ? 0.36 : 0.72,
                    },
                  ]}
                >
                  <MusicIcon name="play" size={14} color={colors.textPrimary} />
                  <AppText variant="label" style={styles.toolLabel}>
                    Play
                  </AppText>
                </Pressable>

                <Pressable
                  testID="folders-shuffle-folder"
                  accessibilityRole="button"
                  accessibilityLabel={
                    hasSubfolders
                      ? 'Shuffle folder including subfolders'
                      : 'Shuffle folder'
                  }
                  accessibilityState={{
                    disabled: !sourceReadable || !hasAnyRows,
                  }}
                  disabled={!sourceReadable || !hasAnyRows}
                  onPress={handleShuffleFolder}
                  style={({ pressed }) => [
                    styles.toolPill,
                    {
                      backgroundColor:
                        sourceReadable && hasAnyRows
                          ? colors.accent
                          : controlSurface,
                    },
                    (!sourceReadable || !hasAnyRows || pressed) && {
                      opacity: !sourceReadable || !hasAnyRows ? 0.42 : 0.78,
                    },
                  ]}
                >
                  <MusicIcon
                    name="shuffle"
                    size={15}
                    color={
                      sourceReadable && hasAnyRows
                        ? colors.accentContrast
                        : colors.textSecondary
                    }
                  />
                  <AppText
                    variant="label"
                    style={[
                      styles.toolLabel,
                      {
                        color:
                          sourceReadable && hasAnyRows
                            ? colors.accentContrast
                            : colors.textSecondary,
                      },
                    ]}
                  >
                    Shuffle
                  </AppText>
                </Pressable>
              </>
            )}
          </View>

          {layout.isNarrow && (
            <View style={styles.narrowActionRow}>
              <Pressable
                testID="folders-play-folder"
                accessibilityRole="button"
                accessibilityLabel={
                  hasSubfolders
                    ? 'Play folder including subfolders'
                    : 'Play folder'
                }
                accessibilityState={{
                  disabled: !sourceReadable || !hasAnyRows,
                }}
                disabled={!sourceReadable || !hasAnyRows}
                onPress={handlePlayFolder}
                style={({ pressed }) => [
                  styles.toolPill,
                  styles.toolPillFlex,
                  { backgroundColor: controlSurface },
                  (!sourceReadable || !hasAnyRows || pressed) && {
                    opacity: !sourceReadable || !hasAnyRows ? 0.36 : 0.72,
                  },
                ]}
              >
                <MusicIcon name="play" size={14} color={colors.textPrimary} />
                <AppText variant="label" style={styles.toolLabel}>
                  Play
                </AppText>
              </Pressable>

              <Pressable
                testID="folders-shuffle-folder"
                accessibilityRole="button"
                accessibilityLabel={
                  hasSubfolders
                    ? 'Shuffle folder including subfolders'
                    : 'Shuffle folder'
                }
                accessibilityState={{
                  disabled: !sourceReadable || !hasAnyRows,
                }}
                disabled={!sourceReadable || !hasAnyRows}
                onPress={handleShuffleFolder}
                style={({ pressed }) => [
                  styles.toolPill,
                  styles.toolPillFlex,
                  {
                    backgroundColor:
                      sourceReadable && hasAnyRows
                        ? colors.accent
                        : controlSurface,
                  },
                  (!sourceReadable || !hasAnyRows || pressed) && {
                    opacity: !sourceReadable || !hasAnyRows ? 0.42 : 0.78,
                  },
                ]}
              >
                <MusicIcon
                  name="shuffle"
                  size={15}
                  color={
                    sourceReadable && hasAnyRows
                      ? colors.accentContrast
                      : colors.textSecondary
                  }
                />
                <AppText
                  variant="label"
                  style={[
                    styles.toolLabel,
                    {
                      color:
                        sourceReadable && hasAnyRows
                          ? colors.accentContrast
                          : colors.textSecondary,
                    },
                  ]}
                >
                  Shuffle
                </AppText>
              </Pressable>
            </View>
          )}
        </View>

        {/* Subtle notice when folder playback includes subfolders or library notice */}
        {(library.notice || (hasSubfolders && sourceReadable)) && (
          <View style={styles.scopeBar}>
            <AppText variant="caption" muted numberOfLines={1}>
              {library.notice ??
                'Play and Shuffle include tracks in nested subfolders.'}
            </AppText>
          </View>
        )}

        <FlatList
          data={page.rows}
          keyExtractor={row =>
            row.type === 'folder'
              ? `f:${row.folder.id}`
              : `m:${row.media.sourceId}:${row.media.id}`
          }
          renderItem={renderRow}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={artworkViewability}
          onEndReached={page.loadMore}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.listContent,
            page.rows.length === 0 && styles.listEmpty,
          ]}
          ListEmptyComponent={renderWorkspaceEmpty}
        />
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
    width: 272,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
  },
  sourceStrip: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.xs,
  },
  railHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  railTitle: {
    fontSize: 11,
    letterSpacing: 1.8,
  },
  railHeaderButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconAction: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFolderBtn: {
    minHeight: 38,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactSourceAction: {
    minHeight: 38,
    minWidth: 38,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sourceList: {
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
    gap: 2,
  },
  sourceListHorizontal: {
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  sourceItem: {
    minHeight: touchTarget.comfortable,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    overflow: 'hidden',
  },
  sourceItemHorizontal: {
    minWidth: 160,
    maxWidth: 260,
  },
  sourceItemNarrow: {
    minHeight: touchTarget.minimum,
    minWidth: 140,
    maxWidth: 248,
    paddingVertical: 6,
  },
  sourceIndicator: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3.5,
    borderRadius: 2,
  },
  sourceItemMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  sourceItemMetaHorizontal: {
    flex: 0,
    flexShrink: 1,
  },
  sourceItemName: {
    fontSize: 14,
    lineHeight: 19,
  },
  sourceItemStatus: {
    fontSize: 12,
    lineHeight: 16,
  },
  railFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  railActionBtn: {
    minHeight: touchTarget.minimum,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  railActionText: {
    fontSize: 13,
  },
  railSecondaryBtn: {
    minHeight: 36,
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
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  workspaceBarStacked: {
    paddingVertical: spacing.xs + 2,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  breadcrumbArea: {
    flex: 1,
    minWidth: 180,
  },
  breadcrumbAreaInner: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  workspacePlaybackGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  narrowActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  upButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  breadcrumbs: {
    alignItems: 'center',
    gap: 6,
  },
  crumbSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  crumbButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  crumbText: {
    fontSize: 15,
    maxWidth: 180,
  },
  workspaceTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  workspaceToolsRow: {
    flexShrink: 1,
  },
  searchCompact: {
    width: 170,
    minHeight: 44,
    borderRadius: radius.pill,
    paddingLeft: spacing.sm,
    paddingRight: spacing.xxs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  searchFlexible: {
    flex: 1,
    width: undefined,
    minWidth: 0,
    minHeight: touchTarget.minimum,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 6,
  },
  clearButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolPill: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  toolPillFlex: {
    flex: 1,
  },
  toolLabel: {
    fontSize: 13,
  },
  scopeBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: 2,
  },
  folderRow: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    paddingRight: spacing.lg,
    borderRadius: radius.sm,
  },
  folderRowNarrow: {
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
  },
  folderIconBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm + 2,
  },
  folderIconDark: {
    backgroundColor: 'rgba(142, 197, 255, 0.12)',
  },
  folderIconLight: {
    backgroundColor: 'rgba(24, 92, 169, 0.10)',
  },
  folderRowContent: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  folderName: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xxs,
    paddingBottom: spacing.lg,
  },
  listEmpty: {
    flexGrow: 1,
  },
  pressed: {
    opacity: 0.72,
  },
});
