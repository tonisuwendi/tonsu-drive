import { SystemBarsModal } from '../../components/ui/SystemBarsModal';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { useVisualVisibility } from '../dashboard/hooks/useVisualVisibility';
import { PlaybackSkipNotice } from '../playback/PlaybackSkipNotice';
import { HeaderClock } from '../dashboard/components/HeaderClock';
import { resolveAmbientPalette } from './ambientPalette';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CollectionsView } from './components/CollectionsView';
import { FoldersView } from './components/FoldersView';
import { MiniPlayer } from './components/MiniPlayer';
import { MusicIcon, type MusicIconName } from './components/MusicIcon';
import { NowPlayingView } from './components/NowPlayingView';
import { AddToPlaylistModal } from './components/PlaylistDialogs';
import { SongsView } from './components/SongsView';
import { TrackActionSheet } from './components/TrackActionSheet';
import {
  MusicProvider,
  useMusicFeedback,
  useMusicReducedMotion,
  useMusicSession,
} from './MusicContext';
import { useTrackArtwork } from './useTrackArtwork';

export type MusicTab = 'nowPlaying' | 'songs' | 'folders' | 'collections';

const TABS: readonly { id: MusicTab; label: string; icon: MusicIconName }[] = [
  { id: 'nowPlaying', label: 'Now Playing', icon: 'disc' },
  { id: 'songs', label: 'Songs', icon: 'media' },
  { id: 'folders', label: 'Folders', icon: 'folder' },
  { id: 'collections', label: 'Collections', icon: 'collections' },
];

const RETURN_LABELS: Record<MusicTab, string> = {
  nowPlaying: 'Now Playing',
  songs: 'Songs',
  folders: 'Folders',
  collections: 'Collections',
};

