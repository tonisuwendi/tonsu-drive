import { SystemBarsModal } from '../../../components/ui/SystemBarsModal';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import type { MediaEntry, MediaKind } from '../../media-library/mediaLibrary';
import {
  useCatalogPage,
  type CatalogRow,
} from '../../media-library/useCatalogPage';
import {
  snapshotFromMediaEntry,
  trackIdentityKey,
  type PlaylistRecord,
  type SavedTrackSnapshot,
} from '../collectionsModel';
import {
  useMusicCollectionsContext,
  useMusicFeedback,
  useMusicLibrary,
} from '../MusicContext';
import {
  formatDurationMs,
  friendlySourceName,
  entryDisplayMetadata,
} from '../musicFormat';
import { useMusicLayout } from '../musicLayout';
import { EmptyState } from './EmptyState';
import { MusicIcon } from './MusicIcon';
import { TrackArtwork } from './TrackArtwork';

type KindFilter = 'all' | MediaKind;

const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
];

type SelectableRowProps = {
  entry: MediaEntry;
  sourceLabel?: string | null;
  alreadyAdded: boolean;
  selected: boolean;
  onToggle: (entry: MediaEntry) => void;
};

function SelectableTrackRowComponent({
  entry,
  sourceLabel,
  alreadyAdded,
  selected,
  onToggle,
}: SelectableRowProps) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';

  const formatted = useMemo(() => entryDisplayMetadata(entry), [entry]);
  const duration = formatDurationMs(entry.duration);

  const subtitleParts: string[] = [];
  if (formatted.artist) subtitleParts.push(formatted.artist);
  if (entry.kind === 'video') {
    subtitleParts.push(
      entry.hasAudio === false ? 'Video · No audio' : 'Audio from video',
    );
  }
  if (sourceLabel) subtitleParts.push(sourceLabel);
  const subtitle = subtitleParts.join(' · ');

  const selectedBg = dark
    ? 'rgba(142, 197, 255, 0.11)'
    : 'rgba(24, 92, 169, 0.08)';
  const pressedBg = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.05)';
  const dividerColor = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.07)';
  const ringBorder = dark
    ? 'rgba(255, 255, 255, 0.28)'
    : 'rgba(16, 24, 36, 0.24)';

  return (
    <Pressable
      testID={`bulk-track-row-${entry.id}`}
      accessibilityRole="checkbox"
      accessibilityLabel={
        alreadyAdded
          ? `${formatted.title}, already in playlist`
          : formatted.title
      }
      accessibilityState={{
        checked: alreadyAdded || selected,
        disabled: alreadyAdded,
      }}
      disabled={alreadyAdded}
      onPress={() => onToggle(entry)}
      style={({ pressed }) => [
        styles.row,
        selected && !alreadyAdded && { backgroundColor: selectedBg },
        pressed && !alreadyAdded && { backgroundColor: pressedBg },
        alreadyAdded && styles.rowDisabled,
      ]}
    >
      {/* Clear automotive-sized selection indicator */}
      <View style={styles.checkWrap}>
        <View
          style={[
            styles.checkbox,
            alreadyAdded
              ? {
                  backgroundColor: dividerColor,
                  borderColor: 'transparent',
                }
              : selected
              ? {
                  backgroundColor: colors.accent,
                  borderColor: colors.accent,
                }
              : {
                  borderColor: ringBorder,
                },
          ]}
        >
          {(selected || alreadyAdded) && (
            <View
              style={[
                styles.checkDot,
                {
                  backgroundColor: alreadyAdded
                    ? colors.textMuted
                    : colors.accentContrast,
                },
              ]}
            />
          )}
        </View>
      </View>

      <View style={styles.artWrap}>
        <TrackArtwork
          mediaId={entry.id}
          sourceId={entry.sourceId}
          kind={entry.kind}
          size={44}
          borderRadius={9}
        />
      </View>

      <View style={[styles.rowMeta, { borderBottomColor: dividerColor }]}>
        <View style={styles.metaText}>
          <AppText
            numberOfLines={1}
            style={[
              styles.rowTitle,
              selected && !alreadyAdded && { color: colors.accent },
            ]}
          >
            {formatted.title}
          </AppText>
          {!!subtitle && (
            <AppText variant="caption" muted numberOfLines={1}>
              {subtitle}
            </AppText>
          )}
        </View>

        <View style={styles.rowTrailing}>
          {alreadyAdded && (
            <View style={[styles.memberChip, { borderColor: dividerColor }]}>
              <AppText variant="caption" muted style={styles.memberChipText}>
                In playlist
              </AppText>
            </View>
          )}
          {duration && (
            <AppText variant="caption" muted style={styles.duration}>
              {duration}
            </AppText>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const SelectableTrackRow = memo(SelectableTrackRowComponent);

type Props = {
  visible: boolean;
  playlist: PlaylistRecord;
  onClose: () => void;
};

export function BulkAddSongsModal({ visible, playlist, onClose }: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();
  const library = useMusicLibrary();
  const collections = useMusicCollectionsContext();
  const feedback = useMusicFeedback();

  const [sourceId, setSourceId] = useState<string | undefined>(undefined);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedMap, setSelectedMap] = useState<
    Map<string, SavedTrackSnapshot>
  >(() => new Map());
  const [committing, setCommitting] = useState(false);

  // Reset local filter & selection whenever the modal opens fresh
  useEffect(() => {
    if (!visible) return;
    setSourceId(undefined);
    setKindFilter('all');
    setSearch('');
    setDebouncedSearch('');
    setSelectedMap(new Map());
    setCommitting(false);
  }, [visible, playlist.id]);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search.trim()), 180);
    return () => clearTimeout(id);
  }, [search]);

  const existingKeys = useMemo(() => {
    const set = new Set<string>();
    for (const item of playlist.items) {
      set.add(trackIdentityKey(item.mediaId, item.sourceId));
    }
    return set;
  }, [playlist.items]);

  const sources = library.snapshot.sources;

  const query = useMemo(
    () => ({
      source: sourceId,
      kind: kindFilter === 'all' ? undefined : kindFilter,
      search: debouncedSearch || undefined,
      sort: 'name' as const,
    }),
    [debouncedSearch, kindFilter, sourceId],
  );

  const page = useCatalogPage(
    query,
    library.revision,
    visible && sources.length > 0,
  );

  const entries = useMemo(
    () =>
      page.rows
        .filter(
          (row): row is Extract<CatalogRow, { type: 'media' }> =>
            row.type === 'media',
        )
        .map(row => row.media),
    [page.rows],
  );

  const selectableVisible = useMemo(
    () =>
      entries.filter(
        entry => !existingKeys.has(trackIdentityKey(entry.id, entry.sourceId)),
      ),
    [entries, existingKeys],
  );

  const allVisibleSelected = useMemo(() => {
    if (selectableVisible.length === 0) return false;
    return selectableVisible.every(entry =>
      selectedMap.has(trackIdentityKey(entry.id, entry.sourceId)),
    );
  }, [selectableVisible, selectedMap]);

  const handleToggle = useCallback((entry: MediaEntry) => {
    const key = trackIdentityKey(entry.id, entry.sourceId);
    setSelectedMap(prev => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.set(key, snapshotFromMediaEntry(entry));
      }
      return next;
    });
  }, []);

  const handleSelectAllVisible = useCallback(() => {
    if (selectableVisible.length === 0) return;
    setSelectedMap(prev => {
      const next = new Map(prev);
      if (allVisibleSelected) {
        for (const entry of selectableVisible) {
          next.delete(trackIdentityKey(entry.id, entry.sourceId));
        }
      } else {
        for (const entry of selectableVisible) {
          const key = trackIdentityKey(entry.id, entry.sourceId);
          if (!next.has(key)) {
            next.set(key, snapshotFromMediaEntry(entry));
          }
        }
      }
      return next;
    });
  }, [allVisibleSelected, selectableVisible]);

  const handleDeselectAll = useCallback(() => {
    setSelectedMap(new Map());
  }, []);

  const cycleSource = () => {
    if (sources.length === 0) return;
    if (!sourceId) {
      setSourceId(sources[0].id);
      return;
    }
    const idx = sources.findIndex(s => s.id === sourceId);
    setSourceId(
      idx >= 0 && idx + 1 < sources.length ? sources[idx + 1].id : undefined,
    );
  };

  const handleCommit = async () => {
    if (selectedMap.size === 0 || committing) return;
    setCommitting(true);
    const tracks = Array.from(selectedMap.values());
    const result = await collections.addTracksToPlaylist(playlist.id, tracks);
    setCommitting(false);
    if (!result.ok) {
      feedback.showToast('Unable to add songs to playlist');
      return;
    }
    onClose();
    if (result.addedCount > 0) {
      feedback.showToast(
        result.addedCount === 1
          ? `1 song added to ${playlist.name}`
          : `${result.addedCount} songs added to ${playlist.name}`,
      );
    }
  };

  if (!visible) return null;

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(16, 24, 36, 0.09)';
  const controlSurface = dark
    ? 'rgba(255, 255, 255, 0.065)'
    : 'rgba(16, 24, 36, 0.055)';
  const segmentActive = dark ? 'rgba(255, 255, 255, 0.16)' : colors.surface;
  const activeSource = sourceId
    ? sources.find(s => s.id === sourceId)
    : undefined;
  const selectedCount = selectedMap.size;
  const hasFilters = Boolean(
    sourceId || kindFilter !== 'all' || debouncedSearch,
  );
  const selectAllLabel = allVisibleSelected
    ? hasFilters
      ? 'Deselect filtered'
      : 'Deselect visible'
    : hasFilters
    ? `Select filtered (${selectableVisible.length})`
    : `Select all (${selectableVisible.length})`;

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
      <View
        style={[styles.backdrop, !layout.isExpanded && styles.backdropAdaptive]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Add Songs"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />

        <View
          testID="bulk-add-songs-modal"
          style={[
            styles.sheet,
            layout.isNarrow && styles.sheetNarrow,
            { backgroundColor: colors.surface, borderColor: hairline },
          ]}
        >
          {/* Modal Header */}
          <View
            style={[
              styles.header,
              !layout.isExpanded && {
                paddingLeft: layout.horizontalPadding,
              },
              { borderBottomColor: hairline },
            ]}
          >
            <View style={styles.headerMeta}>
              <AppText
                variant="heading"
                numberOfLines={1}
                style={styles.headerTitle}
              >
                Add Songs to {playlist.name}
              </AppText>
              <AppText variant="caption" muted>
                {selectedCount === 0
                  ? 'Tap songs to select'
                  : selectedCount === 1
                  ? '1 song selected'
                  : `${selectedCount} songs selected`}
              </AppText>
            </View>
            <Pressable
              testID="bulk-add-close"
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* Filter & Search Toolbar */}
          <View
            style={[
              styles.toolbar,
              !layout.isExpanded && styles.toolbarAdaptive,
              !layout.isExpanded && {
                paddingHorizontal: layout.horizontalPadding,
              },
              { borderBottomColor: hairline },
            ]}
          >
            {sources.length > 1 && (
              <Pressable
                testID="bulk-add-source-filter"
                accessibilityRole="button"
                accessibilityLabel="Filter by source"
                onPress={cycleSource}
                style={({ pressed }) => [
                  styles.pill,
                  { backgroundColor: controlSurface },
                  pressed && styles.pressed,
                ]}
              >
                <MusicIcon
                  name={
                    activeSource?.storageType === 'removable'
                      ? 'usb'
                      : 'storage'
                  }
                  size={15}
                  color={colors.textSecondary}
                />
                <AppText
                  variant="label"
                  numberOfLines={1}
                  style={styles.pillText}
                >
                  {activeSource
                    ? friendlySourceName(activeSource) ?? activeSource.name
                    : 'All sources'}
                </AppText>
              </Pressable>
            )}

            <View style={[styles.segment, { backgroundColor: controlSurface }]}>
              {KIND_FILTERS.map(item => {
                const active = kindFilter === item.id;
                return (
                  <Pressable
                    key={item.id}
                    testID={`bulk-add-kind-${item.id}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setKindFilter(item.id)}
                    style={[
                      styles.segmentItem,
                      active && { backgroundColor: segmentActive },
                    ]}
                  >
                    <AppText
                      variant="label"
                      style={[
                        styles.segmentLabel,
                        {
                          color: active
                            ? colors.textPrimary
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {item.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={[
                styles.searchBox,
                layout.isNarrow && styles.searchBoxNarrow,
                { backgroundColor: controlSurface },
              ]}
            >
              <MusicIcon name="search" size={16} color={colors.textMuted} />
              <TextInput
                testID="bulk-add-search"
                value={search}
                onChangeText={setSearch}
                placeholder="Search songs or artists"
                placeholderTextColor={colors.textMuted}
                returnKeyType="search"
                style={[styles.searchInput, { color: colors.textPrimary }]}
              />
              {search.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setSearch('')}
                  style={styles.clearSearch}
                >
                  <MusicIcon name="close" size={14} color={colors.textMuted} />
                </Pressable>
              )}
            </View>

            <Pressable
              testID="bulk-add-select-all"
              accessibilityRole="button"
              accessibilityLabel={selectAllLabel}
              accessibilityState={{ disabled: selectableVisible.length === 0 }}
              disabled={selectableVisible.length === 0}
              onPress={handleSelectAllVisible}
              style={({ pressed }) => [
                styles.pill,
                { backgroundColor: controlSurface },
                (selectableVisible.length === 0 || pressed) && {
                  opacity: selectableVisible.length === 0 ? 0.36 : 0.72,
                },
              ]}
            >
              <AppText variant="label" style={styles.pillText}>
                {selectAllLabel}
              </AppText>
            </Pressable>
          </View>

          {/* Virtualized Multi-Select Song List */}
          <FlatList
            data={entries}
            keyExtractor={item => trackIdentityKey(item.id, item.sourceId)}
            onEndReached={page.loadMore}
            onEndReachedThreshold={0.4}
            contentContainerStyle={[
              styles.listContent,
              entries.length === 0 && styles.listEmpty,
            ]}
            ListEmptyComponent={
              page.loading ? (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator size="small" color={colors.accent} />
                </View>
              ) : (
                <EmptyState
                  icon="search"
                  title={
                    debouncedSearch ? 'No matching songs' : 'No songs available'
                  }
                  message={
                    debouncedSearch
                      ? `No local tracks match “${debouncedSearch}”.`
                      : 'Authorize or scan a music folder to add songs.'
                  }
                />
              )
            }
            ListFooterComponent={
              page.loading && entries.length > 0 ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={colors.accent} />
                </View>
              ) : undefined
            }
            renderItem={({ item }) => {
              const key = trackIdentityKey(item.id, item.sourceId);
              const alreadyAdded = existingKeys.has(key);
              const selected = selectedMap.has(key);
              return (
                <SelectableTrackRow
                  entry={item}
                  sourceLabel={
                    !sourceId && sources.length > 1
                      ? library.sourceName(item.sourceId)
                      : null
                  }
                  alreadyAdded={alreadyAdded}
                  selected={selected}
                  onToggle={handleToggle}
                />
              );
            }}
          />

          {/* Footer Action Bar */}
          <View
            style={[
              styles.footer,
              !layout.isExpanded && styles.footerAdaptive,
              !layout.isExpanded && {
                paddingHorizontal: layout.horizontalPadding,
              },
              { borderTopColor: hairline },
            ]}
          >
            <View style={styles.footerLeft}>
              {selectedCount > 0 && (
                <Pressable
                  testID="bulk-add-deselect-all"
                  accessibilityRole="button"
                  accessibilityLabel="Deselect all"
                  onPress={handleDeselectAll}
                  style={({ pressed }) => [
                    styles.pill,
                    { backgroundColor: controlSurface },
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText variant="label" style={styles.pillText}>
                    Deselect All
                  </AppText>
                </Pressable>
              )}
            </View>

            <View style={styles.footerRight}>
              <Pressable
                testID="bulk-add-cancel"
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                onPress={onClose}
                style={({ pressed }) => [
                  styles.footerButton,
                  { backgroundColor: controlSurface },
                  pressed && styles.pressed,
                ]}
              >
                <AppText variant="label">Cancel</AppText>
              </Pressable>

              <Pressable
                testID="bulk-add-confirm"
                accessibilityRole="button"
                accessibilityLabel={
                  selectedCount === 1
                    ? 'Add 1 song'
                    : `Add ${selectedCount} songs`
                }
                accessibilityState={{
                  disabled: selectedCount === 0 || committing,
                }}
                disabled={selectedCount === 0 || committing}
                onPress={handleCommit}
                style={({ pressed }) => [
                  styles.footerButton,
                  {
                    backgroundColor:
                      selectedCount > 0 ? colors.accent : controlSurface,
                  },
                  (selectedCount === 0 || committing || pressed) && {
                    opacity: selectedCount === 0 ? 0.38 : 0.78,
                  },
                ]}
              >
                <AppText
                  variant="label"
                  style={{
                    color:
                      selectedCount > 0
                        ? colors.accentContrast
                        : colors.textSecondary,
                  }}
                >
                  {selectedCount === 0
                    ? 'Add Selected'
                    : selectedCount === 1
                    ? 'Add 1 Song'
                    : `Add ${selectedCount} Songs`}
                </AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 6, 12, 0.66)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  backdropAdaptive: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 960,
    height: '88%',
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.48)',
  },
  sheetNarrow: {
    height: '92%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontSize: 19,
    lineHeight: 24,
  },
  closeButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolbarAdaptive: {
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  pill: {
    minHeight: 42,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  pillText: {
    fontSize: 13,
  },
  segment: {
    height: 42,
    borderRadius: radius.pill,
    padding: 3,
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  segmentItem: {
    height: 36,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    fontSize: 13,
  },
  searchBox: {
    flex: 1,
    minWidth: 160,
    height: 42,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  searchBoxNarrow: {
    flexGrow: 1,
    flexBasis: '100%',
    minWidth: 0,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  clearSearch: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingVertical: spacing.xxs,
  },
  listEmpty: {
    flexGrow: 1,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  footerLoader: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  row: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    paddingRight: spacing.lg,
  },
  rowDisabled: {
    opacity: 0.48,
  },
  checkWrap: {
    width: 44,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  artWrap: {
    marginRight: spacing.sm + 2,
  },
  rowMeta: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  metaText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  rowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  memberChip: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
  },
  memberChipText: {
    fontSize: 11,
  },
  duration: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    minWidth: 38,
    textAlign: 'right',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  footerAdaptive: {
    flexWrap: 'wrap',
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  footerButton: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
