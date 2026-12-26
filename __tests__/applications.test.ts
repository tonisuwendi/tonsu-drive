jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: { LauncherApps: { launch: jest.fn(), discover: jest.fn() } },
}));
import {
  discoverApps,
  launchApp,
  launcher,
} from '../src/features/dock/applications';
import {
  builtInApps,
  type ExternalInstalledApp,
} from '../src/features/dock/model';
const app: ExternalInstalledApp = {
  kind: 'app',
  packageName: 'test.app',
  componentName: 'test.app/.Main',
  label: 'Test',
  oemVideo: false,
  oemMusic: false,
  videoRestricted: false,
};
test('launches installed apps including video-capable apps and reports unavailable targets', async () => {
  const youtube: ExternalInstalledApp = {
    kind: 'app',
    packageName: 'com.google.android.youtube',
    componentName: 'com.google.android.youtube/.HomeActivity',
    label: 'YouTube',
    oemVideo: false,
    oemMusic: false,
    videoRestricted: true,
  };
  jest
    .mocked(launcher!.launch)
    .mockResolvedValueOnce('launched')
    .mockResolvedValueOnce('launched')
    .mockResolvedValueOnce('unavailable');
  await expect(launchApp(app)).resolves.toBeUndefined();
  expect(launcher!.launch).toHaveBeenCalledWith(app.componentName);
  await expect(launchApp(youtube)).resolves.toBeUndefined();
  expect(launcher!.launch).toHaveBeenCalledWith(youtube.componentName);
  await expect(launchApp(app)).rejects.toThrow('unavailable');
});
test('discovery sorts native and built-in app labels without replacing identities', async () => {
  const first = { ...app, label: 'Alpha', componentName: 'test.app/.Alpha' };
  jest.mocked(launcher!.discover).mockResolvedValue([app, first]);
  expect(await discoverApps()).toEqual([first, app, ...builtInApps]);
  expect(builtInApps).toContainEqual({
    kind: 'builtin',
    id: 'tonsu-video',
    label: 'Tonsu Video',
    videoRestricted: false,
  });
});