function TonsuMusicShell({
  initialTab,
  onClose,
  onWatchVideo,
  backAction,
}: {
  initialTab?: MusicTab;
  onClose: () => void;
  onWatchVideo?: () => void;
  backAction: RefObject<(() => void) | null>;
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const insets = useSafeAreaInsets();
  const session = useMusicSession();
  const feedback = useMusicFeedback();
  const reducedMotion = useMusicReducedMotion();

  const visible = useVisualVisibility();
  const [tab, setTab] = useState<MusicTab>(initialTab ?? 'nowPlaying');
  const [returnTab, setReturnTab] = useState<MusicTab | null>(null);
  const initialRouted = useRef(initialTab !== undefined);
  const nestedBack = useRef<(() => void) | null>(null);
  const onNestedBackChange = useCallback((next: (() => void) | null) => {
    nestedBack.current = next;
  }, []);

  const currentTrack = session.current;
  const { hydrated } = session;

  // Smart landing once playback session hydrates: restore Now Playing if a
  // session exists, otherwise land directly in Songs library.
  useEffect(() => {
    if (initialRouted.current || !hydrated) return;
    initialRouted.current = true;
    if (!currentTrack) {
      setTab('songs');
    }
  }, [currentTrack, hydrated]);

  const fade = useRef(new Animated.Value(1)).current;
  const switchTab = useCallback(
    (next: MusicTab, fromMiniPlayer = false) => {
      if (next === tab) return;
      setReturnTab(fromMiniPlayer ? tab : null);
      setTab(next);
      if (reducedMotion) {
        fade.setValue(1);
        return;
      }
      fade.setValue(0.84);
      Animated.timing(fade, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
        isInteraction: false,
      }).start();
    },
    [fade, reducedMotion, tab],
  );

  // Resolve hero artwork + adaptive ambient palette ONCE at shell level so the
  // ambient background can extend seamlessly behind the header on Now Playing.
  // Decode video thumbnails at 640px so landscape 16:9 artwork stays crisp.
  const current = session.current;
  const { artwork } = useTrackArtwork(current?.mediaId, current?.sourceId, {
    maxSize: current?.kind === 'video' ? 640 : 512,
    includePalette: true,
  });

  const ambient = useMemo(
    () =>
      resolveAmbientPalette(artwork?.palette, current?.mediaId, mode, colors),
    [artwork?.palette, colors, current?.mediaId, mode],
  );

  const isNowPlaying = tab === 'nowPlaying';
  const headerHeight = 64;
  const hairline = dark
    ? 'rgba(255, 255, 255, 0.09)'
    : 'rgba(16, 24, 36, 0.08)';
  const tabTrayBg = isNowPlaying
    ? dark
      ? 'rgba(255, 255, 255, 0.07)'
      : 'rgba(16, 24, 36, 0.055)'
    : dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.055)';
  const tabActiveBg = dark ? 'rgba(255, 255, 255, 0.14)' : colors.surface;

  const handleBackPress = () => {
    if (isNowPlaying && returnTab) {
      const target = returnTab;
      setReturnTab(null);
      switchTab(target);
      return;
    }
    onClose();
  };
  useEffect(() => {
    backAction.current = () => {
      if (nestedBack.current) nestedBack.current();
      else handleBackPress();
    };
    return () => {
      backAction.current = null;
    };
  });

  const topPad = Math.max(insets.top, 8);
  const showMiniPlayer = !isNowPlaying && Boolean(current);
  const bottomPad = showMiniPlayer ? 0 : insets.bottom;
  const toastBottom = showMiniPlayer ? 92 + insets.bottom : 8 + insets.bottom;

  return (
    <View
      testID="tonsu-music-screen"
      style={[
        styles.root,
        {
          backgroundColor: colors.canvasBase,
          paddingTop: topPad,
          paddingBottom: bottomPad,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {/* Full-bleed adaptive ambient backdrop on Now Playing */}
      {isNowPlaying && (
        <AmbientBackdrop ambient={ambient} reducedMotion={reducedMotion} />
      )}

      {/* Minimal, unobtrusive 4-tab navigation header */}
      <View
        style={[
          styles.header,
          !isNowPlaying && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: hairline,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <Pressable
            testID="music-close-button"
            accessibilityRole="button"
            accessibilityLabel={
              isNowPlaying && returnTab
                ? `Back to ${RETURN_LABELS[returnTab]}`
                : 'Return to Dashboard'
            }
            onPress={handleBackPress}
            style={({ pressed }) => [
              styles.homeButton,
              { backgroundColor: tabTrayBg },
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon
              name={isNowPlaying && returnTab ? 'back' : 'home'}
              size={20}
              color={colors.textPrimary}
            />
          </Pressable>
          <AppText variant="label" style={styles.brandLabel}>
            Tonsu Music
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
                testID={`music-tab-${item.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => switchTab(item.id)}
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
                {item.id === 'nowPlaying' && session.playing && !selected && (
                  <View
                    style={[
                      styles.playingDot,
                      { backgroundColor: colors.accent },
                    ]}
                  />
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.headerRight}>
          <HeaderClock />
        </View>
      </View>

      {/* Main Content Area — keeps playback untouched across tab switches */}
      <Animated.View style={[styles.body, { opacity: fade }]}>
        {isNowPlaying ? (
          <NowPlayingView
            ambient={ambient}
            artworkUri={artwork?.uri ?? null}
            topInsetOffset={topPad + headerHeight}
            onBrowseSongs={() => switchTab('songs')}
            onBrowseFolders={() => switchTab('folders')}
            onWatchVideo={onWatchVideo}
            onBackChange={onNestedBackChange}
          />
        ) : tab === 'songs' ? (
          <SongsView
            visible={visible}
            onOpenFolders={() => switchTab('folders')}
          />
        ) : tab === 'folders' ? (
          <FoldersView visible={visible} onBackChange={onNestedBackChange} />
        ) : (
          <CollectionsView
            onBrowseSongs={() => switchTab('songs')}
            onBackChange={onNestedBackChange}
          />
        )}
      </Animated.View>

      {/* Persistent Mini Player across Songs, Folders, and Collections */}
      {!isNowPlaying && (
        <MiniPlayer
          bottomInset={insets.bottom}
          onOpenNowPlaying={() => switchTab('nowPlaying', true)}
        />
      )}

      <PlaybackSkipNotice
        notice={session.skipNotice}
        visible={visible && !feedback.toast}
        bottom={toastBottom}
      />

      {/* Lightweight non-blocking feedback toast */}
      {feedback.toast && (
        <View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toastPill,
            {
              bottom: toastBottom,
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

      {/* Shared Contextual Track Actions & Add to Playlist Modals */}
      <TrackActionSheet />
      <AddToPlaylistModal />
    </View>
  );
}

export function TonsuMusicScreen({
  initialTab,
  onClose,
  onWatchVideo,
}: {
  initialTab?: MusicTab;
  onClose: () => void;
  onWatchVideo?: () => void;
}) {
  const backAction = useRef<(() => void) | null>(null);
  return (
    <SystemBarsModal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={() => (backAction.current ?? onClose)()}
    >
      <SafeAreaProvider>
        <MusicProvider>
          <TonsuMusicShell
            initialTab={initialTab}
            onClose={onClose}
            onWatchVideo={onWatchVideo}
            backAction={backAction}
          />
        </MusicProvider>
      </SafeAreaProvider>
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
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
    paddingHorizontal: spacing.sm + 6,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  tabLabel: {
    fontSize: 14,
  },
  playingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginLeft: 2,
  },
  headerRight: {
    minWidth: 164,
    alignItems: 'flex-end',
  },
  body: {
    flex: 1,
    minHeight: 0,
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
