import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import type { MediaEntry } from '../../media-library/mediaLibrary';
import {
  entryDisplayMetadata,
  formatDurationMs,
  trackSubtitle,
} from '../musicFormat';
import { useMusicLayout } from '../musicLayout';
import { MusicIcon } from './MusicIcon';
import { TrackArtwork } from './TrackArtwork';

export const TRACK_ROW_HEIGHT = 68;

type Props = {
  entry: MediaEntry;
  loadArtwork?: boolean;
  active: boolean;
  playing: boolean;
  onPress: (entry: MediaEntry) => void;
  onMorePress?: (entry: MediaEntry) => void;
};

function TrackRowComponent({
  entry,
  loadArtwork,
  active,
  playing,
  onPress,
  onMorePress,
}: Props) {
  const { colors, mode } = useTheme();
  const { isNarrow } = useMusicLayout();
  const formatted = entryDisplayMetadata(entry);
  const title = formatted.title;
  const subtitle = trackSubtitle(entry);
  const duration = formatDurationMs(entry.duration);

  const activeBg =
    mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(16, 24, 36, 0.06)';
  const pressedBg =
    mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(16, 24, 36, 0.05)';
  const dividerColor =
    mode === 'dark' ? 'rgba(255, 255, 255, 0.07)' : 'rgba(16, 24, 36, 0.07)';

  return (
    <View style={[styles.rowShell, active && { backgroundColor: activeBg }]}>
      {active && (
        <View style={[styles.activeBar, { backgroundColor: colors.accent }]} />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        accessibilityState={{ selected: active }}
        onPress={() => onPress(entry)}
        style={({ pressed }) => [
          styles.mainArea,
          isNarrow && styles.mainAreaNarrow,
          pressed && { backgroundColor: pressedBg },
        ]}
      >
        <View style={[styles.artWrap, isNarrow && styles.artWrapNarrow]}>
          <TrackArtwork
            mediaId={entry.id}
            loadArtwork={loadArtwork}
            sourceId={entry.sourceId}
            kind={entry.kind}
            size={isNarrow ? 44 : 46}
            borderRadius={isNarrow ? 8 : 9}
          />
        </View>

        <View
          style={[
            styles.content,
            isNarrow && styles.contentNarrow,
            { borderBottomColor: dividerColor },
          ]}
        >
          <View style={styles.meta}>
            <AppText
              numberOfLines={1}
              style={[
                styles.title,
                active && styles.activeTitle,
                active && { color: colors.accent },
              ]}
            >
              {title}
            </AppText>
            {subtitle && (
              <AppText
                variant="caption"
                muted
                numberOfLines={1}
                style={styles.subtitle}
              >
                {subtitle}
              </AppText>
            )}
          </View>

          <View style={[styles.trailing, isNarrow && styles.trailingNarrow]}>
            {active && (
              <View
                style={[
                  styles.liveBadge,
                  isNarrow && styles.liveBadgeNarrow,
                  mode === 'dark'
                    ? styles.liveBadgeDark
                    : styles.liveBadgeLight,
                  { borderColor: colors.glassBorderActive },
                ]}
              >
                <MusicIcon
                  name={playing ? 'pause' : 'play'}
                  size={11}
                  color={colors.accent}
                />
                {!isNarrow && (
                  <AppText
                    variant="caption"
                    style={[styles.liveBadgeText, { color: colors.accent }]}
                  >
                    {playing ? 'Playing' : 'Paused'}
                  </AppText>
                )}
              </View>
            )}
            {duration && (
              <AppText
                variant="caption"
                muted
                style={[styles.duration, active && { color: colors.accent }]}
              >
                {duration}
              </AppText>
            )}
          </View>
        </View>
      </Pressable>

      {/* Sibling overflow menu button so tapping it never accidentally starts playback */}
      {onMorePress && (
        <Pressable
          testID={`track-more-${entry.id}`}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${title}`}
          onPress={() => onMorePress(entry)}
          style={({ pressed }) => [
            styles.moreButton,
            isNarrow && styles.moreButtonNarrow,
            { borderBottomColor: dividerColor },
            pressed && { backgroundColor: pressedBg },
          ]}
        >
          <MusicIcon name="more" size={18} color={colors.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

export const TrackRow = memo(TrackRowComponent);

const styles = StyleSheet.create({
  rowShell: {
    height: TRACK_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3.5,
    borderRadius: 2,
    zIndex: 1,
  },
  mainArea: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
  },
  mainAreaNarrow: {
    paddingLeft: spacing.sm,
  },
  artWrap: {
    marginRight: spacing.sm + 2,
  },
  artWrapNarrow: {
    marginRight: spacing.sm,
  },
  content: {
    flex: 1,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingRight: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  contentNarrow: {
    gap: spacing.xs,
    paddingRight: spacing.xxs,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  activeTitle: {
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  trailingNarrow: {
    gap: spacing.xs,
  },
  liveBadge: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  liveBadgeNarrow: {
    width: 26,
    paddingHorizontal: 0,
    gap: 0,
  },
  liveBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  liveBadgeDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  liveBadgeLight: {
    backgroundColor: 'rgba(16, 24, 36, 0.05)',
  },
  duration: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    minWidth: 38,
    textAlign: 'right',
  },
  moreButton: {
    width: touchTarget.minimum,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginRight: spacing.xs,
  },
  moreButtonNarrow: {
    marginRight: 0,
  },
});
