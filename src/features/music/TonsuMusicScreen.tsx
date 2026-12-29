import { SystemBarsModal } from '../../components/ui/SystemBarsModal';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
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
import { MusicLayoutProvider, resolveMusicLayout } from './musicLayout';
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
  const windowDims = useWindowDimensions();
  const session = useMusicSession();
  const feedback = useMusicFeedback();
  const reducedMotion = useMusicReducedMotion();

  // Measure the actual container dimensions so split-screen resizing and
  // multi-activity transitions never rely on stale global display metrics.
  const [measuredSize, setMeasuredSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const handleRootLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    const nextHeight = Math.round(event.nativeEvent.layout.height);
    if (nextWidth <= 0 || nextHeight <= 0) return;
    setMeasuredSize(prev =>
      prev && prev.width === nextWidth && prev.height === nextHeight
        ? prev
        : { width: nextWidth, height: nextHeight },
    );
  }, []);

  const layout = useMemo(
    () =>
      resolveMusicLayout(
        measuredSize?.width ?? windowDims.width,
        measuredSize?.height ?? windowDims.height,
        insets,
      ),
    [
      insets,
      measuredSize?.height,
      measuredSize?.width,
      windowDims.height,
      windowDims.width,
    ],
  );

  const visible = useVisualVisibility();
  const [tab, setTab] = useState<MusicTab>(initialTab ?? 'nowPlaying');
  const [returnTab, setReturnTab] = useState<MusicTab | null>(null);
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const initialRouted = useRef(initialTab !== undefined);
  const nestedBack = useRef<(() => void) | null>(null);
  const onNestedBackChange = useCallback((next: (() => void) | null) => {
    nestedBack.current = next;
  }, []);

  useEffect(() => {
    if (!layout.isUltraNarrow && navMenuOpen) {
      setNavMenuOpen(false);
    }
  }, [layout.isUltraNarrow, navMenuOpen]);

  const currentTrack = session.current;
  const { hydrated } = session;

  // A normal launch lands in Now Playing only when Music owns the session.
  useEffect(() => {
    if (initialRouted.current || !hydrated) return;
    initialRouted.current = true;
    if (!currentTrack || session.requestedMode === 'video') {
      setTab('songs');
    }
  }, [currentTrack, hydrated, session.requestedMode]);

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
  const headerHeight = layout.isExpanded ? 64 : layout.isCompact ? 60 : 58;
  const showBrand = layout.isExpanded;
  const showClock = layout.isExpanded || layout.contentWidth >= 780;
  const compactTabTight = layout.isCompact && layout.contentWidth < 580;
  const activeTabMeta = TABS.find(item => item.id === tab) ?? TABS[0];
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
    if (navMenuOpen) {
      setNavMenuOpen(false);
      return;
    }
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
      if (navMenuOpen) setNavMenuOpen(false);
      else if (nestedBack.current) nestedBack.current();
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
    <MusicLayoutProvider value={layout}>
      <View
        testID="tonsu-music-screen"
        onLayout={handleRootLayout}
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

        {/* Adaptive 4-tab navigation header */}
        <View
          testID="music-header"
          style={[
            styles.header,
            {
              height: headerHeight,
              paddingHorizontal: layout.horizontalPadding,
            },
            !layout.isExpanded && styles.headerAdaptive,
            !isNowPlaying && {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: hairline,
            },
          ]}
        >
          <View
            style={[
              styles.headerLeft,
              !layout.isExpanded && styles.headerLeftCompact,
            ]}
          >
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
            {showBrand && (
              <AppText variant="label" style={styles.brandLabel}>
                Tonsu Music
              </AppText>
            )}
          </View>

          {layout.isUltraNarrow ? (
            <Pressable
              testID="music-nav-overflow"
              accessibilityRole="button"
              accessibilityLabel={`Navigation menu, current tab ${activeTabMeta.label}`}
              accessibilityState={{ expanded: navMenuOpen }}
              onPress={() => setNavMenuOpen(open => !open)}
              style={({ pressed }) => [
                styles.overflowTrigger,
                { backgroundColor: tabTrayBg, borderColor: hairline },
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon
                name={activeTabMeta.icon}
                size={17}
                color={colors.accent}
              />
              <AppText
                variant="label"
                numberOfLines={1}
                style={styles.overflowTriggerLabel}
              >
                {activeTabMeta.label}
              </AppText>
              <MusicIcon name="more" size={17} color={colors.textSecondary} />
            </Pressable>
          ) : (
            <View
              accessibilityRole="tablist"
              style={[
                styles.tabs,
                !layout.isExpanded && styles.tabsAdaptive,
                { backgroundColor: tabTrayBg },
              ]}
            >
              {TABS.map(item => {
                const selected = item.id === tab;
                const showLabel = !layout.isNarrow || selected;
                return (
                  <Pressable
                    key={item.id}
                    testID={`music-tab-${item.id}`}
                    accessibilityRole="tab"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                    onPress={() => switchTab(item.id)}
                    style={({ pressed }) => [
                      styles.tabButton,
                      layout.isCompact &&
                        (compactTabTight
                          ? styles.tabButtonCompactTight
                          : styles.tabButtonCompact),
                      layout.isNarrow &&
                        (selected
                          ? styles.tabButtonNarrowActive
                          : styles.tabButtonNarrowIcon),
                      selected && { backgroundColor: tabActiveBg },
                      pressed && !selected && styles.pressed,
                    ]}
                  >
                    <MusicIcon
                      name={item.icon}
                      size={
                        layout.isNarrow && !selected
                          ? 19
                          : layout.isExpanded
                          ? 17
                          : 16
                      }
                      color={selected ? colors.accent : colors.textSecondary}
                    />
                    {showLabel && (
                      <AppText
                        variant="label"
                        numberOfLines={1}
                        style={[
                          styles.tabLabel,
                          !layout.isExpanded && styles.tabLabelCompact,
                          {
                            color: selected
                              ? colors.textPrimary
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {item.label}
                      </AppText>
                    )}
                    {item.id === 'nowPlaying' &&
                      session.playing &&
                      !selected && (
                        <View
                          style={[
                            styles.playingDot,
                            layout.isNarrow && styles.playingDotCorner,
                            { backgroundColor: colors.accent },
                          ]}
                        />
                      )}
                  </Pressable>
                );
              })}
            </View>
          )}

          {showClock && (
            <View
              style={[
                styles.headerRight,
                !layout.isExpanded && styles.headerRightCompact,
              ]}
            >
              <HeaderClock />
            </View>
          )}
        </View>

        {/* Accessible overflow navigation menu for ultra-narrow widths (< 360dp) */}
        {layout.isUltraNarrow && navMenuOpen && (
          <View
            testID="music-nav-overflow-menu"
            accessibilityRole="tablist"
            style={[
              styles.overflowMenu,
              {
                backgroundColor: colors.surface,
                borderBottomColor: hairline,
                paddingHorizontal: layout.horizontalPadding,
              },
            ]}
          >
            {TABS.map(item => {
              const selected = item.id === tab;
              return (
                <Pressable
                  key={item.id}
                  testID={`music-tab-${item.id}`}
                  accessibilityRole="tab"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setNavMenuOpen(false);
                    switchTab(item.id);
                  }}
                  style={({ pressed }) => [
                    styles.overflowMenuItem,
                    selected && { backgroundColor: tabActiveBg },
                    pressed && styles.pressed,
                  ]}
                >
                  <MusicIcon
                    name={item.icon}
                    size={18}
                    color={selected ? colors.accent : colors.textSecondary}
                  />
                  <AppText
                    variant="label"
                    style={{
                      color: selected
                        ? colors.textPrimary
                        : colors.textSecondary,
                    }}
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
        )}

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
    </MusicLayoutProvider>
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
  headerAdaptive: {
    gap: spacing.xs,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 164,
  },
  headerLeftCompact: {
    minWidth: 0,
    flexShrink: 0,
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
  tabsAdaptive: {
    flexShrink: 1,
  },
  tabButton: {
    minHeight: 44,
    paddingHorizontal: spacing.sm + 6,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  tabButtonCompact: {
    paddingHorizontal: spacing.sm,
    gap: 6,
  },
  tabButtonCompactTight: {
    paddingHorizontal: spacing.xs,
    gap: 4,
  },
  tabButtonNarrowActive: {
    paddingHorizontal: spacing.sm,
    gap: 6,
    flexShrink: 1,
  },
  tabButtonNarrowIcon: {
    minWidth: touchTarget.minimum,
    paddingHorizontal: spacing.xs,
    gap: 0,
  },
  tabLabel: {
    fontSize: 14,
  },
  tabLabelCompact: {
    fontSize: 13,
  },
  playingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginLeft: 2,
  },
  playingDotCorner: {
    position: 'absolute',
    top: 9,
    right: 9,
    marginLeft: 0,
  },
  overflowTrigger: {
    flex: 1,
    minWidth: 0,
    minHeight: touchTarget.minimum,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  overflowTriggerLabel: {
    flex: 1,
    fontSize: 14,
  },
  overflowMenu: {
    paddingVertical: spacing.xs,
    gap: spacing.xxs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  overflowMenuItem: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerRight: {
    minWidth: 164,
    alignItems: 'flex-end',
  },
  headerRightCompact: {
    minWidth: 0,
    flexShrink: 0,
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
