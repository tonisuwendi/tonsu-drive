import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { SettingsAction } from '../settings/SettingsControls';
import {
  mediaTitle,
  sourceStatus,
  type MediaEntry,
} from '../media-library/mediaLibrary';
import { useCatalogPage } from '../media-library/useCatalogPage';
import { useMediaLibrary } from '../media-library/useMediaLibrary';
import {
  playback,
  playbackRef,
  type PlaybackMode,
  type PlaybackState,
} from './playback';
import { usePlaybackState } from './usePlaybackState';
import { VideoSurfaceView } from './VideoSurfaceView';

function formatClock(ms?: number) {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return '—';
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function VideoSeekBar({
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
      testID="video-test-seekbar"
      accessibilityRole="adjustable"
      accessibilityLabel="Video seek position"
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
        if (width > 0 && duration > 0) {
          onSeek(
            Math.round(
              duration *
                Math.max(0, Math.min(1, event.nativeEvent.locationX / width)),
            ),
          );
        }
      }}
      style={styles.seekTouch}
    >
      <View
        pointerEvents="none"
        style={[styles.seekTrack, { backgroundColor: colors.surfaceElevated }]}
      >
        <View
          style={[
            styles.seekTrack,
            { width: `${progress * 100}%`, backgroundColor: colors.accent },
          ]}
        />
      </View>
    </Pressable>
  );
}

/**
 * Debug-only diagnostic screen for M6.1 shared video playback foundation.
 * Accessible from Settings -> System -> Video Playback Test in __DEV__ Android builds only.
 */
