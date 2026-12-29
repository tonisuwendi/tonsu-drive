import { SystemBarsModal } from '../../../components/ui/SystemBarsModal';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import { formatDisplayMetadata } from '../mediaDisplayFormatter';
import {
  useMusicCollectionsContext,
  useMusicFeedback,
  useMusicSession,
} from '../MusicContext';
import { useMusicLayout } from '../musicLayout';
import { MusicIcon, type MusicIconName } from './MusicIcon';
import { TrackArtwork } from './TrackArtwork';

type SheetAction = {
  id: string;
  label: string;
  icon: MusicIconName;
  accent?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function TrackActionSheet() {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();
  const session = useMusicSession();
  const collections = useMusicCollectionsContext();
  const feedback = useMusicFeedback();

  const target = feedback.actionTarget;
  const snapshot = target?.snapshot;

  const formatted = useMemo(
    () =>
      snapshot
        ? formatDisplayMetadata({
            title: snapshot.title,
            artist: snapshot.artist,
            album: snapshot.album,
            filename: snapshot.filename,
          })
        : null,
    [snapshot],
  );

  if (!target || !snapshot || !formatted) return null;

  const favorited = collections.isFavorited(
    snapshot.mediaId,
    snapshot.sourceId,
  );
  const playlistCtx = target.playlistContext;
  const ref = { mediaId: snapshot.mediaId, sourceId: snapshot.sourceId };

  const actions: SheetAction[] = [
    {
      id: 'play-next',
      label: 'Play Next',
      icon: 'playNext',
      disabled: !target.available,
      onPress: () => {
        feedback.closeTrackActions();
        session.controls.playNext(ref);
      },
    },
    {
      id: 'add-queue',
      label: 'Add to Queue',
      icon: 'queue',
      disabled: !target.available,
      onPress: () => {
        feedback.closeTrackActions();
        session.controls.addToQueue(ref);
      },
    },
    {
      id: 'add-playlist',
      label: 'Add to Playlist',
      icon: 'playlistAdd',
      onPress: () => {
        feedback.openPlaylistPicker(snapshot);
      },
    },
    {
      id: 'toggle-favorite',
      label: favorited ? 'Remove from Favorites' : 'Add to Favorites',
      icon: favorited ? 'heartFilled' : 'heart',
      accent: favorited,
      onPress: async () => {
        feedback.closeTrackActions();
        const res = await collections.toggleFavorite(snapshot);
        if (res.ok) {
          feedback.showToast(
            res.favorited ? 'Added to Favorites' : 'Removed from Favorites',
          );
        } else {
          feedback.showToast('Unable to update Favorites');
        }
      },
    },
  ];

  if (playlistCtx && playlistCtx.total > 1) {
    if (playlistCtx.index > 0) {
      actions.push({
        id: 'move-up',
        label: 'Move Up in Playlist',
        icon: 'back',
        onPress: async () => {
          feedback.closeTrackActions();
          await collections.reorderPlaylist(
            playlistCtx.playlistId,
            playlistCtx.index,
            playlistCtx.index - 1,
          );
        },
      });
    }
    if (playlistCtx.index < playlistCtx.total - 1) {
      actions.push({
        id: 'move-down',
        label: 'Move Down in Playlist',
        icon: 'forward',
        onPress: async () => {
          feedback.closeTrackActions();
          await collections.reorderPlaylist(
            playlistCtx.playlistId,
            playlistCtx.index,
            playlistCtx.index + 1,
          );
        },
      });
    }
  }

  if (playlistCtx) {
    actions.push({
      id: 'remove-playlist',
      label: `Remove from ${playlistCtx.playlistName}`,
      icon: 'trash',
      destructive: true,
      onPress: async () => {
        feedback.closeTrackActions();
        const ok = await collections.removeFromPlaylist(
          playlistCtx.playlistId,
          snapshot.mediaId,
          snapshot.sourceId,
        );
        if (ok) feedback.showToast('Removed from playlist');
      },
    });
  }

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(16, 24, 36, 0.09)';
  const rowPressedBg = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.05)';
  const dangerColor = dark ? '#FF9A9F' : '#B3263B';

  return (
    <SystemBarsModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={feedback.closeTrackActions}
    >
      <View style={[styles.backdrop, layout.isNarrow && styles.backdropNarrow]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close track actions"
          style={StyleSheet.absoluteFill}
          onPress={feedback.closeTrackActions}
        />

        <View
          testID="track-action-sheet"
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: hairline,
            },
          ]}
        >
          {/* Compact Track Header */}
          <View style={[styles.header, { borderBottomColor: hairline }]}>
            <TrackArtwork
              mediaId={snapshot.mediaId}
              sourceId={snapshot.sourceId}
              kind={snapshot.kind}
              size={46}
              borderRadius={9}
            />
            <View style={styles.headerMeta}>
              <AppText numberOfLines={1} style={styles.headerTitle}>
                {formatted.title}
              </AppText>
              {(formatted.artist || !target.available) && (
                <AppText variant="caption" muted numberOfLines={1}>
                  {!target.available ? 'Storage unavailable' : formatted.artist}
                </AppText>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={feedback.closeTrackActions}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* Action List */}
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.list}
          >
            {actions.map(action => {
              const iconColor = action.destructive
                ? dangerColor
                : action.accent
                ? colors.accent
                : colors.textPrimary;
              const isRotatedVertical =
                action.id === 'move-up' || action.id === 'move-down';
              return (
                <Pressable
                  key={action.id}
                  testID={`track-action-${action.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  accessibilityState={{ disabled: action.disabled }}
                  disabled={action.disabled}
                  onPress={action.onPress}
                  style={({ pressed }) => [
                    styles.actionRow,
                    layout.isNarrow && styles.actionRowNarrow,
                    pressed && { backgroundColor: rowPressedBg },
                    action.disabled && styles.disabledRow,
                  ]}
                >
                  <View
                    style={
                      isRotatedVertical ? styles.verticalChevron : undefined
                    }
                  >
                    <MusicIcon name={action.icon} size={20} color={iconColor} />
                  </View>
                  <AppText
                    numberOfLines={1}
                    style={[
                      styles.actionLabel,
                      {
                        color: action.destructive
                          ? dangerColor
                          : colors.textPrimary,
                      },
                    ]}
                  >
                    {action.label}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </SystemBarsModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 8, 16, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  backdropNarrow: {
    padding: spacing.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 24px 56px rgba(0, 0, 0, 0.42)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.md,
    gap: spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
  },
  closeButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingVertical: spacing.xs,
  },
  actionRow: {
    minHeight: 54,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  actionRowNarrow: {
    paddingHorizontal: spacing.md,
  },
  actionLabel: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  verticalChevron: {
    transform: [{ rotate: '90deg' }],
  },
  disabledRow: {
    opacity: 0.36,
  },
  pressed: {
    opacity: 0.72,
  },
});
