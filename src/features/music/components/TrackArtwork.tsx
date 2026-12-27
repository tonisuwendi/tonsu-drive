import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Image,
  Platform,
  processColor,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  View,
  type ViewProps,
} from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import type { MediaKind } from '../../media-library/mediaLibrary';
import { fallbackArtworkColors } from '../ambientPalette';
import { useTrackArtwork } from '../useTrackArtwork';
import { MusicIcon } from './MusicIcon';

type NativeVinylProps = ViewProps & {
  palette: {
    primary: ReturnType<typeof processColor>;
    secondary: ReturnType<typeof processColor>;
  };
  darkTheme: boolean;
  hero: boolean;
  spinning: boolean;
  reducedMotion: boolean;
  trackKey: string;
};

const VIEW_NAME = 'TonsuVinylArtwork';
const NativeVinylArtwork =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(VIEW_NAME)
    ? requireNativeComponent<NativeVinylProps>(VIEW_NAME)
    : null;

type Props = {
  loadArtwork?: boolean;
  mediaId?: string | null;
  sourceId?: string | null;
  kind?: MediaKind | null;
  size: number;
  /** Optional explicit width/height override (e.g. 16:9 landscape artwork for audio-from-video). */
  width?: number;
  height?: number;
  borderRadius: number;
  hero?: boolean;
  /** Only active fallback hero artwork in Now Playing should spin. */
  spinning?: boolean;
  artworkUri?: string | null;
  reducedMotion?: boolean;
};

