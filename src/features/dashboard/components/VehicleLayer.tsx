import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';

const VEHICLE_ASPECT_RATIO = 680 / 517;

type VehicleLayerProps = {
  sceneWidth: number;
  sceneHeight: number;
};

function VehicleLayerComponent({ sceneWidth, sceneHeight }: VehicleLayerProps) {
  const vehicleWidth = Math.min(sceneWidth * 0.58, sceneHeight * 0.78, 340);

  const vehicleHeight = vehicleWidth / VEHICLE_ASPECT_RATIO;

  return (
    <View pointerEvents="none" style={styles.root}>
      <View
        style={[
          styles.shadow,
          {
            width: vehicleWidth * 0.76,
            height: vehicleHeight * 0.12,
          },
        ]}
      />

      <Image
        testID="vehicle-image"
        source={require('../assets/tonsu-rush-rear-concept.png')}
        resizeMode="contain"
        fadeDuration={0}
        style={{
          width: vehicleWidth,
          height: vehicleHeight,
        }}
      />
    </View>
  );
}

export const VehicleLayer = memo(VehicleLayerComponent);

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: '23%',
    bottom: '16%',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },

  shadow: {
    position: 'absolute',
    bottom: '3%',
    borderRadius: 100,
    backgroundColor: '#02050A',
    opacity: 0.5,
  },
});
