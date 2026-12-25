import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { SettingsAction } from '../settings/SettingsControls';
import {
  canScan,
  mediaTitle,
  sourceStatus,
  type MediaEntry,
  type MediaFolder,
  type MediaKind,
  type MediaSort,
} from './mediaLibrary';
import { useCatalogPage, type CatalogRow } from './useCatalogPage';
import { useMediaLibrary } from './useMediaLibrary';

type LibraryState = ReturnType<typeof useMediaLibrary>;
type Filter = 'all' | MediaKind;

function SourcePanel({
  library,
  selection,
  onSelect,
}: {
  library: LibraryState;
  selection?: string;
  onSelect: (source?: string) => void;
}) {
  const { colors } = useTheme();
  const { snapshot, counts, busy, scanning, progress, result, loading } =
    library;
  const showPermission =
    snapshot.audioPermission !== 'granted' ||
    snapshot.videoPermission !== 'granted';
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.sourceContents}
    >
      <AppText variant="heading">Storage sources</AppText>
      <AppText muted>
        {loading
          ? 'Checking access…'
          : `${counts.audio} audio · ${counts.video} video`}
      </AppText>
      <View style={styles.actions}>
        <SettingsAction
          label="Add folder"
          disabled={busy || !!scanning}
          onPress={library.addFolder}
        />
        <SettingsAction
          label="Refresh storage"
          onPress={library.refreshStorage}
        />
      </View>
      <AppText muted>
        Audio permission {snapshot.audioPermission} · Video permission{' '}
        {snapshot.videoPermission}
      </AppText>
      {showPermission && (
        <View style={styles.actions}>
          <SettingsAction
            label={
              snapshot.videoPermission === 'partial'
                ? 'Manage media access'
                : 'Allow media access'
            }
            disabled={busy || !!scanning || library.blocked}
            onPress={library.requestPermissions}
          />
          <SettingsAction
            label="Android app settings"
            disabled={busy || !!scanning}
            onPress={library.openSettings}
          />
        </View>
      )}
      {scanning && (
        <View style={styles.block}>
          <AppText accessibilityLiveRegion="polite">
            Scanning{' '}
            {snapshot.sources.find(source => source.id === scanning)?.name ??
              'storage'}
            …
          </AppText>
          <AppText muted>
            {progress?.audio ?? 0} audio · {progress?.video ?? 0} video ·{' '}
            {progress?.folders ?? 0} folders
          </AppText>
          <SettingsAction label="Cancel scan" onPress={library.cancelScan} />
        </View>
      )}
      {result && (
        <AppText accessibilityLiveRegion="polite" muted>
          {result.status === 'cancelled'
            ? 'Scan cancelled. The previous catalog was kept.'
            : `Scan finished in ${(result.elapsedMs / 1000).toFixed(1)} s · ${
                result.audio
              } audio · ${result.video} video · ${
                result.skippedFolders
              } folders skipped`}
        </AppText>
      )}
      {library.notice && (
        <AppText accessibilityLiveRegion="polite">{library.notice}</AppText>
      )}
      {library.error && (
        <AppText accessibilityRole="alert">{library.error}</AppText>
      )}
      <View style={[styles.sourceList, { borderColor: colors.border }]}>
        <SourceChoice
          selected={selection === undefined}
          title="All sources"
          onPress={() => onSelect()}
        />
        {!loading && snapshot.sources.length === 0 && (
          <AppText muted>No storage sources detected.</AppText>
        )}
        {snapshot.sources.map(source => (
          <SourceChoice
            key={source.id}
            selected={selection === source.id}
            title={source.name}
            description={`${
              source.storageType === 'removable' ? 'Removable · ' : ''
            }${sourceStatus(source)}`}
            onPress={() => onSelect(source.id)}
          />
        ))}
      </View>
    </ScrollView>
  );
}

function SourceChoice({
  selected,
  title,
  description,
  onPress,
}: {
  selected: boolean;
  title: string;
  description?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        (selected || pressed) && { backgroundColor: colors.surfaceElevated },
      ]}
    >
      <AppText
        variant="label"
        style={{ color: selected ? colors.accent : colors.textPrimary }}
      >
        {title}
      </AppText>
      {description && (
        <AppText variant="label" muted>
          {description}
        </AppText>
      )}
    </Pressable>
  );
}

