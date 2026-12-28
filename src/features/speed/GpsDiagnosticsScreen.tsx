import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { spacing } from '../../design-system/tokens';
import { useLauncherPreferences } from '../settings/LauncherPreferencesProvider';
import {
  SettingsAction,
  SettingsGroup,
  SettingsRow,
} from '../settings/SettingsControls';
import type { SceneState } from '../dashboard/state/sceneMachine';
import type { MotionPolicy } from './motionPolicy';
import { gpsSpeed, type GpsDiagnostics } from './gpsSpeed';

type Evidence = ReturnType<MotionPolicy['update']> | null;
const available = (value: number | null, unit: string) =>
  value === null || !Number.isFinite(value)
    ? 'Unavailable'
    : `${value.toFixed(1)} ${unit}`;

export function GpsDiagnosticsScreen({
  scene,
  motionEvidence,
}: {
  scene: SceneState;
  motionEvidence: Evidence;
}) {
  const { preferences } = useLauncherPreferences();
  const [data, setData] = useState<GpsDiagnostics | null>(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const next = await gpsSpeed?.getDiagnostics();
        if (active && next) {
          setData(JSON.parse(next) as GpsDiagnostics);
          setError(false);
        }
      } catch {
        if (active) setError(true);
      }
    };
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const evidence = motionEvidence?.motion ?? 'unknown';
  const evidenceState =
    evidence === 'unknown'
      ? 'Unknown'
      : evidence === 'moving'
      ? motionEvidence?.confirmed
        ? 'Moving confirmed'
        : 'Moving, confirming'
      : motionEvidence?.timedOut
      ? 'Stationary delay reached'
      : 'Stationary, waiting';
  const sceneState =
    scene.phase === 'driving' ? `Driving (${scene.motion})` : scene.phase;
  const rows: [string, string][] = [
    ['Location permission', data?.permission ?? 'Checking'],
    ['Location provider', data?.provider ?? 'Checking'],
    [
      'Provider enabled',
      data ? (data.providerEnabled ? 'Yes' : 'No') : 'Checking',
    ],
    [
      'Receiving updates',
      data ? (data.receivingUpdates ? 'Yes' : 'No') : 'Checking',
    ],
    ['Update count', String(data?.updateCount ?? 0)],
    ['Last fix age', available(data?.lastFixAgeMs ?? null, 'ms')],
    ['Horizontal accuracy', available(data?.horizontalAccuracyM ?? null, 'm')],
    ['Has speed', data ? (data.hasSpeed ? 'Yes' : 'No') : 'Checking'],
    ['Raw speed', available(data?.rawSpeedMps ?? null, 'm/s')],
    ['Speed accuracy', available(data?.speedAccuracyMps ?? null, 'm/s')],
    ['Validated speed', available(data?.validatedKmh ?? null, 'km/h')],
    ['GPS validation status', data?.validationStatus ?? 'Checking'],
    ['Latest rejection reason', data?.rejectionReason ?? 'None'],
    ['Bearing present', data ? (data.hasBearing ? 'Yes' : 'No') : 'Checking'],
    ['Bearing accuracy', data?.bearingAccuracy ?? 'Checking'],
    ['Course validation', data?.courseValidation ?? 'Checking'],
    ['Altitude present', data ? (data.hasAltitude ? 'Yes' : 'No') : 'Checking'],
    ['Vertical accuracy', data?.verticalAccuracy ?? 'Checking'],
    ['Elevation validation', data?.elevationValidation ?? 'Checking'],
    ['Automatic driving', preferences.automaticDriving ? 'On' : 'Off'],
    ['Current scene', sceneState],
    ['Movement evidence', evidenceState],
  ];
  const copy = () => {
    gpsSpeed?.copyDiagnostics(
      [
        'Tonsu Drive GPS Diagnostics',
        ...rows.map(([name, value]) => `${name}: ${value}`),
      ].join('\n'),
    );
    setCopied(true);
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }}>
      {error && (
        <AppText accessibilityRole="alert">
          Unable to read GPS diagnostics.
        </AppText>
      )}
      <SettingsGroup>
        {rows.map(([name, value]) => (
          <SettingsRow key={name} title={name} detail={value} />
        ))}
      </SettingsGroup>
      <SettingsAction
        label={copied ? 'Summary copied' : 'Copy Summary'}
        onPress={copy}
        disabled={!data}
      />
    </ScrollView>
  );
}
