import { memo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

type EnvironmentLayerProps = {
  sceneWidth: number;
  skylineProgress: Animated.Value;
  roadProgress: Animated.Value;
};

const buildings = [
  { height: 48, windows: 2 },
  { height: 76, windows: 3 },
  { height: 60, windows: 2 },
  { height: 105, windows: 4 },
  { height: 72, windows: 3 },
  { height: 125, windows: 5 },
  { height: 88, windows: 3 },
  { height: 56, windows: 2 },
] as const;

const ROAD_PATTERN_SIZE = 64;

function Skyline({ width }: { width: number }) {
  return (
    <View style={[styles.skylineGroup, { width }]}>
      {buildings.map((building, index) => (
        <View
          key={index}
          style={[
            styles.building,
            {
              width: width / buildings.length - 3,
              height: building.height,
            },
          ]}
        >
          {Array.from({ length: building.windows }, (_, windowIndex) => (
            <View key={windowIndex} style={styles.windowRow}>
              <View style={styles.window} />
              <View style={styles.window} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function EnvironmentLayerComponent({
  sceneWidth,
  skylineProgress,
  roadProgress,
}: EnvironmentLayerProps) {
  const skylineTranslateX = skylineProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -sceneWidth],
  });

  const roadTranslateY = roadProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, ROAD_PATTERN_SIZE],
  });

  return (
    <View pointerEvents="none" style={styles.root}>
      <View style={styles.sky} />

      <View style={styles.horizonGlow} />

      <View style={styles.skylineViewport}>
        {sceneWidth > 0 && (
          <Animated.View
            style={[
              styles.skylineTrack,
              {
                width: sceneWidth * 2,
                transform: [{ translateX: skylineTranslateX }],
              },
            ]}
          >
            <Skyline width={sceneWidth} />
            <Skyline width={sceneWidth} />
          </Animated.View>
        )}
      </View>

      <View style={styles.road}>
        <View style={styles.roadLeftEdge} />
        <View style={styles.roadRightEdge} />

        <View style={styles.laneViewport}>
          <Animated.View
            style={[
              styles.laneTrack,
              {
                transform: [{ translateY: roadTranslateY }],
              },
            ]}
          >
            {Array.from({ length: 12 }, (_, index) => (
              <View key={index} style={styles.laneMark} />
            ))}
          </Animated.View>
        </View>
      </View>

      <View style={styles.bottomFade} />
    </View>
  );
}

export const EnvironmentLayer = memo(EnvironmentLayerComponent);

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    backgroundColor: '#0B1423',
  },

  sky: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '58%',
    backgroundColor: '#142B49',
  },

  horizonGlow: {
    position: 'absolute',
    top: '38%',
    left: '10%',
    width: '80%',
    height: 65,
    borderRadius: 100,
    backgroundColor: '#24517B',
    opacity: 0.55,
  },

  skylineViewport: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '13%',
    height: 150,
    overflow: 'hidden',
  },

  skylineTrack: {
    flexDirection: 'row',
    height: '100%',
    alignItems: 'flex-end',
  },

  skylineGroup: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: '100%',
  },

  building: {
    backgroundColor: '#18283C',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    paddingTop: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    gap: 9,
  },

  windowRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
  },

  window: {
    width: 4,
    height: 6,
    borderRadius: 1,
    backgroundColor: '#70A5CF',
    opacity: 0.65,
  },

  road: {
    position: 'absolute',
    bottom: -10,
    left: '13%',
    width: '74%',
    height: '60%',
    backgroundColor: '#182331',
    borderTopLeftRadius: 90,
    borderTopRightRadius: 90,
    overflow: 'hidden',
  },

  roadLeftEdge: {
    position: 'absolute',
    left: 14,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#4E88BB',
    opacity: 0.7,
  },

  roadRightEdge: {
    position: 'absolute',
    right: 14,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#4E88BB',
    opacity: 0.7,
  },

  laneViewport: {
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
  },

  laneTrack: {
    position: 'absolute',
    top: -ROAD_PATTERN_SIZE,
    alignItems: 'center',
    gap: 24,
  },

  laneMark: {
    width: 5,
    height: 40,
    backgroundColor: '#C4D8E9',
    borderRadius: 3,
    opacity: 0.7,
  },

  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 20,
    backgroundColor: '#0C1626',
    opacity: 0.65,
  },
});
