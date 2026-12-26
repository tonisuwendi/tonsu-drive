import {
  Platform,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

type NativeVideoSurfaceProps = ViewProps & {
  active?: boolean;
};

const VIEW_NAME = 'TonsuVideoSurface';

const NativeTonsuVideoSurface =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(VIEW_NAME)
    ? requireNativeComponent<NativeVideoSurfaceProps>(VIEW_NAME)
    : null;

export type VideoSurfaceViewProps = {
  /** Whether this mounted surface currently claims active video ownership. */
  active?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Reusable hardware-accelerated SurfaceView bound to the single
 * TonsuPlaybackService-owned ExoPlayer in Fit mode without stretching.
 */
export function VideoSurfaceView({
  active = true,
  style,
  testID,
}: VideoSurfaceViewProps) {
  if (!NativeTonsuVideoSurface) {
    return (
      <View
        testID={testID ?? 'video-surface-fallback'}
        style={[styles.fallback, style]}
      />
    );
  }
  return (
    <NativeTonsuVideoSurface
      testID={testID ?? 'tonsu-video-surface'}
      active={active}
      style={[styles.surface, style]}
    />
  );
}

const styles = StyleSheet.create({
  surface: {
    backgroundColor: '#000000',
  },
  fallback: {
    backgroundColor: '#000000',
  },
});
