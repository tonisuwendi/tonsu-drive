import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  findNodeHandle,
  NativeModules,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing } from '../../design-system/tokens';
import { useVisualVisibility } from '../dashboard/hooks/useVisualVisibility';
import { getLibrarySnapshot } from '../media-library/mediaLibrary';
import { SettingsAction } from '../settings/SettingsControls';

type Sample = {
  uptimeMs: number;
  pssKiB?: number;
  cpuPercent: number;
  frameMeanMs?: number;
  frames?: number;
  deadlineMisses?: number;
  frameCallbacksDropped?: number;
  service: boolean;
  mediaKind?: string;
  mediaSource?: string;
  mode?: string;
  status?: string;
  players: number;
  session: boolean;
  surface?: boolean;
  videoEnabled?: boolean;
  videoSelected?: boolean;
  audioSelected?: boolean;
  queue?: number;
  eventsPerSecond: number;
  library?: {
    scanning: boolean;
    diskBytes: number;
    memoryEntries: number;
    hits: number;
    misses: number;
    pending: number;
  };
};

type Catalog = { audio: number; video: number; sources: number };
type Row = readonly [label: string, value: string];
const native = NativeModules.TonsuPerformance as
  | {
      start(id: number, tag: number): Promise<boolean>;
      sample(id: number): Promise<Sample | null>;
      stop(id: number): void;
      copySummary(text: string): void;
    }
  | undefined;
const windowMs = 60_000;
const intervalMs = 2_000;
const historySize = windowMs / intervalMs;
let nextSession = 0;

const metric = (value: number | undefined, unit = '', precision = 0) =>
  value === undefined ? 'Unavailable' : value.toFixed(precision) + unit;
const flag = (value: boolean | undefined, yes: string, no: string) =>
  value === undefined ? 'Unavailable' : value ? yes : no;

