import { useEffect, useState } from 'react';
import { Alert, DeviceEventEmitter, FlatList, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { spacing } from '../../design-system/tokens';
import { SettingsAction, SettingsGroup, SettingsRow } from './SettingsControls';
import {
  lifecycleDiagnostics,
  type LifecycleEvent,
  type LifecycleSnapshot,
} from './lifecycleDiagnostics';

const guidance =
  'Wake candidates describe Android suspend and wake observations. They cannot confirm an ACC transition.';
const duration = (ms: number | null) =>
  ms === null ? 'Unavailable' : `${ms} ms`;
const boot = (count: number | null) => count?.toString() ?? 'Unavailable';
const interactive = (value: boolean | null) =>
  value === null ? 'Unavailable' : value ? 'Interactive' : 'Non-interactive';
const timestamp = (ms: number) => new Date(ms).toISOString();

function summaryRows({
  current,
  pid,
  processStartedAt,
  events,
}: LifecycleSnapshot) {
  const currentEvents = events.filter(
    event => event.session === current.session,
  );
  const candidates = currentEvents.filter(
    event => event.wake?.result === 'Candidate',
  );
  const screen = [...currentEvents]
    .reverse()
    .find(event => event.name === 'SCREEN_ON' || event.name === 'SCREEN_OFF');
  return [
    ['Process session', current.session],
    ['Process ID', String(pid)],
    ['Process initialized (UTC)', timestamp(processStartedAt)],
    ['OS boot count', boot(current.bootCount)],
    ['Retained wake candidates this session', String(candidates.length)],
    ['Android interactive state', interactive(current.interactive)],
    [
      'Latest screen broadcast this session',
      screen ? `${screen.name} · ${timestamp(screen.wallMs)}` : 'Unavailable',
    ],
    ['Snapshot time (UTC)', timestamp(current.wallMs)],
    ['Elapsed since boot', duration(current.elapsedMs)],
    ['Uptime since boot', duration(current.uptimeMs)],
    ['Elapsed since last event', duration(current.intervalElapsedMs)],
    [
      'Estimated suspend since last event',
      duration(current.intervalSuspendedMs),
    ],
  ];
}

function eventDetail(event: LifecycleEvent) {
  const wake = event.wake;
  return [
    timestamp(event.wallMs),
    `Session ${event.session} · Boot ${boot(event.bootCount)} · ${interactive(
      event.interactive,
    )}`,
    `Elapsed ${duration(event.elapsedMs)} · Uptime ${duration(event.uptimeMs)}`,
    `Interval ${duration(
      event.intervalElapsedMs,
    )} · Estimated suspend ${duration(event.intervalSuspendedMs)}`,
    ...(wake
      ? [
          `Wake ${wake.result.toLowerCase()} · ${wake.reason}${
            wake.suspendedMs === null
              ? ''
              : ` · Gap estimate ${duration(wake.suspendedMs)}`
          }`,
        ]
      : []),
  ].join('\n');
}

export function LifecycleDiagnosticsScreen() {
  const [data, setData] = useState<LifecycleSnapshot>();
  const [readError, setReadError] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const native = lifecycleDiagnostics;

  useEffect(() => {
    if (!native) return;
    let active = true;
    let request = 0;
    const refresh = async () => {
      const id = ++request;
      try {
        const next = JSON.parse(
          await native.getSnapshot(),
        ) as LifecycleSnapshot;
        if (active && id === request) {
          setData(next);
          setReadError(false);
        }
      } catch {
        if (active && id === request) setReadError(true);
      }
    };
    const subscription = DeviceEventEmitter.addListener(
      'TonsuLifecycleChanged',
      refresh,
    );
    refresh();
    return () => {
      active = false;
      subscription.remove();
    };
  }, [native, refreshKey]);

  if (!native) return <AppText>Lifecycle diagnostics are unavailable.</AppText>;

  const copy = async () => {
    setBusy(true);
    try {
      const latest = JSON.parse(
        await native.getSnapshot(),
      ) as LifecycleSnapshot;
      await native.copySummary(
        [
          'Tonsu Drive Lifecycle Diagnostics',
          guidance,
          ...summaryRows(latest).map(([name, value]) => `${name}: ${value}`),
          ...(latest.storageError ? ['History storage is unavailable.'] : []),
          '',
          `Recent lifecycle events (${latest.events.length}/${latest.limit}, oldest first)`,
          ...latest.events.map(
            event =>
              [event.name, event.detail, eventDetail(event)]
                .filter(Boolean)
                .join(' · ') + '\n',
          ),
        ].join('\n'),
      );
      setFeedback('Summary copied');
    } catch {
      setFeedback('Unable to copy summary.');
    } finally {
      setBusy(false);
      setRefreshKey(key => key + 1);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      await native.clearHistory();
      setFeedback('History cleared');
    } catch {
      setFeedback('Unable to save cleared history.');
    } finally {
      setBusy(false);
      setRefreshKey(key => key + 1);
    }
  };

  const header = (
    <View>
      <AppText>{guidance}</AppText>
      {readError && (
        <AppText accessibilityRole="alert">
          Unable to read lifecycle diagnostics.
        </AppText>
      )}
      {data?.storageError && (
        <AppText accessibilityRole="alert">
          History storage is unavailable.
        </AppText>
      )}
      <SettingsGroup>
        <SettingsRow title="Lifecycle history">
          <SettingsAction
            label="Copy Summary"
            onPress={copy}
            disabled={!data || busy}
          />
          <SettingsAction
            label="Clear History"
            disabled={!data || busy}
            onPress={() =>
              Alert.alert(
                'Clear lifecycle history?',
                'Saved lifecycle events will be deleted.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear History',
                    style: 'destructive',
                    onPress: clear,
                  },
                ],
              )
            }
          />
        </SettingsRow>
        {feedback !== '' && (
          <AppText accessibilityLiveRegion="polite">{feedback}</AppText>
        )}
      </SettingsGroup>
      {data && (
        <SettingsGroup>
          {summaryRows(data).map(([name, value]) => (
            <SettingsRow key={name} title={name} detail={value} />
          ))}
        </SettingsGroup>
      )}
      <SettingsRow
        title="Recent lifecycle events"
        detail={
          data
            ? `${data.events.length}/${data.limit} events, oldest first`
            : 'Reading history'
        }
      />
    </View>
  );
  return (
    <FlatList
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
      data={data?.events}
      keyExtractor={(event, index) => `${event.session}-${index}`}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <SettingsRow
          title={[item.name, item.detail].filter(Boolean).join(' · ')}
          detail={eventDetail(item)}
        />
      )}
    />
  );
}