export function VideoPlaybackTest() {
  const { colors } = useTheme();
  const library = useMediaLibrary();
  const { state, error: connectionError } = usePlaybackState();
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);

  const sources = library.snapshot.sources;
  const activeSource = sourceId
    ? sources.find(s => s.id === sourceId)
    : undefined;
  const media = useCatalogPage(
    {
      source: activeSource?.id,
      kind: includeAudio ? undefined : 'video',
      search: '',
      sort: 'name',
    },
    library.revision,
    !library.loading,
  );
  const items = useMemo(
    () =>
      media.rows
        .filter(
          (row): row is { type: 'media'; media: MediaEntry } =>
            row.type === 'media',
        )
        .map(row => row.media),
    [media.rows],
  );

  // Pause video presentation cleanly when backgrounding or leaving the diagnostic screen;
  // leave audio-only playback untouched so explicit Listen as Audio keeps playing.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next !== 'active') {
        playback.suspendVideo().catch(() => {});
      }
    });
    return () => {
      sub.remove();
      playback.suspendVideo().catch(() => {});
    };
  }, []);

  const run = useCallback(
    async (task: () => Promise<boolean>, failMessage?: string) => {
      setBusy(true);
      setNotice(undefined);
      try {
        const accepted = await task();
        if (!accepted && failMessage) {
          setNotice(failMessage);
        }
      } catch (err) {
        setNotice(
          err instanceof Error ? err.message : 'Playback command failed.',
        );
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const playFromList = useCallback(
    (entry: MediaEntry) => {
      const refs = items.map(playbackRef);
      const startIndex = Math.max(
        0,
        items.findIndex(
          item => item.id === entry.id && item.sourceId === entry.sourceId,
        ),
      );
      const mode: PlaybackMode = entry.kind === 'video' ? 'video' : 'audioOnly';
      run(
        () => playback.playQueue(refs, startIndex, mode),
        'Unable to start playback for the selected file.',
      );
    },
    [items, run],
  );

  const switchMode = useCallback(
    (target: PlaybackMode) => {
      const failMessage =
        target === 'audioOnly'
          ? 'Listen as Audio is unavailable: this video has no playable audio track.'
          : 'Watch Video is unavailable for the current item.';
      run(() => playback.setMode(target), failMessage);
    },
    [run],
  );

  const current = state?.current;
  const isVideoMode = state?.mode === 'video';
  const canListenAsAudio = state?.canListenAsAudio !== false;
  const canWatchVideo = state?.canWatchVideo === true;
  const statusError = notice ?? connectionError ?? state?.error?.message;

  return (
    <View testID="video-playback-test" style={styles.root}>
      {/* Left column: Storage sources + local video list */}
      <View
        style={[
          styles.leftPane,
          { backgroundColor: colors.surface, borderColor: colors.glassBorder },
        ]}
      >
        <View style={styles.paneHeader}>
          <AppText variant="label">Local Media</AppText>
          <SettingsAction
            label={includeAudio ? 'Videos + Audio' : 'Videos Only'}
            onPress={() => setIncludeAudio(v => !v)}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sourcesRow}
          style={styles.sourcesScroll}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => setSourceId(null)}
            style={[
              styles.sourceChip,
              {
                backgroundColor:
                  sourceId === null ? colors.accent : colors.surfaceElevated,
              },
            ]}
          >
            <AppText
              variant="caption"
              style={{
                color:
                  sourceId === null
                    ? colors.accentContrast
                    : colors.textPrimary,
              }}
            >
              All Sources
            </AppText>
          </Pressable>
          {sources.map(src => {
            const selected = src.id === sourceId;
            return (
              <Pressable
                key={src.id}
                accessibilityRole="button"
                onPress={() => setSourceId(src.id)}
                style={[
                  styles.sourceChip,
                  {
                    backgroundColor: selected
                      ? colors.accent
                      : colors.surfaceElevated,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  numberOfLines={1}
                  style={{
                    color: selected
                      ? colors.accentContrast
                      : colors.textPrimary,
                  }}
                >
                  {src.name} ({sourceStatus(src)})
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <FlatList
          data={items}
          keyExtractor={item => `${item.sourceId}:${item.id}`}
          onEndReached={media.loadMore}
          onEndReachedThreshold={0.4}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyList}>
              <AppText variant="caption" muted>
                {media.loading
                  ? 'Loading local videos…'
                  : 'No local videos found. Scan a source in Media Library Test.'}
              </AppText>
            </View>
          }
          renderItem={({ item }) => {
            const active =
              current?.mediaId === item.id &&
              current?.sourceId === item.sourceId;
            return (
              <Pressable
                testID={`video-test-item-${item.id}`}
                accessibilityRole="button"
                onPress={() => playFromList(item)}
                style={[
                  styles.itemRow,
                  active
                    ? { backgroundColor: colors.surfaceElevated }
                    : styles.transparentBg,
                  {
                    borderColor: active ? colors.accent : colors.glassBorder,
                  },
                ]}
              >
                <View style={styles.itemCopy}>
                  <AppText
                    variant="label"
                    numberOfLines={1}
                    style={{
                      color: active ? colors.accent : colors.textPrimary,
                    }}
                  >
                    {mediaTitle(item)}
                  </AppText>
                  <AppText variant="caption" muted numberOfLines={1}>
                    {item.kind.toUpperCase()} ·{' '}
                    {formatClock(item.duration ?? undefined)}
                  </AppText>
                </View>
              </Pressable>
            );
          }}
        />
      </View>

      {/* Right column: Native video surface + transport + mode toggle + diagnostics */}
      <ScrollView
        style={styles.rightPane}
        contentContainerStyle={styles.rightContent}
      >
        <View style={[styles.surfaceBox, { borderColor: colors.glassBorder }]}>
          <VideoSurfaceView
            testID="video-test-surface"
            active
            style={StyleSheet.absoluteFill}
          />
          {!isVideoMode && (
            <View
              pointerEvents="none"
              style={[styles.audioOverlay, { backgroundColor: colors.surface }]}
            >
              <AppText variant="label">
                {current ? 'Audio-only mode' : 'No video selected'}
              </AppText>
              <AppText variant="caption" muted>
                {current
                  ? 'Video decoding and surface rendering are disabled.'
                  : 'Select a local video from the list to begin.'}
              </AppText>
            </View>
          )}
        </View>

        <View style={styles.metaRow}>
          <AppText variant="heading" numberOfLines={1} style={styles.title}>
            {current?.title ?? 'No active media'}
          </AppText>
          <AppText variant="caption" muted>
            {formatClock(state?.position)} / {formatClock(state?.duration)}
          </AppText>
        </View>

        {state && (
          <VideoSeekBar
            state={state}
            onSeek={pos => run(() => playback.seek(pos))}
          />
        )}

        <View style={styles.controlsRow}>
          <SettingsAction
            label="Prev"
            disabled={busy || !state?.hasPrevious}
            onPress={() => run(() => playback.previous())}
          />
          <SettingsAction
            label={state?.togglePauses ? 'Pause' : 'Play'}
            disabled={busy || !current}
            onPress={() =>
              run(
                () => playback.toggle(),
                'Playback unavailable — check surface readiness or source.',
              )
            }
          />
          <SettingsAction
            label="Next"
            disabled={busy || !state?.hasNext}
            onPress={() => run(() => playback.next())}
          />
          <SettingsAction
            label={isVideoMode ? 'Listen as Audio' : 'Watch Video'}
            disabled={
              busy ||
              !current ||
              (isVideoMode ? !canListenAsAudio : !canWatchVideo)
            }
            onPress={() => switchMode(isVideoMode ? 'audioOnly' : 'video')}
          />
        </View>

        {isVideoMode && !canListenAsAudio && current && (
          <AppText variant="caption" muted>
            Listen as Audio unavailable (no playable audio track detected).
          </AppText>
        )}

        {statusError && (
          <AppText
            testID="video-test-error"
            variant="caption"
            accessibilityRole="alert"
            style={{ color: colors.accent }}
          >
            {statusError}
          </AppText>
        )}

        {/* Compact Diagnostic Readout */}
        <View
          testID="video-test-diagnostics"
          style={[
            styles.diagBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.glassBorder,
            },
          ]}
        >
          <AppText variant="caption" muted>
            Status: {state?.status ?? 'disconnected'} · Mode:{' '}
            {state?.mode ?? '—'} (req: {state?.requestedMode ?? '—'}) · Surface:{' '}
            {state?.surfaceReady ? 'ready' : 'not ready'}
          </AppText>
          <AppText variant="caption" muted>
            Audio: {state?.audioSelected ? 'selected' : 'off'} (avail:{' '}
            {state?.hasAudio === undefined ? '?' : String(state.hasAudio)}) ·
            Video: {state?.videoSelected ? 'selected' : 'off'} (avail:{' '}
            {state?.hasVideo === undefined ? '?' : String(state.hasVideo)})
            {state?.videoWidth && state?.videoHeight
              ? ` · ${state.videoWidth}×${state.videoHeight}`
              : ''}
          </AppText>
          <AppText variant="caption" muted numberOfLines={1}>
            Queue:{' '}
            {current
              ? `${(state?.index ?? 0) + 1}/${state?.queueSize ?? 0} · entry ${
                  current.entryId
                }`
              : 'empty'}
            {state?.error ? ` · Error: ${state.error.code}` : ''}
          </AppText>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  leftPane: {
    width: '38%',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  paneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  sourcesScroll: {
    flexGrow: 0,
  },
  sourcesRow: {
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.xs,
  },
  sourceChip: {
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    justifyContent: 'center',
  },
  listContent: {
    padding: spacing.sm,
    gap: spacing.xs,
  },
  emptyList: {
    padding: spacing.md,
  },
  itemRow: {
    minHeight: touchTarget.minimum,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    justifyContent: 'center',
  },
  transparentBg: {
    backgroundColor: 'transparent',
  },
  itemCopy: {
    gap: 2,
  },
  rightPane: {
    flex: 1,
  },
  rightContent: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  surfaceBox: {
    width: '100%',
    height: 250,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  audioOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    padding: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    fontSize: 18,
    lineHeight: 23,
  },
  seekTouch: {
    height: 36,
    justifyContent: 'center',
  },
  seekTrack: {
    height: 6,
    borderRadius: 3,
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  diagBox: {
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.sm,
    gap: 3,
  },
});
