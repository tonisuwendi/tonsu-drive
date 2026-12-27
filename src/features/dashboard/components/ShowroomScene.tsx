import { Animated, StyleSheet } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { keyframes } from '../hooks/useStartupAnimation';
import { revealAt } from '../scene/startupTiming';

import { useVehicle } from '../../settings/useVehicle';

type Props = {
  progress: Animated.Value;
  revealing: boolean;
  onStartupAssetReady?: (asset: 'turn' | 'mask' | 'showroom') => void;
  onStartupAssetError?: () => void;
};

export function ShowroomScene({
  progress,
  revealing,
  onStartupAssetReady,
  onStartupAssetError,
}: Props) {
  const { mode } = useTheme();
  const vehicle = useVehicle();
  // The cutout and artwork share the same 16:9 crop and camera transform.
  const scale = keyframes(
    progress,
    [
      revealAt - 30,
      revealAt + 170,
      revealAt + 370,
      revealAt + 510,
      revealAt + 630,
    ],
    [1.13, 1.064, 1.022, 1.004, 1],
  );
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}
    >
      <Animated.Image
        testID="showroom-image"
        source={vehicle.showroom[mode]}
        onLoad={() => onStartupAssetReady?.('showroom')}
        onError={onStartupAssetError}
        resizeMode="cover"
        fadeDuration={0}
        style={styles.scene}
      />
      {revealing && (
        <Animated.Image
          source={vehicle.startup.mask}
          onLoad={() => onStartupAssetReady?.('mask')}
          onError={onStartupAssetError}
          resizeMode="cover"
          fadeDuration={0}
          style={[
            styles.scene,
            styles.mask,
            {
              opacity: keyframes(
                progress,
                [revealAt + 60, revealAt + 180, revealAt + 400, revealAt + 570],
                [1, 0.9, 0.38, 0],
              ),
            },
          ]}
        />
      )}
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  scene: { width: '100%', height: '100%' },
  mask: { position: 'absolute', top: 0, left: 0 },
});
