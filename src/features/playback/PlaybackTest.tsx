import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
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
} from '../media-library/mediaLibrary';
import { useCatalogPage } from '../media-library/useCatalogPage';
import { useMediaLibrary } from '../media-library/useMediaLibrary';
import {
  playback,
  playbackRef,
  type PlaybackState,
  type QueueEntry,
} from './playback';
import { usePlaybackState } from './usePlaybackState';

function clock(value?: number) {
  if (value === undefined) return '—';
  const seconds = Math.floor(value / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function SeekBar({
  state,
  onSeek,
}: {
  state: PlaybackState;
  onSeek: (position: number) => void;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const duration = state.duration ?? 0;
  const progress = duration > 0 ? Math.min(1, state.position / duration) : 0;
  const disabled = !state.canSeek || duration <= 0;
  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityLabel="Seek position"
      accessibilityValue={{
        min: 0,
        max: Math.ceil(duration / 1000),
        now: Math.floor(state.position / 1000),
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onAccessibilityAction={event =>
        onSeek(
          state.position +
            (event.nativeEvent.actionName === 'increment' ? 5000 : -5000),
        )
      }
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      onPress={event => {
        if (width > 0)
          onSeek(
            Math.round(
              duration *
                Math.max(0, Math.min(1, event.nativeEvent.locationX / width)),
            ),
          );
      }}
      style={styles.seek}
    >
      <View
        pointerEvents="none"
        style={[styles.track, { backgroundColor: colors.surfaceElevated }]}
      >
        <View
          style={[
            styles.track,
            { width: `${progress * 100}%`, backgroundColor: colors.accent },
          ]}
        />
      </View>
    </Pressable>
  );
}

function useQueue(state?: PlaybackState) {
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [error, setError] = useState<string>();
  const [loadedRevision, setLoadedRevision] = useState<number>();
  const revision = state?.queueRevision;
  const size = state?.queueSize ?? 0;
  const session = useRef({ revision, offset: 0, pending: false });

  const more = useCallback(async () => {
    const current = session.current;
    if (
      revision === undefined ||
      current.revision !== revision ||
      current.offset >= size ||
      current.pending
    )
      return;
    current.pending = true;
    try {
      const page = await playback.getQueue(current.offset);
      if (session.current !== current || page.revision !== revision) return;
      current.offset += page.entries.length;
      setEntries(previous => [...previous, ...page.entries]);
      setLoadedRevision(revision);
      setError(undefined);
    } catch {
      if (session.current === current)
        setError('Unable to load the playback queue.');
    } finally {
      current.pending = false;
    }
  }, [revision, size]);

  useEffect(() => {
    session.current = { revision, offset: 0, pending: false };
    setEntries([]);
    setError(undefined);
    more();
    return () => {
      session.current = { revision: undefined, offset: 0, pending: false };
    };
  }, [more, revision]);

  return { entries: revision === loadedRevision ? entries : [], error, more };
}

const repeatLabels = ['Off', 'One', 'All'] as const;

export function PlaybackTest() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [sourceId, setSourceId] = useState<string>();
  const [choosingSource, setChoosingSource] = useState(false);
  const [selection, setSelection] = useState<MediaEntry>();
  const [marked, setMarked] = useState<MediaEntry[]>([]);
  const [kind, setKind] = useState<'audio' | 'video'>();
  const [showPlayer, setShowPlayer] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const library = useMediaLibrary();
  const { state, error } = usePlaybackState();
  const queue = useQueue(state);
  const source = library.snapshot.sources.find(item => item.id === sourceId);
  const playingSource = library.snapshot.sources.find(
    item => item.id === state?.current?.sourceId,
  );
  const page = useCatalogPage(
    { source: sourceId, kind },
    library.revision,
    !library.loading && (!sourceId || (!!source && canScan(source))),
  );
  const wide = width >= 960;

  async function run(action: () => Promise<boolean>) {
    setActionError(undefined);
    try {
      if (!(await action()))
        setActionError('That playback action is unavailable right now.');
    } catch (failure) {
      setActionError(
        failure instanceof Error
          ? failure.message
          : 'Unable to control playback.',
      );
    }
  }

  function chooseSource(id?: string) {
    setSourceId(id);
    setSelection(undefined);
    setChoosingSource(false);
  }

  function toggleMarked(entry: MediaEntry) {
    setMarked(previous =>
      previous.some(
        item => item.id === entry.id && item.sourceId === entry.sourceId,
      )
        ? previous.filter(
            item => item.id !== entry.id || item.sourceId !== entry.sourceId,
          )
        : [...previous, entry],
    );
  }

  return (
    <View style={styles.screen}>
      {!wide && (
        <SettingsAction
          label={showPlayer ? 'Show media' : 'Show playback'}
          onPress={() => setShowPlayer(value => !value)}
        />
      )}
      <View style={styles.columns}>
        {(wide || !showPlayer) && (
          <View
            style={[
              styles.column,
              wide && styles.catalog,
              { borderColor: colors.border },
            ]}
          >
            <AppText variant="heading">Media</AppText>
            <View style={styles.row}>
              <AppText muted style={styles.sourceName} numberOfLines={2}>
                {source
                  ? `${source.name} · ${sourceStatus(source)}`
                  : library.loading
                  ? 'Checking storage…'
                  : sourceId
                  ? 'Selected storage is unavailable'
                  : 'All accessible sources'}
              </AppText>
              <SettingsAction
                label={choosingSource ? 'Back to media' : 'Choose source'}
                onPress={() => setChoosingSource(value => !value)}
              />
            </View>
            {choosingSource ? (
              <ScrollView contentContainerStyle={styles.sourceList}>
                <SettingsAction
                  label="All sources"
                  onPress={() => chooseSource()}
                />
                {library.snapshot.sources.map(item => (
                  <View key={item.id} style={styles.row}>
                    <SettingsAction
                      label={item.name}
                      onPress={() => chooseSource(item.id)}
                    />
                    <AppText style={styles.sourceName} muted>
                      {sourceStatus(item)}
                    </AppText>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <>
                <View style={styles.actions}>
                  <SettingsAction
                    label={
                      kind === undefined
                        ? 'Show audio'
                        : kind === 'audio'
                        ? 'Show video'
                        : 'Show all media'
                    }
                    onPress={() =>
                      setKind(
                        kind === undefined
                          ? 'audio'
                          : kind === 'audio'
                          ? 'video'
                          : undefined,
                      )
                    }
                  />
                  <SettingsAction
                    label="Play selected"
                    disabled={!selection}
                    onPress={() =>
                      selection &&
                      run(() => playback.playEntry(playbackRef(selection)))
                    }
                  />
                  <SettingsAction
                    label={`Play marked queue (${marked.length})`}
                    disabled={marked.length < 2}
                    onPress={() =>
                      run(() => playback.playQueue(marked.map(playbackRef)))
                    }
                  />
                </View>
                {!!selection && (
                  <View style={styles.actions}>
                    <SettingsAction
                      label="Append selected"
                      onPress={() =>
                        run(() => playback.append([playbackRef(selection)]))
                      }
                    />
                    <SettingsAction
                      label="Insert selected next"
                      onPress={() =>
                        run(() => playback.insertNext([playbackRef(selection)]))
                      }
                    />
                  </View>
                )}
                {(library.error || page.error) && (
                  <AppText accessibilityRole="alert">
                    {library.error ?? page.error}
                  </AppText>
                )}
                <FlatList
                  data={page.rows}
                  keyExtractor={item =>
                    item.type === 'media' ? item.media.id : item.folder.id
                  }
                  onEndReached={page.loadMore}
                  ListEmptyComponent={
                    <AppText muted>
                      {page.loading || library.loading
                        ? 'Loading media…'
                        : 'Scan an accessible source in Media Library Test to add candidates.'}
                    </AppText>
                  }
                  renderItem={({ item }) => {
                    if (item.type !== 'media') return null;
                    const entry = item.media;
                    const selected =
                      entry.id === selection?.id &&
                      entry.sourceId === selection.sourceId;
                    const checked = marked.some(
                      row =>
                        row.id === entry.id && row.sourceId === entry.sourceId,
                    );
                    return (
                      <View style={styles.row}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          style={[
                            styles.mediaRow,
                            selected && {
                              backgroundColor: colors.surfaceElevated,
                            },
                          ]}
                          onPress={() => setSelection(entry)}
                        >
                          <AppText
                            numberOfLines={1}
                            style={
                              selected ? { color: colors.accent } : undefined
                            }
                          >
                            {mediaTitle(entry)}
                          </AppText>
                          <AppText muted variant="label">
                            {entry.kind === 'video'
                              ? 'Video · audio candidate'
                              : 'Audio'}
                          </AppText>
                        </Pressable>
                        <SettingsAction
                          label={checked ? 'Unmark' : 'Mark'}
                          onPress={() => toggleMarked(entry)}
                        />
                      </View>
                    );
                  }}
                />
              </>
            )}
          </View>
        )}
        {(wide || showPlayer) && (
          <View style={styles.column}>
            <AppText variant="heading">Playback</AppText>
            {error && <AppText accessibilityRole="alert">{error}</AppText>}
            {actionError && (
              <AppText accessibilityRole="alert">{actionError}</AppText>
            )}
            {state ? (
              <FlatList
                data={queue.entries}
                keyExtractor={entry => entry.entryId}
                onEndReached={queue.more}
                ListHeaderComponent={
                  <View style={styles.header}>
                    <AppText numberOfLines={1}>
                      {state.current?.title ?? 'No file selected'}
                    </AppText>
                    {(state.current?.artist || state.current?.album) && (
                      <AppText muted numberOfLines={1}>
                        {[state.current.artist, state.current.album]
                          .filter(Boolean)
                          .join(' · ')}
                      </AppText>
                    )}
                    <AppText muted accessibilityLiveRegion="polite">
                      {state.status === 'sourceUnavailable'
                        ? 'Source unavailable'
                        : state.status}{' '}
                      · Audio only · Video{' '}
                      {state.videoDisabled ? 'disabled' : 'enabled'}
                    </AppText>
                    <AppText muted>
                      {state.audioSelected
                        ? 'Audio track selected'
                        : state.hasAudio === false
                        ? 'No audio track'
                        : 'No audio track selected'}
                      {playingSource
                        ? ` · ${playingSource.name} · ${sourceStatus(
                            playingSource,
                          )}`
                        : ''}
                    </AppText>
                    {state.error && (
                      <AppText accessibilityRole="alert">
                        {state.error.message}
                      </AppText>
                    )}
                    {state.restoredAt !== undefined && (
                      <AppText muted>
                        Restored checkpoint{' '}
                        {new Date(state.restoredAt).toLocaleTimeString()}
                      </AppText>
                    )}
                    <View style={styles.row}>
                      <AppText accessibilityLabel="Playback position">
                        {clock(state.position)} / {clock(state.duration)}
                      </AppText>
                      <SeekBar
                        state={state}
                        onSeek={position => run(() => playback.seek(position))}
                      />
                    </View>
                    <View style={styles.actions}>
                      <SettingsAction
                        label="Previous"
                        disabled={!state.hasPrevious}
                        onPress={() => run(playback.previous)}
                      />
                      <SettingsAction
                        label={state.togglePauses ? 'Pause' : 'Play'}
                        disabled={!state.current}
                        onPress={() => run(playback.toggle)}
                      />
                      <SettingsAction
                        label="Stop"
                        disabled={!state.current}
                        onPress={() => run(playback.stop)}
                      />
                      <SettingsAction
                        label="Next"
                        disabled={!state.hasNext}
                        onPress={() => run(playback.next)}
                      />
                    </View>
                    <View style={styles.actions}>
                      <SettingsAction
                        label={`Shuffle ${state.shuffle ? 'on' : 'off'}`}
                        onPress={() =>
                          run(() => playback.setShuffle(!state.shuffle))
                        }
                      />
                      <SettingsAction
                        label={`Repeat ${repeatLabels[state.repeat]}`}
                        onPress={() =>
                          run(() =>
                            playback.setRepeat(
                              state.repeat === 2
                                ? 0
                                : state.repeat === 0
                                ? 1
                                : 2,
                            ),
                          )
                        }
                      />
                      <SettingsAction
                        label="Clear queue"
                        disabled={state.queueSize === 0}
                        onPress={() => run(playback.clear)}
                      />
                    </View>
                    <AppText muted>
                      Queue{' '}
                      {state.index < 0
                        ? 'empty'
                        : `${state.index + 1} of ${state.queueSize}`}
                    </AppText>
                    {queue.error && (
                      <AppText accessibilityRole="alert">{queue.error}</AppText>
                    )}
                  </View>
                }
                renderItem={({ item }) => (
                  <View style={styles.row}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: state.current?.entryId === item.entryId,
                      }}
                      style={styles.mediaRow}
                      onPress={() => run(() => playback.select(item.entryId))}
                    >
                      <AppText
                        numberOfLines={1}
                        style={
                          state.current?.entryId === item.entryId
                            ? { color: colors.accent }
                            : undefined
                        }
                      >
                        {item.title ?? 'Unavailable item'}
                      </AppText>
                      <AppText muted variant="label">
                        {item.kind ?? 'Unknown type'}
                      </AppText>
                    </Pressable>
                    <SettingsAction
                      label="Remove"
                      onPress={() => run(() => playback.remove(item.entryId))}
                    />
                  </View>
                )}
              />
            ) : !error ? (
              <AppText muted>Connecting to playback…</AppText>
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: spacing.xs },
  columns: { flex: 1, flexDirection: 'row', gap: spacing.md },
  column: { flex: 1, gap: spacing.xs },
  catalog: {
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingRight: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.xs,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  sourceName: { flex: 1 },
  sourceList: { gap: spacing.xs, paddingVertical: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  mediaRow: {
    flex: 1,
    minHeight: touchTarget.comfortable,
    justifyContent: 'center',
    borderRadius: radius.sm,
    padding: spacing.xs,
  },
  header: { gap: spacing.xs, paddingBottom: spacing.xs },
  seek: {
    flex: 1,
    minHeight: touchTarget.comfortable,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  track: { height: 8, borderRadius: radius.sm, overflow: 'hidden' },
});
