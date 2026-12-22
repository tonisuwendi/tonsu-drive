import { memo, useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

type EnvironmentLayerProps = {
  sceneWidth: number;
  sceneHeight: number;
  skylineProgress: Animated.Value;
  roadProgress: Animated.Value;
};

type Side = -1 | 1;

const skylineBuildings = [
  45, 72, 51, 93, 66, 108, 78, 57, 89, 62, 46, 74,
] as const;

const roadsideObjects = [
  { id: 'left-1', side: -1, phase: 0.0, height: 72 },
  { id: 'left-2', side: -1, phase: 0.33, height: 96 },
  { id: 'left-3', side: -1, phase: 0.66, height: 60 },
  { id: 'right-1', side: 1, phase: 0.16, height: 80 },
  { id: 'right-2', side: 1, phase: 0.49, height: 105 },
  { id: 'right-3', side: 1, phase: 0.82, height: 68 },
] as const;

const laneOffsets = [0, 0.25, 0.5, 0.75];

function Skyline() {
  return (
    <View style={styles.skyline}>
      {skylineBuildings.map((height, index) => (
        <View key={index} style={[styles.skylineBuilding, { height }]}>
          <View style={styles.skylineWindow} />
          <View style={styles.skylineWindow} />
        </View>
      ))}
    </View>
  );
}

type MovingObjectProps = {
  progress: Animated.Value;
  phaseOffset: number;
  side: Side;
  sceneWidth: number;
  sceneHeight: number;
  objectHeight: number;
};

function MovingBuilding({
  progress,
  phaseOffset,
  side,
  sceneWidth,
  sceneHeight,
  objectHeight,
}: MovingObjectProps) {
  const phase = useMemo(
    () => Animated.modulo(Animated.add(progress, phaseOffset), 1),
    [progress, phaseOffset],
  );

  const translateX = phase.interpolate({
    inputRange: [0, 1],
    outputRange: [side * sceneWidth * 0.06, side * sceneWidth * 0.65],
  });

  const translateY = phase.interpolate({
    inputRange: [0, 1],
    outputRange: [0, sceneHeight * 0.55],
  });

  const scale = phase.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 1.8],
  });

  const opacity = phase.interpolate({
    inputRange: [0, 0.12, 0.8, 1],
    outputRange: [0, 0.85, 0.85, 0],
  });

  return (
    <Animated.View
      style={[
        styles.movingBuilding,
        {
          top: sceneHeight * 0.34,
          left: sceneWidth / 2 - 22,
          height: objectHeight,
          opacity,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    >
      <View style={styles.buildingWindows}>
        <View style={styles.buildingWindow} />
        <View style={styles.buildingWindow} />
      </View>
      <View style={styles.buildingWindows}>
        <View style={styles.buildingWindow} />
        <View style={styles.buildingWindow} />
      </View>
      <View style={styles.buildingWindows}>
        <View style={styles.buildingWindow} />
        <View style={styles.buildingWindow} />
      </View>
    </Animated.View>
  );
}

type LaneMarkProps = {
  progress: Animated.Value;
  offset: number;
  sceneWidth: number;
  sceneHeight: number;
  side: Side;
};

function LaneMark({
  progress,
  offset,
  sceneWidth,
  sceneHeight,
  side,
}: LaneMarkProps) {
  const phase = useMemo(
    () => Animated.modulo(Animated.add(progress, offset), 1),
    [progress, offset],
  );

  const translateX = phase.interpolate({
    inputRange: [0, 1],
    outputRange: [side * sceneWidth * 0.015, side * sceneWidth * 0.23],
  });

  const translateY = phase.interpolate({
    inputRange: [0, 1],
    outputRange: [0, sceneHeight * 0.62],
  });

  const scale = phase.interpolate({
    inputRange: [0, 1],
    outputRange: [0.2, 2.8],
  });

  const opacity = phase.interpolate({
    inputRange: [0, 0.12, 0.85, 1],
    outputRange: [0, 0.9, 0.9, 0],
  });

  return (
    <Animated.View
      style={[
        styles.laneMark,
        {
          top: sceneHeight * 0.38,
          left: sceneWidth / 2 - 2,
          opacity,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    />
  );
}

function EnvironmentLayerComponent({
  sceneWidth,
  sceneHeight,
  skylineProgress,
  roadProgress,
}: EnvironmentLayerProps) {
  const roadWidth = sceneWidth * 0.46;
  const roadHeight = sceneHeight * 0.64;

  if (sceneWidth <= 0 || sceneHeight <= 0) {
    return <View pointerEvents="none" style={styles.root} />;
  }

  return (
    <View pointerEvents="none" style={styles.root}>
      <View style={styles.sky} />

      <View style={styles.horizonGlow} />

      <Skyline />

      <View
        style={[
          styles.roadPerspective,
          {
            top: sceneHeight * 0.38,
            left: sceneWidth / 2 - roadWidth,
            borderLeftWidth: roadWidth,
            borderRightWidth: roadWidth,
            borderBottomWidth: roadHeight,
          },
        ]}
      />

      <View style={styles.horizonLine} />

      {roadsideObjects.map(object => (
        <MovingBuilding
          key={object.id}
          progress={skylineProgress}
          phaseOffset={object.phase}
          side={object.side}
          sceneWidth={sceneWidth}
          sceneHeight={sceneHeight}
          objectHeight={object.height}
        />
      ))}

      {laneOffsets.map(offset => (
        <View key={offset}>
          <LaneMark
            progress={roadProgress}
            offset={offset}
            side={-1}
            sceneWidth={sceneWidth}
            sceneHeight={sceneHeight}
          />

          <LaneMark
            progress={roadProgress}
            offset={offset}
            side={1}
            sceneWidth={sceneWidth}
            sceneHeight={sceneHeight}
          />
        </View>
      ))}

      <View style={styles.sceneTint} />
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
    ...StyleSheet.absoluteFill,
    bottom: '38%',
    backgroundColor: '#112942',
  },

  horizonGlow: {
    position: 'absolute',
    top: '31%',
    left: '18%',
    right: '18%',
    height: 100,
    borderRadius: 100,
    backgroundColor: '#24517B',
    opacity: 0.45,
  },

  skyline: {
    position: 'absolute',
    top: '15%',
    left: 0,
    right: 0,
    height: '25%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },

  skylineBuilding: {
    flex: 1,
    marginHorizontal: 2,
    backgroundColor: '#172A40',
    paddingTop: 10,
    alignItems: 'center',
    gap: 9,
  },

  skylineWindow: {
    width: 4,
    height: 5,
    backgroundColor: '#507999',
    opacity: 0.65,
  },

  roadPerspective: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#1A2939',
  },

  horizonLine: {
    position: 'absolute',
    top: '38%',
    left: '20%',
    right: '20%',
    height: 1,
    backgroundColor: '#547EA5',
    opacity: 0.45,
  },

  movingBuilding: {
    position: 'absolute',
    width: 44,
    backgroundColor: '#304B68',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    paddingTop: 12,
    gap: 12,
    alignItems: 'center',
  },

  buildingWindows: {
    width: '70%',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  buildingWindow: {
    width: 6,
    height: 8,
    backgroundColor: '#8DC5EF',
    opacity: 0.7,
  },

  laneMark: {
    position: 'absolute',
    width: 4,
    height: 26,
    borderRadius: 3,
    backgroundColor: '#DAEEFF',
  },

  sceneTint: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 14,
    backgroundColor: '#0B1423',
    opacity: 0.25,
  },
});
