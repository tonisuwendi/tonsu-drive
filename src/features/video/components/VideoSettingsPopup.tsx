import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import {
  MusicIcon,
  type MusicIconName,
} from '../../music/components/MusicIcon';
import {
  playback,
  videoSpeeds,
  type VideoTrack,
  type VideoTrackType,
} from '../../playback/playback';
import { useLauncherPreferences } from '../../settings/LauncherPreferencesProvider';
import { videoAspects } from '../../settings/preferences';
import { useVideoLibrary, useVideoSession } from '../VideoContext';
import {
  formatVideoDuration,
  videoCodecLabel,
  videoContainerLabel,
} from '../videoFormat';

export type VideoSettingsPage =
  | 'settings'
  | 'audio'
  | 'text'
  | 'aspect'
  | 'speed'
  | 'info';
export interface VideoSettingsRoute {
  page: VideoSettingsPage;
  fromSettings?: boolean;
}

const titles: Record<VideoSettingsPage, string> = {
  settings: 'Video settings',
  audio: 'Audio track',
  text: 'Subtitles',
  aspect: 'Aspect ratio',
  speed: 'Playback speed',
  info: 'Video information',
};

export const aspectLabels = { fit: 'Fit', fill: 'Fill', original: 'Original' };
export const speedLabel = (speed: number) => `${speed}×`;

function trackName(track: VideoTrack) {
  const language = track.language !== 'und' ? track.language : null;
  return [track.label, language && language !== track.label ? language : null]
    .filter(Boolean)
    .join(' · ');
}

function trackLabels(tracks: VideoTrack[], type: VideoTrackType) {
  const names = tracks.map(trackName);
  return names.map((name, index) => {
    if (!name)
      return `${type === 'audio' ? 'Audio track' : 'Subtitle'} ${index + 1}`;
    return names.indexOf(name) === names.lastIndexOf(name)
      ? name
      : `${name} · ${index + 1}`;
  });
}

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KiB', 'MiB', 'GiB', 'TiB'];
  const unit = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length,
  );
  return `${Number((bytes / 1024 ** unit).toFixed(1))} ${units[unit - 1]}`;
}

