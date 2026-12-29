import {
  Platform,
  Pressable,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  View,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import type { VideoAspect } from '../settings/preferences';

export type VideoGestureEvent =
  | { kind: 'tap' | 'hide' | 'forward' | 'backward' | 'brightnessUnavailable' }
  | { kind: 'brightness' | 'dim'; percent: number }
  | { kind: 'volume'; percent: number; volumeDetail?: string }
  | { kind: 'volumeUnavailable'; volumeDetail?: string }
  | { kind: 'seek'; targetMs: number; deltaMs: number; durationMs: number };

type NativeVideoSurfaceProps = ViewProps & {
  active?: boolean;
  aspect?: VideoAspect;
  interactionEnabled?: boolean;
  gesturesEnabled?: boolean;
  subtitleInset?: number;
  onVideoGesture?: (event: NativeSyntheticEvent<VideoGestureEvent>) => void;
};

const VIEW_NAME = 'TonsuVideoSurface';

const NativeTonsuVideoSurface =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(VIEW_NAME)
    ? requireNativeComponent<NativeVideoSurfaceProps>(VIEW_NAME)
    : null;

export type VideoSurfaceViewProps = {
  active?: boolean;
  aspect?: VideoAspect;
  interactionEnabled?: boolean;
  gesturesEnabled?: boolean;
  subtitleInset?: number;
  controlsLabel?: string;
  onStageTap?: () => void;
  onVideoGesture?: (event: NativeSyntheticEvent<VideoGestureEvent>) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Hardware-accelerated surface bound to the service-owned ExoPlayer. */
export function VideoSurfaceView({
  active = true,
  aspect = 'fit',
  interactionEnabled = false,
  gesturesEnabled = true,
  subtitleInset = 0,
  controlsLabel,
  onStageTap,
  onVideoGesture,
  style,
  testID,
}: VideoSurfaceViewProps) {
  if (!NativeTonsuVideoSurface) {
    return (
      <View
        testID={testID ?? 'video-surface-fallback'}
        style={[styles.surface, style]}
      >
        {interactionEnabled && onStageTap && (
          <Pressable
            testID="video-stage-tap"
            accessibilityRole="button"
            accessibilityLabel={controlsLabel}
            onPress={onStageTap}
            style={StyleSheet.absoluteFill}
          />
        )}
      </View>
    );
  }
  return (
    <NativeTonsuVideoSurface
      testID={testID ?? 'tonsu-video-surface'}
      active={active}
      aspect={aspect}
      interactionEnabled={interactionEnabled}
      gesturesEnabled={gesturesEnabled}
      subtitleInset={subtitleInset}
      accessible={interactionEnabled}
      accessibilityRole={interactionEnabled ? 'button' : undefined}
      accessibilityLabel={controlsLabel}
      onVideoGesture={onVideoGesture}
      style={[styles.surface, style]}
    />
  );
}

const styles = StyleSheet.create({
  surface: { backgroundColor: '#000000' },
});
