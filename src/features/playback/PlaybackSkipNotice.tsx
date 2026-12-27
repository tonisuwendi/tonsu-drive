import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { friendlyPlaybackError } from '../music/musicFormat';
import type { PlaybackSkip } from './playback';
import { radius, spacing, touchTarget } from '../../design-system/tokens';

// Dashboard, Music and Video observe the same event. Remember the most recent
// displayed event across screen changes without keeping a playback listener alive.
let displayedId: string | undefined;

export function PlaybackSkipNotice({
  notice,
  visible,
  bottom,
}: {
  notice?: PlaybackSkip;
  visible: boolean;
  bottom: number;
}) {
  const { colors } = useTheme();
  const id = notice?.id;
  const [showing, setShowing] = useState<string>();
  useEffect(() => {
    if (!visible || !id || displayedId === id) {
      setShowing(undefined);
      return;
    }
    let hide: ReturnType<typeof setTimeout> | undefined;
    const show = setTimeout(() => {
      if (displayedId === id) return;
      displayedId = id;
      setShowing(id);
      hide = setTimeout(() => setShowing(undefined), 4500);
    }, 250);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [id, visible]);

  if (!visible || !notice || id !== showing) return null;
  const reason =
    notice.code === 'unknown'
      ? 'Unable to play this file.'
      : friendlyPlaybackError({ code: notice.code, message: '' });
  return (
    <View pointerEvents="box-none" style={[styles.overlay, { bottom }]}>
      <View
        style={[
          styles.notice,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.message}>
          <AppText
            accessibilityLiveRegion="polite"
            variant="label"
            numberOfLines={1}
            style={styles.title}
          >
            {notice.title
              ? `Skipped “${notice.title}”`
              : 'Skipped a media item'}
          </AppText>
          <View style={styles.detailRow}>
            <AppText variant="caption" muted style={styles.reason}>
              {reason}
            </AppText>
            {notice.count > 1 && (
              <AppText variant="caption" muted>
                {`+${notice.count - 1} more`}
              </AppText>
            )}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss playback notice"
          onPress={() => setShowing(undefined)}
          style={styles.dismiss}
        >
          <AppText variant="label" style={{ color: colors.accent }}>
            Dismiss
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    alignItems: 'center',
    zIndex: 20,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingLeft: spacing.md,
    maxWidth: 560,
  },
  message: { flexShrink: 1, minWidth: 0, paddingVertical: spacing.sm },
  title: { fontSize: 16 },
  detailRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  reason: { flexShrink: 1 },
  dismiss: {
    minHeight: touchTarget.minimum,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
});
