import { useState } from 'react';
import { AppText } from '../../components/ui/AppText';
import { discoverApps, launcher } from '../dock/applications';
import type { ExternalInstalledApp } from '../dock/model';
import { Options, SettingsAction, SettingsRow } from './SettingsControls';

const feedback = {
  requested:
    'Launch requested. Android may ignore adjacency or open an app full screen. Check the visible apps and system divider.',
  'first-requested':
    'Android accepted the first request and rejected the adjacent launch.',
  unavailable:
    'The launch is unavailable. Check that both selected apps are still enabled.',
  'requires-12l':
    'This full-screen launch probe requires Android 12L or newer.',
  'video-blocked': 'Video apps require verified parking.',
};

export function AppPairProbe() {
  const [apps, setApps] = useState<ExternalInstalledApp[]>();
  const [first, setFirst] = useState('');
  const [adjacent, setAdjacent] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function open() {
    setBusy(true);
    setMessage('');
    try {
      const installed = (await discoverApps()).filter(
        (app): app is ExternalInstalledApp =>
          app.kind === 'app' && !app.videoRestricted,
      );
      setApps(installed);
      setFirst(
        installed.find(
          app => app.packageName === 'com.google.android.apps.maps',
        )?.componentName ?? '',
      );
      setAdjacent(
        installed.find(
          app => app.packageName === 'com.google.android.apps.youtube.music',
        )?.componentName ?? '',
      );
    } catch {
      setMessage('Unable to read installed applications.');
    } finally {
      setBusy(false);
    }
  }

  async function run(firstComponent: string | null) {
    setBusy(true);
    setMessage('');
    try {
      const result = await launcher?.testAppPair?.(firstComponent, adjacent);
      setMessage(feedback[result ?? 'unavailable']);
    } catch {
      setMessage(feedback.unavailable);
    } finally {
      setBusy(false);
    }
  }

  if (!launcher?.testAppPair) return null;
  const choices =
    apps?.map(app => ({
      value: app.componentName,
      label: app.label,
    })) ?? [];
  const firstPackage = apps?.find(
    app => app.componentName === first,
  )?.packageName;
  const adjacentPackage = apps?.find(
    app => app.componentName === adjacent,
  )?.packageName;

  return (
    <>
      <SettingsRow title="Development">
        <SettingsAction
          label={apps ? 'Close App Pair Test' : 'Test App Pair'}
          disabled={busy}
          onPress={() => {
            if (apps) {
              setApps(undefined);
              setMessage('');
            } else {
              open();
            }
          }}
        />
      </SettingsRow>
      {apps && (
        <>
          <Options
            label="First app"
            options={choices}
            value={first}
            onChange={setFirst}
          />
          <Options
            label="Adjacent app"
            options={choices}
            value={adjacent}
            onChange={setAdjacent}
          />
          <SettingsRow title="Split-screen probe">
            <SettingsAction
              label="Request pair"
              disabled={
                busy || !first || !adjacent || firstPackage === adjacentPackage
              }
              onPress={() => run(first)}
            />
            <SettingsAction
              label="Request adjacent only"
              disabled={busy || !adjacent}
              onPress={() => run(null)}
            />
          </SettingsRow>
          {apps.length < 2 && (
            <AppText>Install two eligible apps to test a pair.</AppText>
          )}
        </>
      )}
      {!!message && <AppText accessibilityRole="alert">{message}</AppText>}
    </>
  );
}
