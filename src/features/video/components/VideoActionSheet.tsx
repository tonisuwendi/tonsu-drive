import { SystemBarsModal } from '../../../components/ui/SystemBarsModal';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import type { MediaEntry } from '../../media-library/mediaLibrary';
import {
  MusicIcon,
  type MusicIconName,
} from '../../music/components/MusicIcon';
import { playbackRef } from '../../playback/playback';
import {
  useVideoFeedback,
  useVideoLibrary,
  useVideoSession,
} from '../VideoContext';
import { videoDisplayTitle, videoSecondaryMeta } from '../videoFormat';
import { VideoThumbnail } from './VideoThumbnail';

type ActionItem = {
  id: string;
  label: string;
  icon: MusicIconName;
  disabled?: boolean;
  onPress: () => void;
};

type Props = {
  onPlayVideo: (entry: MediaEntry) => void;
  onListenAsAudio: (entry: MediaEntry) => void;
};

export function VideoActionSheet({ onPlayVideo, onListenAsAudio }: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const session = useVideoSession();
  const library = useVideoLibrary();
  const feedback = useVideoFeedback();

  const target = feedback.actionTarget;
  const title = useMemo(
    () => (target ? videoDisplayTitle(target.title, target.filename) : ''),
    [target],
  );
  const secondary = useMemo(
    () =>
      target
        ? videoSecondaryMeta(target, library.sourceName(target.sourceId))
        : null,
    [library, target],
  );

  if (!target) return null;

  const ref = playbackRef(target);
  const canAudio = target.hasAudio !== false;

  const actions: ActionItem[] = [
    {
      id: 'play',
      label: 'Play',
      icon: 'play',
      onPress: () => {
        feedback.closeVideoActions();
        onPlayVideo(target);
      },
    },
    {
      id: 'play-next',
      label: 'Play Next',
      icon: 'playNext',
      onPress: () => {
        feedback.closeVideoActions();
        session.controls.playNext(ref);
      },
    },
    {
      id: 'add-queue',
      label: 'Add to Queue',
      icon: 'queue',
      onPress: () => {
        feedback.closeVideoActions();
        session.controls.addToQueue(ref);
      },
    },
    {
      id: 'listen-audio',
      label: canAudio ? 'Listen as Audio' : 'Listen as Audio (No audio track)',
      icon: 'headphones',
      disabled: !canAudio,
      onPress: () => {
        feedback.closeVideoActions();
        onListenAsAudio(target);
      },
    },
  ];

  const hairline = dark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(16, 24, 36, 0.09)';
  const rowPressedBg = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.05)';

  return (
    <SystemBarsModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={feedback.closeVideoActions}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close video actions"
          style={StyleSheet.absoluteFill}
          onPress={feedback.closeVideoActions}
        />

        <View
          testID="video-action-sheet"
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: hairline },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: hairline }]}>
            <VideoThumbnail
              mediaId={target.id}
              sourceId={target.sourceId}
              durationMs={target.duration}
              decodeSize={240}
              showDuration={false}
              borderRadius={8}
              style={styles.thumb}
            />
            <View style={styles.headerMeta}>
              <AppText numberOfLines={1} style={styles.headerTitle}>
                {title}
              </AppText>
              {secondary && (
                <AppText variant="caption" muted numberOfLines={1}>
                  {secondary}
                </AppText>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={feedback.closeVideoActions}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressed,
              ]}
            >
              <MusicIcon name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.list}>
            {actions.map(action => (
              <Pressable
                key={action.id}
                testID={`video-action-${action.id}`}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                accessibilityState={{ disabled: action.disabled }}
                disabled={action.disabled}
                onPress={action.onPress}
                style={({ pressed }) => [
                  styles.actionRow,
                  pressed && { backgroundColor: rowPressedBg },
                  action.disabled && styles.disabledRow,
                ]}
              >
                <MusicIcon
                  name={action.icon}
                  size={20}
                  color={
                    action.disabled ? colors.textMuted : colors.textPrimary
                  }
                />
                <AppText
                  numberOfLines={1}
                  style={[
                    styles.actionLabel,
                    {
                      color: action.disabled
                        ? colors.textMuted
                        : colors.textPrimary,
                    },
                  ]}
                >
                  {action.label}
                </AppText>
              </Pressable>
            ))}
          </View>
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
  sheet: {
    width: '100%',
    maxWidth: 460,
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
  thumb: {
    width: 72,
    height: 41,
    flexShrink: 0,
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
  actionLabel: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  disabledRow: {
    opacity: 0.42,
  },
  pressed: {
    opacity: 0.72,
  },
});
