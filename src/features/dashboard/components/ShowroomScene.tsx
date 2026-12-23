import { Animated, Image, StyleSheet, View } from 'react-native';

const showroomBackground = require('../assets/showroom/showroom-bg.webp');
const rushKonde = require('../assets/showroom/rush-konde.webp');

type ShowroomSceneProps = {
  progress: Animated.Value;
};

export function ShowroomScene({ progress }: ShowroomSceneProps) {
  // The showroom lights gradually reveal the background.
  const backgroundOpacity = progress.interpolate({
    inputRange: [0, 0.12, 0.3],
    outputRange: [0, 0.15, 1],
    extrapolate: 'clamp',
  });

  // The vehicle appears after the showroom lights.
  const vehicleOpacity = progress.interpolate({
    inputRange: [0, 0.18, 0.38, 0.62],
    outputRange: [0, 0, 0.65, 1],
    extrapolate: 'clamp',
  });

  const vehicleScale = progress.interpolate({
    inputRange: [0, 0.18, 0.66],
    outputRange: [0.82, 0.82, 1],
    extrapolate: 'clamp',
  });

  const vehicleTranslateY = progress.interpolate({
    inputRange: [0, 0.18, 0.66],
    outputRange: [66, 66, 28],
    extrapolate: 'clamp',
  });

  const shadowOpacity = progress.interpolate({
    inputRange: [0, 0.3, 0.64],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.root}>
      {/* Independent background layer */}
      <Animated.View
        pointerEvents="none"
        style={[styles.backgroundLayer, { opacity: backgroundOpacity }]}
      >
        <Image
          source={showroomBackground}
          style={styles.background}
          resizeMode="cover"
          fadeDuration={0}
        />

        <View style={styles.tint} />
      </Animated.View>

      {/* Contact shadow */}
      <Animated.View
        pointerEvents="none"
        style={[styles.contactShadow, { opacity: shadowOpacity }]}
      />

      {/* Independent vehicle layer */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.vehicleLayer,
          {
            opacity: vehicleOpacity,
            transform: [
              { translateY: vehicleTranslateY },
              { scale: vehicleScale },
            ],
          },
        ]}
      >
        <Image
          source={rushKonde}
          style={styles.vehicle}
          resizeMode="contain"
          fadeDuration={0}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: '#050B13',
  },

  backgroundLayer: {
    ...StyleSheet.absoluteFill,
  },

  background: {
    width: '100%',
    height: '100%',
  },

  tint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 11, 22, 0.06)',
  },

  contactShadow: {
    position: 'absolute',
    bottom: '5%',
    left: '25%',
    width: '50%',
    height: 18,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
    transform: [{ scaleY: 0.65 }],
  },

  vehicleLayer: {
    position: 'absolute',
    top: '4%',
    bottom: '10%',
    left: '7%',
    right: '7%',
    alignItems: 'center',
    justifyContent: 'center',
  },

  vehicle: {
    width: '100%',
    height: '100%',
  },
});
