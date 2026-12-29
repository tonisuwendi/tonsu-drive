import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import { fallbackArtworkColors } from '../ambientPalette';
import type { PlaylistRecord } from '../collectionsModel';
import {
  useMusicCollectionsContext,
  useMusicFeedback,
  useMusicSession,
} from '../MusicContext';
import { useMusicLayout } from '../musicLayout';
import { CollectionDetailView } from './CollectionDetailView';
import { MusicIcon } from './MusicIcon';
import { PlaylistNameDialog } from './PlaylistDialogs';
import { TrackArtwork } from './TrackArtwork';

type SelectedCollection =
  | { kind: 'favorites' }
  | { kind: 'playlist'; id: string }
  | null;

type Props = {
  onBrowseSongs: () => void;
  onBackChange?: (back: (() => void) | null) => void;
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(142, 197, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function PlaylistCoverArt({
  playlist,
  size,
  hairline,
}: {
  playlist: PlaylistRecord;
  size: number;
  hairline: string;
}) {
  const { colors, mode } = useTheme();
  const lead = playlist.items[0];
  const fallback = useMemo(
    () => fallbackArtworkColors(playlist.id, mode, colors),
    [colors, mode, playlist.id],
  );

  if (lead) {
    return (
      <TrackArtwork
        mediaId={lead.mediaId}
        sourceId={lead.sourceId}
        kind={lead.kind}
        size={size}
        borderRadius={18}
      />
    );
  }

  return (
    <View
      style={[
        styles.emptyCover,
        {
          width: size,
          height: size,
          experimental_backgroundImage: fallback.sleeveGradient,
          backgroundColor: colors.surfaceElevated,
          borderColor: hairline,
        },
      ]}
    >
      <View
        style={[
          styles.coverEmblemCircle,
          { backgroundColor: hexToRgba(fallback.primaryHex, 0.16) },
        ]}
      >
        <MusicIcon
          name="collections"
          size={Math.round(size * 0.19)}
          color={fallback.primaryHex}
        />
      </View>
    </View>
  );
}

export function CollectionsView({ onBrowseSongs, onBackChange }: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();

  const session = useMusicSession();
  const collections = useMusicCollectionsContext();
  const feedback = useMusicFeedback();

  const [selected, setSelected] = useState<SelectedCollection>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    onBackChange?.(selected ? () => setSelected(null) : null);
    return () => onBackChange?.(null);
  }, [onBackChange, selected]);

  const selectedPlaylist =
    selected?.kind === 'playlist'
      ? collections.playlists.find(item => item.id === selected.id)
      : undefined;

  if (selected?.kind === 'favorites') {
    return (
      <CollectionDetailView
        kind="favorites"
        onBack={() => setSelected(null)}
        onBrowseSongs={onBrowseSongs}
      />
    );
  }

  if (selected?.kind === 'playlist' && selectedPlaylist) {
    return (
      <CollectionDetailView
        kind="playlist"
        playlist={selectedPlaylist}
        onBack={() => setSelected(null)}
        onBrowseSongs={onBrowseSongs}
      />
    );
  }

  // Responsive grid geometry driven by actual available container width
  const width = layout.contentWidth;
  const horizontalPad = layout.isExpanded
    ? spacing.xl
    : layout.isCompact
    ? spacing.md
    : spacing.sm;
  const gridGap = width >= 1040 ? 24 : layout.isCompact ? 16 : 12;
  const columns = width >= 1040 ? 4 : width >= 560 ? 3 : 2;
  const contentWidth = Math.max(240, width - horizontalPad * 2);
  const tileSize = Math.floor(
    (contentWidth - gridGap * (columns - 1)) / columns,
  );

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(16, 24, 36, 0.09)';
  const rowSurface = dark
    ? 'rgba(255, 255, 255, 0.045)'
    : 'rgba(16, 24, 36, 0.04)';
  const quickPlayBg = dark
    ? 'rgba(10, 16, 28, 0.72)'
    : 'rgba(255, 255, 255, 0.86)';

  const favoritesGradient = dark
    ? `radial-gradient(circle at 30% 24%, ${hexToRgba(
        colors.accent,
        0.32,
      )} 0%, ${hexToRgba(
        colors.accent,
        0.12,
      )} 48%, rgba(16, 24, 38, 0.96) 100%)`
    : `radial-gradient(circle at 30% 24%, ${hexToRgba(
        colors.accent,
        0.22,
      )} 0%, ${hexToRgba(
        colors.accent,
        0.09,
      )} 52%, rgba(235, 242, 252, 0.98) 100%)`;

  const favoriteCount = collections.favorites.length;

  const playFavorites = () => {
    const refs = collections.favorites.map(item => ({
      mediaId: item.mediaId,
      sourceId: item.sourceId,
    }));
    session.controls.playRefs(refs, { shuffle: false });
  };

  const playPlaylist = (playlist: PlaylistRecord) => {
    const refs = playlist.items.map(item => ({
      mediaId: item.mediaId,
      sourceId: item.sourceId,
    }));
    session.controls.playRefs(refs, { shuffle: false });
  };

  return (
    <View testID="collections-screen" style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: horizontalPad },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Action Row */}
        <View style={styles.topRow}>
          <AppText
            variant="heading"
            numberOfLines={1}
            style={[
              styles.screenHeading,
              layout.isNarrow && styles.screenHeadingNarrow,
            ]}
          >
            Collections
          </AppText>
          <Pressable
            testID="collections-create-playlist"
            accessibilityRole="button"
            accessibilityLabel="New Playlist"
            onPress={() => setCreating(true)}
            style={({ pressed }) => [
              styles.createButton,
              layout.isNarrow && styles.createButtonNarrow,
              { backgroundColor: colors.accent },
              pressed && styles.pressed,
            ]}
          >
            <MusicIcon name="plus" size={16} color={colors.accentContrast} />
            <AppText
              variant="label"
              style={[styles.createLabel, { color: colors.accentContrast }]}
            >
              New Playlist
            </AppText>
          </Pressable>
        </View>

        {collections.storageError && (
          <View style={[styles.errorBanner, { backgroundColor: rowSurface }]}>
            <AppText variant="caption" accessibilityRole="alert">
              {collections.storageError}
            </AppText>
          </View>
        )}

        {/* Artwork-Led Responsive Collection Grid */}
        <View style={[styles.grid, { gap: gridGap }]}>
          {/* Favorites — First-Class Collection Tile */}
          <View style={[styles.tile, { width: tileSize }]}>
            <View style={styles.coverFrame}>
              <Pressable
                testID="collections-favorites-entry"
                accessibilityRole="button"
                accessibilityLabel={`Favorites, ${favoriteCount} tracks`}
                onPress={() => setSelected({ kind: 'favorites' })}
                style={({ pressed }) => [
                  styles.favoritesCover,
                  {
                    width: tileSize,
                    height: tileSize,
                    experimental_backgroundImage: favoritesGradient,
                    backgroundColor: colors.surfaceElevated,
                    borderColor: hairline,
                  },
                  pressed && styles.coverPressed,
                ]}
              >
                <View
                  style={[
                    styles.favEmblemCircle,
                    {
                      width: Math.round(tileSize * 0.34),
                      height: Math.round(tileSize * 0.34),
                      borderRadius: Math.round(tileSize * 0.17),
                      backgroundColor: hexToRgba(
                        colors.accent,
                        dark ? 0.2 : 0.14,
                      ),
                      borderColor: hexToRgba(colors.accent, dark ? 0.35 : 0.24),
                    },
                  ]}
                >
                  <MusicIcon
                    name="heartFilled"
                    size={Math.round(tileSize * 0.17)}
                    color={colors.accent}
                  />
                </View>
              </Pressable>

              {favoriteCount > 0 && (
                <Pressable
                  testID="collections-favorites-play"
                  accessibilityRole="button"
                  accessibilityLabel="Play Favorites"
                  onPress={playFavorites}
                  style={({ pressed }) => [
                    styles.quickPlayButton,
                    {
                      backgroundColor: quickPlayBg,
                      borderColor: hairline,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <MusicIcon name="play" size={16} color={colors.textPrimary} />
                </Pressable>
              )}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Favorites"
              onPress={() => setSelected({ kind: 'favorites' })}
              style={styles.tileText}
            >
              <AppText numberOfLines={1} style={styles.tileTitle}>
                Favorites
              </AppText>
              <AppText variant="caption" muted numberOfLines={1}>
                {favoriteCount === 0
                  ? 'No tracks yet'
                  : favoriteCount === 1
                  ? '1 track'
                  : `${favoriteCount} tracks`}
              </AppText>
            </Pressable>
          </View>

          {/* User-Created Playlist Tiles */}
          {collections.playlists.map(playlist => {
            const count = playlist.items.length;
            return (
              <View
                key={playlist.id}
                style={[styles.tile, { width: tileSize }]}
              >
                <View style={styles.coverFrame}>
                  <Pressable
                    testID={`collections-playlist-${playlist.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${playlist.name}, ${count} tracks`}
                    onPress={() =>
                      setSelected({ kind: 'playlist', id: playlist.id })
                    }
                    style={({ pressed }) => [
                      styles.playlistCoverTap,
                      pressed && styles.coverPressed,
                    ]}
                  >
                    <PlaylistCoverArt
                      playlist={playlist}
                      size={tileSize}
                      hairline={hairline}
                    />
                  </Pressable>

                  {count > 0 && (
                    <Pressable
                      testID={`collections-playlist-play-${playlist.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Play ${playlist.name}`}
                      onPress={() => playPlaylist(playlist)}
                      style={({ pressed }) => [
                        styles.quickPlayButton,
                        {
                          backgroundColor: quickPlayBg,
                          borderColor: hairline,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <MusicIcon
                        name="play"
                        size={16}
                        color={colors.textPrimary}
                      />
                    </Pressable>
                  )}
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${playlist.name}`}
                  onPress={() =>
                    setSelected({ kind: 'playlist', id: playlist.id })
                  }
                  style={styles.tileText}
                >
                  <AppText numberOfLines={1} style={styles.tileTitle}>
                    {playlist.name}
                  </AppText>
                  <AppText variant="caption" muted numberOfLines={1}>
                    {count === 0
                      ? 'Empty'
                      : count === 1
                      ? '1 track'
                      : `${count} tracks`}
                  </AppText>
                </Pressable>
              </View>
            );
          })}

          {/* Subtle Create Playlist tile when user has no playlists yet */}
          {collections.playlists.length === 0 && (
            <View style={[styles.tile, { width: tileSize }]}>
              <Pressable
                testID="collections-empty-create-tile"
                accessibilityRole="button"
                accessibilityLabel="Create your first playlist"
                onPress={() => setCreating(true)}
                style={({ pressed }) => [
                  styles.createTileCover,
                  {
                    width: tileSize,
                    height: tileSize,
                    backgroundColor: rowSurface,
                    borderColor: hairline,
                  },
                  pressed && styles.coverPressed,
                ]}
              >
                <View
                  style={[
                    styles.coverEmblemCircle,
                    { backgroundColor: hexToRgba(colors.accent, 0.14) },
                  ]}
                >
                  <MusicIcon
                    name="plus"
                    size={Math.round(tileSize * 0.14)}
                    color={colors.accent}
                  />
                </View>
                <AppText variant="label" muted style={styles.createTileHint}>
                  New Playlist
                </AppText>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>

      <PlaylistNameDialog
        visible={creating}
        title="New Playlist"
        confirmLabel="Create"
        onCancel={() => setCreating(false)}
        onConfirm={async name => {
          setCreating(false);
          const created = await collections.createPlaylist(name);
          if (created) {
            feedback.showToast(`Created ${created.name}`);
            setSelected({ kind: 'playlist', id: created.id });
          } else {
            feedback.showToast('Unable to create playlist');
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl + 16,
    gap: spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  screenHeading: {
    fontSize: 24,
    lineHeight: 30,
    flexShrink: 1,
  },
  screenHeadingNarrow: {
    fontSize: 21,
    lineHeight: 26,
  },
  createButton: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  createButtonNarrow: {
    paddingHorizontal: spacing.md,
  },
  createLabel: {
    fontSize: 14,
  },
  errorBanner: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
  },
  tile: {
    gap: spacing.sm,
  },
  coverFrame: {
    position: 'relative',
  },
  favoritesCover: {
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  favEmblemCircle: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistCoverTap: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  emptyCover: {
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverEmblemCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createTileCover: {
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  createTileHint: {
    fontSize: 14,
  },
  quickPlayButton: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.28)',
  },
  tileText: {
    paddingHorizontal: 2,
    gap: 2,
  },
  tileTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
  },
  coverPressed: {
    opacity: 0.84,
  },
  pressed: {
    opacity: 0.72,
  },
});
