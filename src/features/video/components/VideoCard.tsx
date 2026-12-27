import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import type { MediaEntry } from '../../media-library/mediaLibrary';
import { MusicIcon } from '../../music/components/MusicIcon';
import {
  formatVideoDuration,
  videoDisplayTitle,
  videoSecondaryMeta,
} from '../videoFormat';
import { VideoThumbnail } from './VideoThumbnail';

export const VIDEO_LIST_ROW_HEIGHT = 86;

type CardProps = {
  entry: MediaEntry;
  loadArtwork?: boolean;
  sourceName?: string | null;
  active: boolean;
  playing: boolean;
  width?: number;
  onPress: (entry: MediaEntry) => void;
  onMorePress: (entry: MediaEntry) => void;
};

function VideoGridCardComponent({
  entry,
  loadArtwork,
  sourceName,
  active,
  playing,
  width,
  onPress,
  onMorePress,
}: CardProps) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';

  const title = useMemo(
    () => videoDisplayTitle(entry.title, entry.filename),
    [entry.filename, entry.title],
  );
  const secondary = useMemo(
    () => videoSecondaryMeta(entry, sourceName),
    [entry, sourceName],
  );

  const pressedBg = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.045)';

  return (
    <Pressable
      testID={`video-grid-item-${entry.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Play video ${title}`}
      accessibilityState={{ selected: active }}
      onPress={() => onPress(entry)}
      style={({ pressed }) => [
        styles.gridCard,
        width !== undefined && { width },
        pressed && { backgroundColor: pressedBg },
      ]}
    >
      <View
        style={[
          styles.thumbWrap,
          active && [styles.thumbWrapActive, { borderColor: colors.accent }],
        ]}
      >
        <VideoThumbnail
          mediaId={entry.id}
          loadArtwork={loadArtwork}
          sourceId={entry.sourceId}
          durationMs={entry.duration}
          decodeSize={512}
          borderRadius={radius.md - 2}
          style={styles.gridThumb}
        />
        {active && (
          <View style={[styles.activePill, { backgroundColor: colors.accent }]}>
            <AppText
              variant="caption"
              style={[styles.activePillText, { color: colors.accentContrast }]}
            >
              {playing ? 'Playing' : 'Paused'}
            </AppText>
          </View>
        )}
      </View>

      <View style={styles.gridFooter}>
        <View style={styles.gridMeta}>
          <AppText
            numberOfLines={2}
            style={[styles.gridTitle, active && { color: colors.accent }]}
          >
            {title}
          </AppText>
          {secondary && (
            <AppText
              variant="caption"
              muted
              numberOfLines={1}
              style={styles.secondaryText}
            >
              {secondary}
            </AppText>
          )}
        </View>

        <Pressable
          testID={`video-more-${entry.id}`}
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${title}`}
          hitSlop={6}
          onPress={e => {
            e.stopPropagation();
            onMorePress(entry);
          }}
          style={({ pressed }) => [
            styles.moreButton,
            pressed && { backgroundColor: pressedBg },
          ]}
        >
          <MusicIcon name="more" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>
    </Pressable>
  );
}

export const VideoGridCard = memo(VideoGridCardComponent);

function VideoListRowComponent({
  entry,
  loadArtwork,
  sourceName,
  active,
  playing,
  onPress,
  onMorePress,
}: Omit<CardProps, 'width'>) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';

  const title = useMemo(
    () => videoDisplayTitle(entry.title, entry.filename),
    [entry.filename, entry.title],
  );
  const secondary = useMemo(
    () => videoSecondaryMeta(entry, sourceName),
    [entry, sourceName],
  );
  const durationLabel = formatVideoDuration(entry.duration);

  const pressedBg = dark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(16, 24, 36, 0.045)';
  const activeBg = dark
    ? 'rgba(255, 255, 255, 0.05)'
    : 'rgba(16, 24, 36, 0.04)';
  const divider = dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(16, 24, 36, 0.07)';

  return (
    <Pressable
      testID={`video-list-item-${entry.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Play video ${title}`}
      accessibilityState={{ selected: active }}
      onPress={() => onPress(entry)}
      style={({ pressed }) => [
        styles.listRow,
        active && { backgroundColor: activeBg },
        pressed && { backgroundColor: pressedBg },
      ]}
    >
      {active && (
        <View
          style={[styles.listActiveBar, { backgroundColor: colors.accent }]}
        />
      )}

      <VideoThumbnail
        mediaId={entry.id}
        loadArtwork={loadArtwork}
        sourceId={entry.sourceId}
        durationMs={entry.duration}
        decodeSize={240}
        showDuration={false}
        borderRadius={10}
        style={styles.listThumb}
      />

      <View style={[styles.listContent, { borderBottomColor: divider }]}>
        <View style={styles.listMeta}>
          <AppText
            numberOfLines={2}
            style={[styles.listTitle, active && { color: colors.accent }]}
          >
            {title}
          </AppText>
          {(secondary || active) && (
            <AppText
              variant="caption"
              muted
              numberOfLines={1}
              style={styles.secondaryText}
            >
              {[active ? (playing ? 'Playing' : 'Paused') : null, secondary]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          )}
        </View>

        {durationLabel && (
          <AppText variant="caption" muted style={styles.listDuration}>
            {durationLabel}
          </AppText>
        )}

        <Pressable
          testID={`video-more-${entry.id}`}
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${title}`}
          hitSlop={6}
          onPress={e => {
            e.stopPropagation();
            onMorePress(entry);
          }}
          style={({ pressed }) => [
            styles.listMoreButton,
            pressed && { backgroundColor: pressedBg },
          ]}
        >
          <MusicIcon name="more" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>
    </Pressable>
  );
}

export const VideoListRow = memo(VideoListRowComponent);

const styles = StyleSheet.create({
  gridCard: {
    borderRadius: radius.md,
    padding: 4,
    gap: spacing.xs + 2,
  },
  thumbWrap: {
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  thumbWrapActive: {
    borderWidth: 2,
  },
  gridThumb: {
    width: '100%',
  },
  activePill: {
    position: 'absolute',
    left: 8,
    top: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activePillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  gridFooter: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 4,
    gap: spacing.xxs,
  },
  gridMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  gridTitle: {
    fontSize: 14.5,
    lineHeight: 19,
    fontWeight: '600',
  },
  secondaryText: {
    fontSize: 12,
    lineHeight: 16,
  },
  moreButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -4,
    marginRight: -4,
    flexShrink: 0,
  },
  listRow: {
    height: VIDEO_LIST_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    gap: spacing.md,
  },
  listActiveBar: {
    position: 'absolute',
    left: 0,
    top: 14,
    bottom: 14,
    width: 3,
    borderRadius: 2,
  },
  listThumb: {
    width: 116,
    height: 65,
    flexShrink: 0,
  },
  listContent: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listMeta: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  listTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },
  listDuration: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  listMoreButton: {
    width: touchTarget.minimum,
    height: touchTarget.minimum,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
