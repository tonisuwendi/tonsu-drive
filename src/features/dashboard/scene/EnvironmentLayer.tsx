import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';

const road = {
  dark: require('../assets/scenes/drive-dark.webp'),
  light: require('../assets/scenes/drive-light.webp'),
};
const duration = 2300;

// Positions follow the road's vanishing point in the 16:9 artwork.
// Start outside the car silhouette and accelerate towards the camera.
const phases = [0, 0.25, 0.5, 0.75];
const samples = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const distances = samples.map(t => 0.082 * Math.pow(6.2, t));

type Props = { moving: boolean; width: number; height: number };

export const EnvironmentLayer = memo(function RoadScene({
  moving,
  width,
  height,
}: Props) {
  const { mode } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;
  const pausedAt = useRef(0);
  useEffect(() => {
    if (!moving) return;
    const timing = (ms: number) =>
      Animated.timing(progress, {
        toValue: 1,
        duration: ms,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      });
    const loop = Animated.loop(timing(duration));
    const remaining = timing(duration * (1 - pausedAt.current));
    if (pausedAt.current > 0) {
      remaining.start(({ finished }) => {
        if (finished) {
          progress.setValue(0);
          loop.start();
        }
      });
    } else {
      loop.start();
    }
    return () => {
      remaining.stop();
      loop.stop();
      progress.stopAnimation(value => {
        pausedAt.current = value;
      });
    };
  }, [moving, progress]);

  const imageHeight = Math.max((width * 9) / 16, height);
  const imageWidth = (imageHeight * 16) / 9;
  const horizon = height / 2 - imageHeight * 0.065;
  const length = imageHeight * 0.14;

  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        testID="vehicle-image"
        style={styles.image}
        source={road[mode]}
        resizeMode="cover"
        fadeDuration={0}
      />
      {phases.map(offset => {
        const phase = Animated.modulo(Animated.add(progress, offset), 1);
        const distance = phase.interpolate({
          inputRange: samples,
          outputRange: distances,
        });
        const opacity = phase.interpolate({
          inputRange: [0, 0.12, 0.87, 1],
          outputRange: [0, 0.48, 0.85, 0],
        });
        return [-1, 1].map(side => (
          <Animated.View
            key={offset + '-' + side}
            style={[
              styles.stripe,
              {
                opacity,
                height: length,
                top: horizon - length / 2,
                transform: [
                  {
                    translateX: Animated.multiply(
                      distance,
                      side * imageWidth * 1.12,
                    ),
                  },
                  { translateY: Animated.multiply(distance, imageHeight) },
                  { rotate: side === 1 ? '-63.3deg' : '63.3deg' },
                  { scale: Animated.multiply(distance, 2.4) },
                ],
              },
            ]}
          />
        ));
      })}
    </View>
  );
});
const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
  stripe: {
    position: 'absolute',
    left: '50%',
    marginLeft: -3,
    width: 6,
    borderRadius: 3,
    backgroundColor: '#E6F6FF',
  },
});
