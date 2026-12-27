import { memo, useState } from 'react';
import {
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius } from '../../../design-system/tokens';
import { MusicIcon } from '../../music/components/MusicIcon';
import { useTrackArtwork } from '../../music/useTrackArtwork';
import { formatVideoDuration } from '../videoFormat';

type Props = {
  mediaId: string;
  loadArtwork?: boolean;
  sourceId?: string | null;
  durationMs?: number | null;
  /** Target decode size: 512 for grid cards, 240 for list/queue thumbnails, 640 for hero surfaces. */
  decodeSize?: 240 | 512 | 640;
  borderRadius?: number;
  showDuration?: boolean;
  resizeMode?: 'cover' | 'contain';
  style?: StyleProp<ViewStyle>;
};

/**
 * 16:9 video thumbnail with lazy bounded native decoding and an original
 * automotive video-frame placeholder (never uses the Tonsu Music vinyl fallback).
 */
function VideoThumbnailComponent({
  mediaId,
  loadArtwork,
  sourceId,
  durationMs,
  decodeSize = 512,
  borderRadius = radius.sm,
  showDuration = true,
  resizeMode = 'cover',
  style,
}: Props) {
  const { mode } = useTheme();
  const dark = mode === 'dark';
  const { artwork, loading } = useTrackArtwork(mediaId, sourceId, {
    maxSize: decodeSize,
    enabled: loadArtwork,
    includePalette: false,
  });
  const [failedUri, setFailedUri] = useState<string>();

  const uri = artwork?.uri && failedUri !== artwork.uri ? artwork.uri : null;
  const durationLabel = showDuration ? formatVideoDuration(durationMs) : null;

  const placeholderBg = dark ? '#121926' : '#DCE4EF';
  const frameStroke = dark
    ? 'rgba(255, 255, 255, 0.10)'
    : 'rgba(16, 24, 36, 0.12)';
  const glyphBg = dark
    ? 'rgba(255, 255, 255, 0.065)'
    : 'rgba(16, 24, 36, 0.065)';
  const glyphColor = dark
    ? 'rgba(245, 247, 250, 0.46)'
    : 'rgba(16, 24, 36, 0.40)';
  const isCompact = decodeSize <= 240;

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.frame,
        {
          borderRadius,
          backgroundColor: placeholderBg,
          borderColor: frameStroke,
        },
        style,
      ]}
    >
      {uri ? (
        <Image
          accessible={false}
          source={{ uri }}
          resizeMethod="resize"
          resizeMode={resizeMode}
          fadeDuration={140}
          onError={() => setFailedUri(uri)}
          style={styles.image}
        />
      ) : (
        <View
          testID={loading ? 'video-thumb-loading' : 'video-thumb-placeholder'}
          style={styles.placeholder}
        >
          <View
            style={[
              styles.placeholderGlyph,
              isCompact && styles.placeholderGlyphCompact,
              loading ? styles.placeholderLoading : styles.placeholderIdle,
              {
                backgroundColor: glyphBg,
                borderColor: frameStroke,
              },
            ]}
          >
            <MusicIcon
              name="videoAudio"
              size={isCompact ? 18 : 26}
              color={glyphColor}
            />
          </View>
        </View>
      )}

      {durationLabel && (
        <View style={styles.durationPill}>
          <AppText variant="caption" style={styles.durationText}>
            {durationLabel}
          </AppText>
        </View>
      )}
    </View>
  );
}

export const VideoThumbnail = memo(VideoThumbnailComponent);

const styles = StyleSheet.create({
  frame: {
    aspectRatio: 16 / 9,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  image: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderGlyph: {
    width: 48,
    height: 48,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderGlyphCompact: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  placeholderLoading: {
    opacity: 0.45,
  },
  placeholderIdle: {
    opacity: 0.92,
  },
  durationPill: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(5, 9, 16, 0.80)',
  },
  durationText: {
    color: '#F5F7FA',
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
