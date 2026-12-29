import {
  SystemBarsModal,
  DialogSystemBars,
} from '../../components/ui/SystemBarsModal';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { useVisualVisibility } from '../dashboard/hooks/useVisualVisibility';
import { HeaderClock } from '../dashboard/components/HeaderClock';
import type { MediaEntry } from '../media-library/mediaLibrary';
import { PlaybackSkipNotice } from '../playback/PlaybackSkipNotice';
import type { VideoPlaybackRequest } from '../playback/playback';
import { MusicIcon, type MusicIconName } from '../music/components/MusicIcon';
import { VideoActionSheet } from './components/VideoActionSheet';
import { VideoFoldersView } from './components/VideoFoldersView';
import { VideoPlayerView } from './components/VideoPlayerView';
import { VideosView } from './components/VideosView';
import {
  VideoProvider,
  useVideoFeedback,
  useVideoSession,
  type VideoCollectionScope,
} from './VideoContext';

export type VideoTab = 'videos' | 'folders';

const TABS: readonly { id: VideoTab; label: string; icon: MusicIconName }[] = [
  { id: 'videos', label: 'Videos', icon: 'videoAudio' },
  { id: 'folders', label: 'Folders', icon: 'folder' },
];

function TonsuVideoShell({
  initialPlayerOpen = false,
  autoSwitchToVideo = false,
  playbackRequest,
  onClose,
  onOpenMusicNowPlaying,
  backAction,
}: {
  initialPlayerOpen?: boolean;
  autoSwitchToVideo?: boolean;
  playbackRequest?: VideoPlaybackRequest;
  onClose: () => void;
  onOpenMusicNowPlaying: () => void;
  backAction: RefObject<(() => void) | null>;
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const insets = useSafeAreaInsets();
  const session = useVideoSession();
  const feedback = useVideoFeedback();

  const visualsVisible = useVisualVisibility();
  const [tab, setTab] = useState<VideoTab>('videos');
  const [foldersOpened, setFoldersOpened] = useState(false);
  const folderBack = useRef<(() => void) | null>(null);
  const onFolderBackChange = useCallback((next: (() => void) | null) => {
    folderBack.current = next;
  }, []);
  const selectTab = useCallback((next: VideoTab) => {
    if (next === 'folders') setFoldersOpened(true);
    setTab(next);
  }, []);
  const [playerOpen, setPlayerOpen] = useState(initialPlayerOpen);
  useEffect(() => {
    if (playerOpen) return;
    const back = () => {
      if (tab === 'folders' && folderBack.current) folderBack.current();
      else onClose();
    };
    backAction.current = back;
    return () => {
      if (backAction.current === back) backAction.current = null;
    };
  }, [backAction, onClose, playerOpen, tab]);
  const [playerAutoSwitch, setPlayerAutoSwitch] = useState(autoSwitchToVideo);
  const [initialRequest, setInitialRequest] = useState(playbackRequest);
  const lastLaunchRef = useRef(0);

  const handlePlayCollection = useCallback(
    (
      scope: VideoCollectionScope,
      options?: { selected?: MediaEntry; shuffle?: boolean },
    ) => {
      const token = ++lastLaunchRef.current;
      setPlayerAutoSwitch(false);
      setPlayerOpen(true);
      session.controls.playVideoCollection(scope, options).then(ok => {
        if (!ok && lastLaunchRef.current === token) {
          feedback.showToast('Unable to start video playback');
        }
      });
    },
    [feedback, session.controls],
  );

  const handleResumeCurrent = useCallback(() => {
    setPlayerAutoSwitch(session.requestedMode !== 'video');
    setPlayerOpen(true);
  }, [session.requestedMode]);

  const handleActionPlayVideo = useCallback(
    (entry: MediaEntry) => {
      handlePlayCollection(
        { source: entry.sourceId, kind: 'video' },
        { selected: entry },
      );
    },
    [handlePlayCollection],
  );

  const handleActionListenAsAudio = useCallback(
    async (entry: MediaEntry) => {
      const ok = await session.controls.playEntryAsAudio(entry);
      if (ok) {
        onOpenMusicNowPlaying();
      } else {
        feedback.showToast('Unable to play audio from this video');
      }
    },
    [feedback, onOpenMusicNowPlaying, session.controls],
  );

  const handleExitPlayer = useCallback(() => {
    setInitialRequest(undefined);
    setPlayerAutoSwitch(false);
    setPlayerOpen(false);
  }, []);

  const handlePlayerListenAsAudio = useCallback(() => {
    handleExitPlayer();
    onOpenMusicNowPlaying();
  }, [handleExitPlayer, onOpenMusicNowPlaying]);

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';
  const tabTrayBg = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.055)';
  const tabActiveBg = dark ? 'rgba(255, 255, 255, 0.14)' : colors.surface;
  const topPad = Math.max(insets.top, 8);

  return (
    <View style={styles.shellContainer}>
      {!playerOpen && <DialogSystemBars />}
      {/* Keep library mounted (hidden while player is open) so returning from playback preserves scroll position and filters */}
      <View
        testID="tonsu-video-screen"
        style={[
          styles.root,
          playerOpen && styles.hiddenPane,
          {
            backgroundColor: colors.canvasBase,
            paddingTop: topPad,
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        {/* Header matching Tonsu Music language: Left Home/Brand, Center 2-tab pill, Right Clock */}
        <View
          style={[
            styles.header,
            {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: hairline,
            },
          ]}
        >
          <View style={styles.headerLeft}>
            <Pressable
              testID="video-close-button"
              accessibilityRole="button"
              accessibilityLabel="Return to Dashboard"
              onPress={onClose}
              style={({ pressed }) => [
                styles.homeButton,
                { backgroundColor: tabTrayBg },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="home" size={20} color={colors.textPrimary} />
            </Pressable>
            <AppText variant="label" style={styles.brandLabel}>
              Tonsu Video
            </AppText>
          </View>

          <View
            accessibilityRole="tablist"
            style={[styles.tabs, { backgroundColor: tabTrayBg }]}
          >
            {TABS.map(item => {
              const selected = item.id === tab;
              return (
                <Pressable
                  key={item.id}
                  testID={`video-tab-${item.id}`}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => selectTab(item.id)}
                  style={({ pressed }) => [
                    styles.tabButton,
                    selected && { backgroundColor: tabActiveBg },
                    pressed && !selected && styles.pressed,
                  ]}
                >
                  <MusicIcon
                    name={item.icon}
                    size={17}
                    color={selected ? colors.accent : colors.textSecondary}
                  />
                  <AppText
                    variant="label"
                    style={[
                      styles.tabLabel,
                      {
                        color: selected
                          ? colors.textPrimary
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {item.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.headerRight}>
            <HeaderClock visible={visualsVisible && !playerOpen} />
          </View>
        </View>

        {/* Keep both tabs mounted so switching Videos <-> Folders preserves search/source state */}
        <View style={styles.body}>
          <View style={tab === 'videos' ? styles.tabPane : styles.hiddenPane}>
            <VideosView
              visible={visualsVisible && !playerOpen && tab === 'videos'}
              onOpenFolders={() => selectTab('folders')}
              onPlayVideo={handlePlayCollection}
              onResumeCurrent={handleResumeCurrent}
            />
          </View>
          <View style={tab === 'folders' ? styles.tabPane : styles.hiddenPane}>
            {foldersOpened && (
              <VideoFoldersView
                visible={visualsVisible && !playerOpen && tab === 'folders'}
                onBackChange={onFolderBackChange}
                onPlayVideo={handlePlayCollection}
                onResumeCurrent={handleResumeCurrent}
              />
            )}
          </View>
        </View>

        {/* Lightweight non-blocking toast */}
        {feedback.toast && (
          <View
            pointerEvents="none"
            accessibilityLiveRegion="polite"
            style={[
              styles.toastPill,
              {
                bottom: 14 + insets.bottom,
                backgroundColor: colors.surfaceElevated,
                borderColor: hairline,
              },
            ]}
          >
            <AppText variant="label" style={styles.toastText}>
              {feedback.toast}
            </AppText>
          </View>
        )}

        <VideoActionSheet
          onPlayVideo={handleActionPlayVideo}
          onListenAsAudio={handleActionListenAsAudio}
        />
      </View>

      {playerOpen && (
        <View style={StyleSheet.absoluteFill}>
          <VideoPlayerView
            autoSwitchToVideo={playerAutoSwitch}
            playbackRequest={initialRequest}
            onExit={handleExitPlayer}
            backAction={backAction}
            onListenAsAudio={handlePlayerListenAsAudio}
          />
        </View>
      )}
      <PlaybackSkipNotice
        notice={session.skipNotice}
        visible={visualsVisible && (!feedback.toast || playerOpen)}
        bottom={
          playerOpen ? Math.max(insets.bottom, 14) + 110 : 14 + insets.bottom
        }
      />
    </View>
  );
}

export function TonsuVideoScreen({
  initialPlayerOpen = false,
  autoSwitchToVideo = false,
  playbackRequest,
  onClose,
  onOpenMusicNowPlaying,
}: {
  initialPlayerOpen?: boolean;
  autoSwitchToVideo?: boolean;
  playbackRequest?: VideoPlaybackRequest;
  onClose: () => void;
  onOpenMusicNowPlaying: () => void;
}) {
  const backAction = useRef<(() => void) | null>(null);
  const onRequestClose = () => (backAction.current ?? onClose)();

  return (
    <SystemBarsModal
      manageSystemBars={false}
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onRequestClose}
    >
      <SafeAreaProvider>
        <VideoProvider>
          <TonsuVideoShell
            initialPlayerOpen={initialPlayerOpen}
            autoSwitchToVideo={autoSwitchToVideo}
            playbackRequest={playbackRequest}
            onClose={onClose}
            backAction={backAction}
            onOpenMusicNowPlaying={onOpenMusicNowPlaying}
          />
        </VideoProvider>
      </SafeAreaProvider>
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
  shellContainer: {
    flex: 1,
  },
  root: {
    flex: 1,
    overflow: 'hidden',
  },
  header: {
    height: 64,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 164,
  },
  homeButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLabel: {
    fontSize: 16,
    letterSpacing: -0.2,
  },
  tabs: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: radius.pill,
    gap: 2,
  },
  tabButton: {
    minHeight: 44,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  tabLabel: {
    fontSize: 14,
  },
  headerRight: {
    minWidth: 164,
    alignItems: 'flex-end',
  },
  body: {
    flex: 1,
    minHeight: 0,
  },
  tabPane: {
    flex: 1,
  },
  hiddenPane: {
    display: 'none',
  },
  toastPill: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: spacing.md + 4,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.32)',
  },
  toastText: {
    fontSize: 13,
  },
  pressed: {
    opacity: 0.72,
  },
});
