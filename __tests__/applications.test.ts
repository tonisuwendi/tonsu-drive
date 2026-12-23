jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: { LauncherApps: { launch: jest.fn(), discover: jest.fn() } },
}));
import {
  discoverApps,
  launchApp,
  launcher,
} from '../src/features/dock/applications';
import type { InstalledApp } from '../src/features/dock/model';
const app: InstalledApp = {
  kind: 'app',
  packageName: 'test.app',
  componentName: 'test.app/.Main',
  label: 'Test',
  oemVideo: false,
  oemMusic: false,
  videoRestricted: false,
};
test('launches the saved component and reports removed apps and parking restrictions', async () => {
  jest
    .mocked(launcher!.launch)
    .mockResolvedValueOnce('launched')
    .mockResolvedValueOnce('unavailable')
    .mockResolvedValueOnce('video-blocked');
  await expect(launchApp(app)).resolves.toBeUndefined();
  expect(launcher!.launch).toHaveBeenCalledWith(app.componentName);
  await expect(launchApp(app)).rejects.toThrow('unavailable');
  await expect(launchApp(app)).rejects.toThrow('verified parking');
});
test('discovery sorts native app labels without replacing component identities', async () => {
  const first = { ...app, label: 'Alpha', componentName: 'test.app/.Alpha' };
  jest.mocked(launcher!.discover).mockResolvedValue([app, first]);
  expect(await discoverApps()).toEqual([first, app]);
});