function uptime(ms?: number) {
  if (ms === undefined) return 'Unavailable';
  const seconds = Math.floor(ms / 1000);
  return [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
}

function History({
  title,
  value,
  samples,
  unit,
}: {
  title: string;
  value: string;
  samples: readonly (number | undefined)[];
  unit: string;
}) {
  const { colors } = useTheme();
  const hasSamples = samples.some(sample => sample !== undefined);
  const peak = Math.max(0, ...samples.map(sample => sample ?? 0));
  return (
    <View
      style={[
        styles.card,
        styles.history,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <AppText variant="label">{title}</AppText>
      <AppText variant="heading" style={{ color: colors.accent }}>
        {value}
      </AppText>
      <View
        style={[styles.chart, { backgroundColor: colors.surfaceElevated }]}
        accessibilityLabel={`${title} history over 60 seconds, peak ${
          hasSamples ? peak.toFixed(1) + ' ' + unit : 'unavailable'
        }`}
        accessible
      >
        {samples.map((sample, index) => (
          <View key={index} style={styles.barSlot}>
            {sample !== undefined && (
              <View
                style={[
                  styles.bar,
                  sample === 0 && styles.zeroBar,
                  {
                    height: `${Math.max(3, (sample / (peak || 1)) * 100)}%`,

                    backgroundColor: colors.accent,
                  },
                ]}
              />
            )}
          </View>
        ))}
      </View>
      <AppText variant="caption" muted>
        Last 60 seconds · peak{' '}
        {hasSamples ? peak.toFixed(1) + ' ' + unit : 'unavailable'}
      </AppText>
    </View>
  );
}

function DetailCard({ title, rows }: { title: string; rows: readonly Row[] }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        styles.detail,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <AppText variant="heading">{title}</AppText>
      {rows.map(([label, value]) => (
        <View style={styles.row} key={label}>
          <AppText variant="label" muted style={styles.rowLabel}>
            {label}
          </AppText>
          <AppText variant="label" style={styles.rowValue}>
            {value}
          </AppText>
        </View>
      ))}
    </View>
  );
}

function historySlots(history: Sample[], field: 'pssKiB' | 'cpuPercent') {
  const end = history.at(-1)?.uptimeMs ?? 0;
  const slots: (number | undefined)[] = Array(historySize).fill(undefined);
  for (const sample of history) {
    const slot =
      historySize - 1 - Math.floor((end - sample.uptimeMs) / intervalMs);
    const reading = sample[field];
    if (slot >= 0 && reading !== undefined) {
      slots[slot] = field === 'pssKiB' ? reading / 1024 : reading;
    }
  }
  return slots;
}

export function PerformanceScreen() {
  const { width } = useWindowDimensions();
  const visible = useVisualVisibility();
  const probe = useRef<ComponentRef<typeof View>>(null);
  const [monitoring, setMonitoring] = useState(false);
  const [reset, setReset] = useState(0);
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState<Sample[]>([]);
  const [catalog, setCatalog] = useState<Catalog>();

  useEffect(() => {
    if (!native || !monitoring || !visible) return;
    const module = native;
    const id = ++nextSession;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let nextCatalog = 0;
    const schedule = () => {
      timer = setTimeout(poll, intervalMs);
    };
    async function poll() {
      try {
        const sample = await module.sample(id);
        if (disposed) return;
        if (sample) {
          setHistory(previous =>
            [
              ...previous.filter(
                item => sample.uptimeMs - item.uptimeMs < windowMs,
              ),
              sample,
            ].slice(-historySize),
          );
          if (sample.uptimeMs >= nextCatalog) {
            nextCatalog = sample.uptimeMs + 10_000;
            getLibrarySnapshot()
              .then(({ counts, sources }) => {
                if (!disposed)
                  setCatalog({ ...counts, sources: sources.length });
              })
              .catch(() => {
                if (!disposed) setCatalog(undefined);
              });
          }
        }
      } catch {
        if (!disposed) setNotice('Unable to sample performance.');
      } finally {
        if (!disposed) schedule();
      }
    }

    const tag = findNodeHandle(probe.current);
    if (tag == null) return;
    module.start(id, tag).then(
      started => {
        if (disposed) return;
        if (started) schedule();
        else setNotice('Monitoring is unavailable for this window.');
      },
      () => {
        if (!disposed) setNotice('Unable to start monitoring.');
      },
    );

    return () => {
      disposed = true;
      clearTimeout(timer);
      module.stop(id);
    };
  }, [monitoring, reset, visible]);

  const sample = history.at(-1);
  const cache = sample?.library;
  const memory = metric(
    sample?.pssKiB === undefined ? undefined : sample.pssKiB / 1024,
    ' MiB',
    1,
  );
  const cpu = metric(sample?.cpuPercent, '%', 1);
  const overview: Row[] = [
    ['Process uptime', uptime(sample?.uptimeMs)],
    ['Mean window frame time', metric(sample?.frameMeanMs, ' ms', 1)],
    ['Window frames in sample', metric(sample?.frames)],
    ['Frame deadline misses', metric(sample?.deadlineMisses)],
    ['Dropped frame callbacks', metric(sample?.frameCallbacksDropped)],
  ];
  const engine: Row[] = [
    ['Playback service', flag(sample?.service, 'Running', 'Stopped')],
    ['Internal media source', sample?.mediaSource ?? 'Unavailable'],
    ['Internal media kind', sample?.mediaKind ?? 'Unavailable'],
    [
      'Playback mode',
      sample?.mode === 'audioOnly'
        ? 'Audio only'
        : sample?.mode === 'video'
        ? 'Video'
        : 'Unavailable',
    ],
    ['Playback state', sample?.status ?? 'Unavailable'],
    ['Internal players', metric(sample?.players)],
    ['Internal MediaSession', flag(sample?.session, 'Registered', 'Inactive')],
    ['Video surface', flag(sample?.surface, 'Attached', 'Detached')],
    [
      'Video track',
      sample?.videoEnabled === false
        ? 'Disabled'
        : flag(sample?.videoSelected, 'Selected', 'Unselected'),
    ],
    ['Audio track', flag(sample?.audioSelected, 'Selected', 'Unselected')],
    ['Queue entries', metric(sample?.queue)],
    ['Native playback events', metric(sample?.eventsPerSecond, ' / s', 2)],
  ];
  const library: Row[] = [
    ['Accessible indexed audio', metric(catalog?.audio)],
    ['Accessible indexed video', metric(catalog?.video)],
    ['Discovered storage sources', metric(catalog?.sources)],
    ['Source scan', flag(cache?.scanning, 'Running', 'Idle')],
    [
      'Thumbnail disk cache',
      metric(cache ? cache.diskBytes / 1024 / 1024 : undefined, ' MiB', 1),
    ],
    ['Artwork memory records', metric(cache?.memoryEntries)],
    [
      'Artwork cache hits / misses',
      cache ? `${cache.hits} / ${cache.misses}` : 'Unavailable',
    ],
    ['Native artwork jobs', metric(cache?.pending)],
  ];

  return (
    <View ref={probe} collapsable={false} style={styles.root}>
      <View style={styles.toolbar}>
        <SettingsAction
          label={monitoring ? 'Pause monitoring' : 'Start monitoring'}
          disabled={!native}
          onPress={() => {
            setNotice('');
            setMonitoring(current => !current);
          }}
        />
        <SettingsAction
          label="Reset samples"
          onPress={() => {
            setHistory([]);
            setCatalog(undefined);
            setNotice('');
            setReset(current => current + 1);
          }}
        />
        <SettingsAction
          label="Copy summary"
          disabled={!sample}
          onPress={() => {
            const rows: Row[] = [
              ['Process PSS', memory],
              ['Process CPU', cpu],
              ...overview,
              ...engine,
              ...library,
            ];
            native?.copySummary(
              [
                'Tonsu Drive · Performance Diagnostics',
                ...rows.map(([label, v]) => `${label} — ${v}`),
              ].join('\n'),
            );
            setNotice('Summary copied');
          }}
        />
        <AppText variant="caption" muted accessibilityLiveRegion="polite">
          {notice ||
            (monitoring ? 'Sampling every 2 seconds' : 'Monitoring paused')}
        </AppText>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.columns, width < 810 && styles.stacked]}>
          <History
            title="Process memory · PSS"
            value={memory}
            samples={historySlots(history, 'pssKiB')}
            unit="MiB"
          />
          <History
            title="Process CPU · one core = 100%"
            value={cpu}
            samples={historySlots(history, 'cpuPercent')}
            unit="%"
          />
        </View>
        <DetailCard title="Application and window" rows={overview} />
        <View style={[styles.columns, width < 1050 && styles.stacked]}>
          <DetailCard title="Media Engine" rows={engine} />
          <DetailCard title="Media Library" rows={library} />
        </View>
        <AppText variant="caption" muted>
          Frame timings cover this window’s rendered frames. JS FPS, decoded
          bitmap memory, and hardware decoder activity are unavailable.
        </AppText>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    paddingBottom: spacing.md,
  },
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  columns: { flexDirection: 'row', gap: spacing.md },
  stacked: { flexDirection: 'column' },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  history: { flex: 1 },
  detail: { flex: 1 },
  chart: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 42,
    gap: 2,
    padding: spacing.xxs,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  barSlot: { flex: 1, justifyContent: 'flex-end' },
  zeroBar: { opacity: 0.32 },
  bar: { borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowLabel: { flex: 1 },
  rowValue: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
