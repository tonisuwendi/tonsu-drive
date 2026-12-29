import { useState } from 'react';
import { AppText } from '../../components/ui/AppText';
import { launchAppPair } from '../app-pairs/appPairs';
import { discoverApps, launcher } from '../dock/applications';
import { appKey, type InstalledApp } from '../dock/model';
import { Options, SettingsAction, SettingsRow } from './SettingsControls';

const feedback = {
  requested:
    'Launch requested. Android may ignore adjacency or open an app full screen. Check the visible apps and system divider.',
  'first-requested':
    'Android accepted the first request and rejected the adjacent launch.',
  unavailable:
    'The launch is unavailable. Check that both selected apps are still enabled.',
  'requires-12l': 'Launching a pair requires Android 12L or newer.',
  duplicate: 'Select two different applications.',
  'video-blocked': 'Video apps are blocked from App Pair launching.',
};

export function AppPairProbe() {
  const [apps, setApps] = useState<InstalledApp[]>();
  const [first, setFirst] = useState('');
  const [adjacent, setAdjacent] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function open() {
    setBusy(true);
    setMessage('');
    try {
      const installed = (await discoverApps()).filter(app =>
        app.kind === 'app' ? !app.videoRestricted : app.id === 'tonsu-music',
      );
      setApps(installed);
      const external = installed.filter(app => app.kind === 'app');
      setFirst(
        external.find(app => app.packageName === 'com.google.android.apps.maps')
          ?.componentName ?? '',
      );
      setAdjacent(
        external.find(
          app => app.packageName === 'com.google.android.apps.youtube.music',
        )?.componentName ?? '',
      );
    } catch {
      setMessage('Unable to read installed applications.');
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    const firstApp = apps?.find(app => appKey(app) === first);
    const secondApp = apps?.find(app => appKey(app) === adjacent);
    if (!firstApp || !secondApp) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await launchAppPair(firstApp, secondApp);
      setMessage(feedback[result]);
    } catch {
      setMessage(feedback.unavailable);
    } finally {
      setBusy(false);
    }
  }

  if (!launcher?.launchAppPair) return null;
  const choices =
    apps?.map(app => ({
      value: appKey(app),
      label: app.label,
    })) ?? [];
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
              disabled={busy || !first || !adjacent}
              onPress={run}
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