const durationLabel = (duration: number | null) => {
  if (duration === null) return 'Unknown';
  const seconds = Math.floor(duration / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function FileDetails({
  entry,
  close,
}: {
  entry: MediaEntry;
  close: () => void;
}) {
  const fields = [
    ['Title', entry.title],
    ['Filename', entry.filename],
    ['Artist', entry.artist],
    ['Album', entry.album],
    ['Type', entry.kind === 'audio' ? 'Audio' : 'Video'],
    ['MIME type', entry.mime],
    ['Duration', durationLabel(entry.duration)],
    [
      'Size',
      entry.size === null ? null : `${entry.size.toLocaleString()} bytes`,
    ],
    [
      'Modified',
      entry.modified === null
        ? null
        : new Date(entry.modified).toLocaleString(),
    ],
    [
      'Audio track',
      entry.hasAudio === null ? null : entry.hasAudio ? 'Present' : 'Absent',
    ],
    [
      'Artwork',
      entry.artwork === null
        ? 'Not checked'
        : entry.artwork
        ? 'Available'
        : 'Absent',
    ],
    ['Content URI', entry.uri],
  ];
  return (
    <ScrollView contentContainerStyle={styles.block}>
      <View style={styles.actions}>
        <SettingsAction label="Back to results" onPress={close} />
      </View>
      <AppText variant="heading">{mediaTitle(entry)}</AppText>
      {fields.map(([label, value]) => (
        <View key={label} style={styles.detail}>
          <AppText variant="label" muted style={styles.detailLabel}>
            {label}
          </AppText>
          <AppText selectable style={styles.detailValue}>
            {value ?? 'Unknown'}
          </AppText>
        </View>
      ))}
    </ScrollView>
  );
}

const filterLabels: Record<Filter, string> = {
  all: 'All media',
  audio: 'Audio',
  video: 'Video',
};
const sorts: MediaSort[] = ['name', 'date', 'duration'];
const sortLabels: Record<MediaSort, string> = {
  name: 'Name',
  date: 'Date',
  duration: 'Duration',
};

export function MediaLibraryTest() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const library = useMediaLibrary();
  const [selection, setSelection] = useState<string>();
  const [path, setPath] = useState<MediaFolder[]>([]);
  const [file, setFile] = useState<{ entry: MediaEntry; revision: number }>();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<MediaSort>('name');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [showSources, setShowSources] = useState(true);
  const folder = path[path.length - 1];
  const source = library.snapshot.sources.find(item => item.id === selection);
  const accessible = !selection || (!!source && canScan(source));
  const wide = width >= 960;
  const page = useCatalogPage(
    {
      source: selection,
      folder: selection && !term ? folder?.id ?? '' : undefined,
      kind: filter === 'all' ? undefined : filter,
      sort,
      search: term,
    },
    library.revision,
    !library.loading && accessible,
  );

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 200);
    return () => clearTimeout(timer);
  }, [search]);

  function selectSource(next?: string) {
    setSelection(next);
    setPath([]);
    setFile(undefined);
    setShowSources(false);
  }

  function renderRow({ item }: { item: CatalogRow }) {
    return item.type === 'folder' ? (
      <SourceChoice
        selected={false}
        title={item.folder.name}
        description="Folder"
        onPress={() => setPath(previous => [...previous, item.folder])}
      />
    ) : (
      <SourceChoice
        selected={false}
        title={mediaTitle(item.media)}
        description={[
          item.media.kind === 'audio' ? 'Audio' : 'Video',
          item.media.artist ??
            (item.media.title ? item.media.filename : undefined),
          item.media.duration === null
            ? undefined
            : durationLabel(item.media.duration),
        ]
          .filter(Boolean)
          .join(' · ')}
        onPress={() =>
          setFile({ entry: item.media, revision: library.revision })
        }
      />
    );
  }

  return (
    <View style={styles.screen}>
      {!wide && (
        <View style={styles.actions}>
          <SettingsAction
            label={showSources ? 'Show catalog' : 'Show storage sources'}
            onPress={() => setShowSources(current => !current)}
          />
        </View>
      )}
      <View style={styles.columns}>
        {(wide || showSources) && (
          <View
            style={[
              wide ? styles.sources : styles.main,
              { borderColor: colors.border },
            ]}
          >
            <SourcePanel
              library={library}
              selection={selection}
              onSelect={selectSource}
            />
          </View>
        )}
        {(wide || !showSources) && (
          <View style={styles.main}>
            {!wide && library.scanning && (
              <View style={styles.actions}>
                <AppText muted>
                  Scanning · {library.progress?.audio ?? 0} audio ·{' '}
                  {library.progress?.video ?? 0} video
                </AppText>
                <SettingsAction
                  label="Cancel scan"
                  onPress={library.cancelScan}
                />
              </View>
            )}
            {file &&
            file.revision === library.revision &&
            accessible &&
            !library.loading ? (
              <FileDetails
                entry={file.entry}
                close={() => setFile(undefined)}
              />
            ) : (
              <>
                <View style={styles.actions}>
                  <AppText
                    variant="heading"
                    style={styles.heading}
                    numberOfLines={1}
                  >
                    {source?.name ?? 'All sources'}
                    {folder && !term ? ` / ${folder.name}` : ''}
                  </AppText>
                  {folder && !term && (
                    <SettingsAction
                      label="Up one folder"
                      onPress={() => setPath(path.slice(0, -1))}
                    />
                  )}
                  {source && (
                    <SettingsAction
                      label={
                        source.lastScan === null
                          ? 'Scan source'
                          : 'Rescan source'
                      }
                      disabled={
                        !canScan(source) ||
                        !!library.scanning ||
                        library.busy ||
                        library.loading
                      }
                      onPress={() => library.scanSource(source.id)}
                    />
                  )}
                  {source?.strategy === 'saf' && (
                    <SettingsAction
                      label="Remove source"
                      disabled={library.busy || !!library.scanning}
                      onPress={() => {
                        library.removeSource(source.id);
                        selectSource();
                      }}
                    />
                  )}
                </View>
                {source?.lastScan != null && (
                  <AppText variant="label" muted>
                    Last successful scan{' '}
                    {new Date(source.lastScan).toLocaleString()}
                  </AppText>
                )}
                <TextInput
                  accessibilityLabel="Search media"
                  placeholder="Search title, filename, artist, or album"
                  placeholderTextColor={colors.textSecondary}
                  value={search}
                  maxLength={256}
                  onChangeText={setSearch}
                  autoCorrect={false}
                  style={[
                    styles.search,
                    {
                      color: colors.textPrimary,
                      backgroundColor: colors.surfaceElevated,
                    },
                  ]}
                />
                <View style={styles.actions}>
                  {(Object.keys(filterLabels) as Filter[]).map(value => (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: filter === value }}
                      onPress={() => setFilter(value)}
                      style={[
                        styles.filter,
                        {
                          backgroundColor:
                            filter === value
                              ? colors.accent
                              : colors.surfaceElevated,
                        },
                      ]}
                    >
                      <AppText
                        variant="label"
                        style={{
                          color:
                            filter === value
                              ? colors.accentContrast
                              : colors.textPrimary,
                        }}
                      >
                        {filterLabels[value]}
                      </AppText>
                    </Pressable>
                  ))}
                  <SettingsAction
                    label={`Sort by ${sortLabels[sort]}`}
                    onPress={() =>
                      setSort(sorts[(sorts.indexOf(sort) + 1) % sorts.length])
                    }
                  />
                </View>
                {page.error && (
                  <AppText accessibilityRole="alert">{page.error}</AppText>
                )}
                {page.error && (
                  <SettingsAction
                    label="Retry results"
                    onPress={page.loadMore}
                  />
                )}
                <FlatList
                  data={page.rows}
                  renderItem={renderRow}
                  keyExtractor={item =>
                    item.type === 'folder'
                      ? `folder:${item.folder.id}`
                      : `media:${item.media.id}`
                  }
                  keyboardShouldPersistTaps="handled"
                  onEndReached={page.error ? undefined : page.loadMore}
                  onEndReachedThreshold={0.4}
                  ListFooterComponent={
                    page.loading || library.loading ? (
                      <ActivityIndicator color={colors.accent} />
                    ) : undefined
                  }
                  ListEmptyComponent={
                    !page.loading && !library.loading && !page.error ? (
                      <AppText muted style={styles.empty}>
                        {source && !accessible
                          ? sourceStatus(source)
                          : selection && !source
                          ? 'This storage source is no longer available.'
                          : term || filter !== 'all'
                          ? 'No matching media.'
                          : source?.lastScan == null
                          ? 'Select an accessible source and scan it to add media.'
                          : 'No media in this folder.'}
                      </AppText>
                    ) : undefined
                  }
                />
              </>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: spacing.xs },
  columns: { flex: 1, flexDirection: 'row', gap: spacing.md },
  sources: {
    width: '35%',
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingRight: spacing.sm,
  },
  sourceContents: { gap: spacing.sm, paddingBottom: spacing.lg },
  main: { flex: 1, gap: spacing.sm },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  heading: { flexGrow: 1, flexShrink: 1, minWidth: 110 },
  block: { gap: spacing.xs, paddingBottom: spacing.sm },
  sourceList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.xs,
  },
  choice: {
    minHeight: touchTarget.comfortable,
    justifyContent: 'center',
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: spacing.xxs,
  },
  filter: {
    minHeight: touchTarget.comfortable,
    justifyContent: 'center',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
  },
  search: {
    minHeight: touchTarget.comfortable,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  empty: { padding: spacing.sm },
  detail: { flexDirection: 'row', gap: spacing.md },
  detailLabel: { width: 110 },
  detailValue: { flex: 1 },
});