function TrackArtworkComponent({
  loadArtwork,
  mediaId,
  sourceId,
  kind,
  size,
  width: explicitWidth,
  height: explicitHeight,
  borderRadius,
  hero = false,
  spinning = false,
  artworkUri: providedUri,
  reducedMotion = false,
}: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const frameWidth = explicitWidth ?? size;
  const frameHeight = explicitHeight ?? size;
  const isLandscapeVideo = hero && kind === 'video' && frameWidth > frameHeight;

  const shouldFetch = providedUri === undefined && Boolean(mediaId);
  const { artwork } = useTrackArtwork(
    shouldFetch ? mediaId : null,
    shouldFetch ? sourceId : null,
    {
      maxSize: isLandscapeVideo ? 640 : hero ? 512 : 240,
      includePalette: false,
      enabled: loadArtwork,
    },
  );

  const uri = providedUri !== undefined ? providedUri : artwork?.uri ?? null;
  const [imageError, setImageError] = useState(false);
  const [appActive, setAppActive] = useState(
    () => AppState.currentState === 'active',
  );
  const fade = useRef(new Animated.Value(uri ? 1 : 0)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setImageError(false);
  }, [uri, mediaId]);

  useEffect(() => {
    if (!hero) return;
    const sub = AppState.addEventListener('change', next => {
      setAppActive(next === 'active');
    });
    return () => sub.remove();
  }, [hero]);

  useEffect(() => {
    if (!hero || reducedMotion) {
      scale.setValue(1);
      return;
    }
    scale.setValue(0.97);
    const anim = Animated.timing(scale, {
      toValue: 1,
      duration: 280,
      useNativeDriver: true,
      isInteraction: false,
    });
    anim.start();
    return () => anim.stop();
  }, [hero, mediaId, reducedMotion, scale]);

  const showImage = Boolean(uri) && !imageError;
  const shouldSpin = Boolean(
    hero && spinning && !showImage && !reducedMotion && appActive,
  );

  const fallback = useMemo(
    () => fallbackArtworkColors(mediaId ?? undefined, mode, colors),
    [colors, mediaId, mode],
  );

  const vinylPalette = useMemo(
    () => ({
      primary: processColor(fallback.primaryHex),
      secondary: processColor(fallback.secondaryHex),
    }),
    [fallback.primaryHex, fallback.secondaryHex],
  );

  const onImageLoad = () => {
    if (reducedMotion) {
      fade.setValue(1);
      return;
    }
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
      isInteraction: false,
    }).start();
  };

  // Real embedded album artwork / video thumbnail: crisp framed rounded container
  if (showImage) {
    return (
      <Animated.View
        testID={
          isLandscapeVideo
            ? 'hero-video-artwork-frame'
            : hero
            ? 'hero-artwork-frame'
            : undefined
        }
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.imageFrame,
          dark ? styles.frameBorderDark : styles.frameBorderLight,
          {
            width: frameWidth,
            height: frameHeight,
            borderRadius,
            backgroundColor: colors.surfaceElevated,
            transform: hero ? [{ scale }] : undefined,
          },
          hero && (dark ? styles.heroShadowDark : styles.heroShadowLight),
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Image
            accessible={false}
            source={{ uri: uri! }}
            resizeMode="cover"
            resizeMethod="resize"
            fadeDuration={0}
            onLoad={onImageLoad}
            onError={() => setImageError(true)}
            style={styles.image}
          />
        </Animated.View>
      </Animated.View>
    );
  }

  // Video without available thumbnail in Now Playing: clean 16:9 landscape video placeholder
  // (never forces a landscape video frame into a spinning music vinyl fallback).
  if (isLandscapeVideo) {
    return (
      <Animated.View
        testID="hero-video-artwork-placeholder"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.imageFrame,
          dark ? styles.frameBorderDark : styles.frameBorderLight,
          {
            width: frameWidth,
            height: frameHeight,
            borderRadius,
            backgroundColor: dark ? '#121926' : '#DCE4EF',
            transform: [{ scale }],
          },
          dark ? styles.heroShadowDark : styles.heroShadowLight,
        ]}
      >
        <View
          style={[
            styles.videoPlaceholderGlyph,
            dark
              ? styles.videoPlaceholderGlyphDark
              : styles.videoPlaceholderGlyphLight,
          ]}
        >
          <MusicIcon
            name="videoAudio"
            size={36}
            color={
              dark ? 'rgba(245, 247, 250, 0.56)' : 'rgba(16, 24, 36, 0.44)'
            }
          />
        </View>
      </Animated.View>
    );
  }

  // Fallback artwork: floating precision-machined vinyl disc (no clunky square box!)
  const discSize = hero ? Math.round(size * 1.06) : size;
  return (
    <Animated.View
      testID={hero ? 'vinyl-disc-rotating' : undefined}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.vinylContainer,
        {
          width: discSize,
          height: discSize,
          transform: hero ? [{ scale }] : undefined,
        },
      ]}
    >
      {NativeVinylArtwork ? (
        <NativeVinylArtwork
          pointerEvents="none"
          style={styles.vinylCanvas}
          palette={vinylPalette}
          darkTheme={dark}
          hero={hero}
          spinning={shouldSpin}
          reducedMotion={reducedMotion}
          trackKey={mediaId ?? ''}
        />
      ) : (
        <View
          style={[
            styles.fallbackDisc,
            {
              width: Math.round(discSize * 0.9),
              height: Math.round(discSize * 0.9),
              borderRadius: Math.round(discSize * 0.45),
            },
          ]}
        >
          <View
            style={[
              styles.fallbackLabel,
              {
                width: Math.round(discSize * 0.34),
                height: Math.round(discSize * 0.34),
                borderRadius: Math.round(discSize * 0.17),
                backgroundColor: fallback.primaryHex,
              },
            ]}
          />
        </View>
      )}
    </Animated.View>
  );
}

export const TrackArtwork = memo(TrackArtworkComponent);

const styles = StyleSheet.create({
  imageFrame: {
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameBorderDark: {
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  frameBorderLight: {
    borderColor: 'rgba(16, 24, 36, 0.10)',
  },
  heroShadowDark: {
    boxShadow: '0 24px 56px rgba(0, 0, 0, 0.52)',
  },
  heroShadowLight: {
    boxShadow: '0 20px 44px rgba(16, 30, 56, 0.18)',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  vinylContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylCanvas: {
    width: '100%',
    height: '100%',
  },
  fallbackDisc: {
    backgroundColor: '#12161F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackLabel: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPlaceholderGlyph: {
    width: 72,
    height: 72,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPlaceholderGlyphDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  videoPlaceholderGlyphLight: {
    backgroundColor: 'rgba(16, 24, 36, 0.05)',
    borderColor: 'rgba(16, 24, 36, 0.10)',
  },
});