export function VideoSettingsPopup({
  page,
  goBack,
  dismiss,
  navigate,
}: {
  page: VideoSettingsPage;
  goBack: () => void;
  dismiss: () => void;
  navigate: (page: VideoSettingsPage) => void;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { preferences, setPreference } = useLauncherPreferences();
  const session = useVideoSession();
  const { sourceName } = useVideoLibrary();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(false);
  const { current, videoDetails, speed } = session;
  const audio = videoDetails?.audio ?? [];
  const text = videoDetails?.text ?? [];
  const audioLabels = trackLabels(audio, 'audio');
  const textLabels = trackLabels(text, 'text');
  const canSetSpeed = Boolean(
    current &&
      session.mode === 'video' &&
      session.surfaceReady &&
      session.status !== 'error' &&
      session.status !== 'sourceUnavailable',
  );

  const change = async (command: () => Promise<boolean>) => {
    if (pending) return;
    setPending(true);
    setFailure(false);
    try {
      setFailure(!(await command()));
    } catch {
      setFailure(true);
    } finally {
      setPending(false);
    }
  };

  const selectTrack = (type: VideoTrackType, id: string | null) => {
    if (current && videoDetails) {
      change(() =>
        playback.selectVideoTrack(
          current.entryId,
          videoDetails.version,
          type,
          id,
        ),
      );
    }
  };

  const open = (target: VideoSettingsPage) => () => navigate(target);
  const selectedAudio = audio.find(track => track.selected);
  const facts = [
    ['Filename', current?.filename],
    ['Storage', sourceName(current?.sourceId)],
    ['Duration', formatVideoDuration(session.duration)],
    [
      'Resolution',
      session.videoWidth && session.videoHeight
        ? `${session.videoWidth} × ${session.videoHeight}`
        : null,
    ],
    [
      'Container',
      videoContainerLabel(
        videoDetails?.container ?? current?.mime,
        current?.filename,
      ) ??
        videoDetails?.container ??
        current?.mime,
    ],
    ['File size', current?.size ? fileSize(current.size) : null],
    ['Video codec', videoCodecLabel(videoDetails?.videoCodec)],
    ['Audio codec', videoCodecLabel(selectedAudio?.codec)],
    [
      'Frame rate',
      videoDetails?.frameRate
        ? `${Number(videoDetails.frameRate.toFixed(3))} fps`
        : null,
    ],
    [
      'Audio tracks',
      videoDetails && audio.length ? audioLabels.join(', ') : null,
    ],
    [
      'Subtitle tracks',
      videoDetails && text.length ? textLabels.join(', ') : null,
    ],
  ];
  const info = facts.filter((fact): fact is [string, string] =>
    Boolean(fact[1]),
  );

  return (
    <View
      testID="video-settings-popup"
      accessibilityViewIsModal
      style={[
        styles.layer,
        {
          paddingTop: Math.max(insets.top, spacing.md),
          paddingBottom: Math.max(insets.bottom, spacing.md),
          paddingRight: Math.max(insets.right, spacing.lg),
          paddingLeft: insets.left,
        },
      ]}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={dismiss}
        accessible={false}
      />
      <View style={styles.panel}>
        <View style={styles.header}>
          {page !== 'settings' && (
            <Pressable
              testID="video-settings-back"
              style={styles.iconButton}
              onPress={goBack}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <MusicIcon name="back" size={20} color="#F5F7FA" />
            </Pressable>
          )}
          <AppText variant="heading" style={styles.title}>
            {titles[page]}
          </AppText>
          <Pressable
            testID="video-settings-close"
            style={styles.iconButton}
            onPress={dismiss}
            accessibilityRole="button"
            accessibilityLabel="Close video settings"
          >
            <MusicIcon name="close" size={19} color="#F5F7FA" />
          </Pressable>
        </View>

        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
          {page === 'settings' && (
            <>
              <SettingRow
                icon="headphones"
                label={titles.audio}
                value={
                  audioLabels[audio.findIndex(track => track.selected)] ??
                  'Unavailable'
                }
                disclose
                onPress={open('audio')}
              />
              <SettingRow
                glyph="CC"
                label={titles.text}
                value={
                  textLabels[text.findIndex(track => track.selected)] ?? 'Off'
                }
                disclose
                onPress={open('text')}
              />
              <SettingRow
                icon="videoAudio"
                label={titles.aspect}
                value={aspectLabels[preferences.videoAspect]}
                disclose
                onPress={open('aspect')}
              />
              <SettingRow
                icon="drive"
                label={titles.speed}
                value={speedLabel(speed)}
                disclose
                onPress={open('speed')}
              />
              <SettingRow
                icon="navigate"
                label="Gesture controls"
                value={preferences.videoGestures ? 'On' : 'Off'}
                role="switch"
                selected={preferences.videoGestures}
                accent={colors.accent}
                onPress={() =>
                  setPreference('videoGestures', !preferences.videoGestures)
                }
              />
              <SettingRow
                icon="headphones"
                label="Background Playback"
                description="Continue playing video audio when leaving the video player."
                value={preferences.videoBackgroundPlayback ? 'On' : 'Off'}
                role="switch"
                selected={preferences.videoBackgroundPlayback}
                accent={colors.accent}
                onPress={() =>
                  setPreference(
                    'videoBackgroundPlayback',
                    !preferences.videoBackgroundPlayback,
                  )
                }
              />
              <SettingRow
                glyph="i"
                label={titles.info}
                disclose
                onPress={open('info')}
              />
            </>
          )}

          {page === 'aspect' &&
            videoAspects.map(aspect => (
              <SettingRow
                key={aspect}
                label={aspectLabels[aspect]}
                role="radio"
                accent={colors.accent}
                selected={preferences.videoAspect === aspect}
                onPress={() => setPreference('videoAspect', aspect)}
              />
            ))}

          {page === 'speed' &&
            (canSetSpeed ? (
              videoSpeeds.map(option => (
                <SettingRow
                  key={option}
                  label={speedLabel(option)}
                  role="radio"
                  accent={colors.accent}
                  selected={option === speed}
                  disabled={pending}
                  onPress={() => {
                    if (current)
                      change(() =>
                        playback.setVideoSpeed(current.entryId, option),
                      );
                  }}
                />
              ))
            ) : (
              <Notice>
                Playback speed is available when a video is ready.
              </Notice>
            ))}

          {(page === 'audio' || page === 'text') && (
            <>
              {page === 'text' && (
                <SettingRow
                  label="Off"
                  role="radio"
                  accent={colors.accent}
                  disabled={pending || !videoDetails}
                  selected={!text.some(track => track.selected)}
                  onPress={() => selectTrack('text', null)}
                />
              )}
              {(page === 'audio' ? audio : text).map((track, index) => (
                <SettingRow
                  key={track.id}
                  label={(page === 'audio' ? audioLabels : textLabels)[index]}
                  role="radio"
                  accent={colors.accent}
                  selected={track.selected}
                  disabled={pending}
                  onPress={() => selectTrack(page, track.id)}
                />
              ))}
              {page === 'audio' && audio.length === 0 && (
                <Notice>No supported audio tracks available.</Notice>
              )}
              {page === 'text' && text.length === 0 && (
                <Notice>No supported embedded subtitles available.</Notice>
              )}
            </>
          )}

          {page === 'info' &&
            (info.length ? (
              info.map(([label, value]) => (
                <View key={label} style={styles.fact}>
                  <AppText variant="caption" style={styles.secondary}>
                    {label}
                  </AppText>
                  <AppText selectable style={styles.factValue}>
                    {value}
                  </AppText>
                </View>
              ))
            ) : (
              <Notice>Video information is unavailable.</Notice>
            ))}

          {failure && (
            <Notice>
              Unable to apply the selection. Try again when playback is ready.
            </Notice>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function Notice({ children }: { children: string }) {
  return <AppText style={styles.notice}>{children}</AppText>;
}

function SettingRow({
  label,
  description,
  value,
  icon,
  glyph,
  disclose,
  role = 'button',
  selected,
  accent,
  disabled,
  onPress,
}: {
  label: string;
  description?: string;
  value?: string;
  icon?: MusicIconName;
  glyph?: 'CC' | 'i';
  disclose?: boolean;
  role?: 'button' | 'switch' | 'radio';
  selected?: boolean;
  accent?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityHint={description}
      accessibilityLabel={
        role === 'switch' || !value ? label : `${label}, ${value}`
      }
      accessibilityState={{
        selected: role === 'radio' ? selected : undefined,
        checked: role === 'switch' ? selected : undefined,
        disabled,
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        selected && role === 'radio' && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      {icon && <MusicIcon name={icon} size={19} color="#CDD6E5" />}
      {glyph && (
        <View style={[styles.glyph, glyph === 'i' && styles.infoGlyph]}>
          <AppText style={styles.glyphText}>{glyph}</AppText>
        </View>
      )}
      <View style={styles.label}>
        <AppText
          style={[
            styles.labelText,
            selected && role === 'radio' && { color: accent },
          ]}
          numberOfLines={1}
        >
          {label}
        </AppText>
        {description && (
          <AppText variant="caption" style={styles.secondary}>
            {description}
          </AppText>
        )}
      </View>
      {value && (
        <AppText
          numberOfLines={1}
          variant="caption"
          style={[
            styles.secondary,
            styles.rowValue,
            selected && { color: accent },
          ]}
        >
          {value}
        </AppText>
      )}
      {disclose && <MusicIcon name="forward" size={16} color="#ADB9CA" />}
      {role === 'radio' && (
        <View
          style={[
            styles.radio,
            selected && { borderColor: accent, backgroundColor: accent },
          ]}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingLeft: spacing.md,
    backgroundColor: 'rgba(0, 0, 0, 0.26)',
  },
  panel: {
    width: 398,
    maxWidth: '100%',
    maxHeight: '100%',
    flexShrink: 1,
    backgroundColor: '#111824',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#2C394D',
    overflow: 'hidden',
  },
  header: {
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minHeight: touchTarget.comfortable,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#344054',
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: { color: '#F5F7FA', flex: 1, fontSize: 19 },
  iconButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  row: {
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget.minimum,
  },
  glyph: {
    width: 19,
    height: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: '#CDD6E5',
    borderWidth: 1,
    borderRadius: 3,
  },
  infoGlyph: { height: 19, borderRadius: 10 },
  glyphText: {
    color: '#CDD6E5',
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
  },
  selected: { backgroundColor: 'rgba(255, 255, 255, 0.07)' },
  pressed: { backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  label: { flex: 1, minWidth: 0 },
  labelText: { color: '#F5F7FA', fontWeight: '500' },
  secondary: { color: '#ADB9CA' },
  rowValue: { maxWidth: '48%', textAlign: 'right' },
  radio: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#67758C',
  },
  fact: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: 1 },
  factValue: { color: '#F5F7FA' },
  notice: { padding: spacing.md, color: '#C9D1DF', fontSize: 14 },
});
