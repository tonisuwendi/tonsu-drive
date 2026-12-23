import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';

import { EnvironmentLayer } from '../scene/EnvironmentLayer';
import { ShowroomScene } from './ShowroomScene';
import { VehicleLayer } from './VehicleLayer';

type SceneMode = 'showroom' | 'driving';

type VehicleStageProps = {
  introProgress: Animated.Value;
};

export function VehicleStage({ introProgress }: VehicleStageProps) {
  const { colors } = useTheme();

  const [mode, setMode] = useState<SceneMode>('showroom');
  const [motionEnabled, setMotionEnabled] = useState(false);

  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );

  const [sceneSize, setSceneSize] = useState({
    width: 0,
    height: 0,
  });

  const environmentProgress = useRef(new Animated.Value(0)).current;

  const roadProgress = useRef(new Animated.Value(0)).current;

  const isAnimating =
    mode === 'driving' &&
    motionEnabled &&
    appActive &&
    sceneSize.width > 0 &&
    sceneSize.height > 0;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setAppActive(nextState === 'active');
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!isAnimating) {
      environmentProgress.stopAnimation();
      roadProgress.stopAnimation();

      environmentProgress.setValue(0);
      roadProgress.setValue(0);

      return;
    }

    const environmentAnimation = Animated.loop(
      Animated.timing(environmentProgress, {
        toValue: 1,
        duration: 6500,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );

    const roadAnimation = Animated.loop(
      Animated.timing(roadProgress, {
        toValue: 1,
        duration: 1800,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );

    environmentAnimation.start();
    roadAnimation.start();

    return () => {
      environmentAnimation.stop();
      roadAnimation.stop();
    };
  }, [isAnimating, environmentProgress, roadProgress]);

  function startDrivingPreview() {
    setMode('driving');
    setMotionEnabled(true);
  }

  function toggleMotion() {
    setMotionEnabled(current => !current);
  }

  const headerOpacity = introProgress.interpolate({
    inputRange: [0, 0.52, 0.82],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  const footerOpacity = introProgress.interpolate({
    inputRange: [0, 0.63, 0.89],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.root, { borderColor: colors.border }]}>
      <Animated.View style={[styles.header, { opacity: headerOpacity }]}>
        <AppText variant="label" style={styles.eyebrow}>
          {mode === 'showroom' ? 'RUSH SHOWROOM' : 'CITY DRIVE'}
        </AppText>

        <AppText variant="caption" style={styles.status}>
          {mode === 'showroom'
            ? 'CINEMATIC PREVIEW'
            : motionEnabled
            ? 'MOTION PREVIEW'
            : 'STOPPED IDLE'}
        </AppText>
      </Animated.View>

      <View
        style={styles.sceneFrame}
        onLayout={event => {
          const { width, height } = event.nativeEvent.layout;

          const nextWidth = Math.round(width);
          const nextHeight = Math.round(height);

          setSceneSize(current =>
            current.width === nextWidth && current.height === nextHeight
              ? current
              : {
                  width: nextWidth,
                  height: nextHeight,
                },
          );
        }}
      >
        {mode === 'showroom' ? (
          <ShowroomScene progress={introProgress} />
        ) : (
          <View style={styles.drivingScene}>
            {sceneSize.width > 0 && sceneSize.height > 0 ? (
              <>
                <EnvironmentLayer
                  sceneWidth={sceneSize.width}
                  sceneHeight={sceneSize.height}
                  skylineProgress={environmentProgress}
                  roadProgress={roadProgress}
                />

                <VehicleLayer
                  sceneWidth={sceneSize.width}
                  sceneHeight={sceneSize.height}
                />
              </>
            ) : null}

            <View pointerEvents="none" style={styles.drivingCaption}>
              <AppText variant="label" style={styles.captionText}>
                {motionEnabled ? 'DRIVING PREVIEW' : 'VEHICLE STOPPED'}
              </AppText>
            </View>
          </View>
        )}
      </View>

      <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
        <View style={styles.vehicleInfo}>
          <AppText variant="heading" style={styles.vehicleName}>
            Toyota Rush Konde
          </AppText>

          <AppText variant="caption" style={styles.vehicleMeta}>
            {mode === 'showroom'
              ? '2014 · Cinematic showroom'
              : motionEnabled
              ? 'Simulated movement · No GPS'
              : 'Stopped · Driving scene'}
          </AppText>
        </View>

        {mode === 'showroom' ? (
          <Pressable
            testID="start-driving-preview"
            accessibilityRole="button"
            accessibilityLabel="Start driving preview"
            onPress={startDrivingPreview}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: colors.accent,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <AppText
              variant="label"
              style={{
                color: colors.accentContrast,
              }}
            >
              Preview Drive
            </AppText>
          </Pressable>
        ) : (
          <Pressable
            testID="toggle-driving-motion"
            accessibilityRole="button"
            accessibilityLabel={
              motionEnabled
                ? 'Stop simulated motion'
                : 'Resume simulated motion'
            }
            onPress={toggleMotion}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: colors.accent,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <AppText
              variant="label"
              style={{
                color: colors.accentContrast,
              }}
            >
              {motionEnabled ? 'Stop Motion' : 'Resume Motion'}
            </AppText>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 340,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    backgroundColor: '#091423',
    gap: spacing.sm,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },

  eyebrow: {
    color: '#DDEBFF',
    letterSpacing: 2,
  },

  status: {
    color: '#91A8C3',
  },

  sceneFrame: {
    flex: 1,
    minHeight: 260,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#08121D',
  },

  drivingScene: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#101927',
  },

  drivingCaption: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
  },

  captionText: {
    color: '#EAF3FF',
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },

  vehicleInfo: {
    flexShrink: 1,
  },

  vehicleName: {
    color: '#FFFFFF',
  },

  vehicleMeta: {
    marginTop: spacing.xs,
    color: '#AFC1D3',
  },

  actionButton: {
    minHeight: touchTarget.minimum,
    minWidth: 130,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
