import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  mediaLibrary,
  type ResolvedArtwork,
} from '../src/features/media-library/mediaLibrary';
import { useTrackArtwork } from '../src/features/music/useTrackArtwork';

jest.mock('../src/features/media-library/mediaLibrary', () => ({
  mediaLibrary: {
    native: { resolveArtwork: jest.fn() },
    subscribe: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

const resolveArtwork = jest.mocked(mediaLibrary!.native.resolveArtwork!);

test('artwork coalesces mounted clients, skips obsolete queued rows, and revalidates on catalog change', async () => {
  const jobs: Array<(artwork: ResolvedArtwork) => void> = [];
  resolveArtwork.mockImplementation(
    () => new Promise(resolve => jobs.push(resolve)),
  );
  function Thumbnail({ id }: { id: string }) {
    useTrackArtwork(id, 'fixture');
    return null;
  }
  function Window({ ids }: { ids: string[] }) {
    return (
      <>
        {ids.map((id, index) => (
          <Thumbnail key={`${id}-${index}`} id={id} />
        ))}
      </>
    );
  }
  const complete = async () => {
    await act(async () => {
      jobs.splice(0).forEach(resolve => resolve({ uri: null, palette: null }));
    });
  };
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <Window ids={['shared', 'shared', 'second', 'queued-old']} />,
    );
  });
  expect(resolveArtwork.mock.calls.map(([id]) => id)).toEqual([
    'shared',
    'second',
  ]);
  await act(async () => {
    tree.update(<Window ids={['shared', 'shared', 'second', 'current']} />);
  });
  await complete();
  expect(resolveArtwork.mock.calls.map(([id]) => id)).toEqual([
    'shared',
    'second',
    'current',
  ]);
  await complete();
  await act(async () => {
    const listener = jest.mocked(mediaLibrary!.subscribe).mock.calls[0][0];
    listener({ type: 'catalog' });
  });
  expect(resolveArtwork.mock.calls).toHaveLength(5);
  await complete();
  await complete();
  expect(resolveArtwork.mock.calls).toHaveLength(6);
  await act(async () => tree.unmount());
});
