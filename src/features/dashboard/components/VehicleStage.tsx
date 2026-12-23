import { useEffect, useReducer, useRef, useState } from 'react';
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
import { initialSceneState, sceneReducer } from '../state/sceneMachine';
import { ShowroomScene } from './ShowroomScene';
import { VehicleLayer } from './VehicleLayer';

type VehicleStageProps = {
  introProgress: Animated.Value;
};

const TRANSITION_DURATION_MS = 900;

export function VehicleStage({ introProgress }: VehicleStageProps) {
  const { colors } = useTheme();

  const [scene, dispatch] = useReducer(sceneReducer, initialSceneState);

  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );

  const [sceneSize, setSceneSize] = useState({
    width: 0,
    height: 0,
  });

  const transitionProgress = useRef(new Animated.Value(0)).current;

  const environmentProgress = useRef(new Animated.Value(0)).current;

  const roadProgress = useRef(new Animated.Value(0)).current;

  const transitionRef = useRef<Animated.CompositeAnimation | null>(null);

  const showShowroom = scene.phase !== 'driving';
  const showDriving = scene.phase !== 'showroom';

  const motionEnabled = scene.phase === 'driving' && scene.motion === 'moving';

  const isAnimating =
    motionEnabled && appActive && sceneSize.width > 0 && sceneSize.height > 0;

  // Monitor Android application lifecycle.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setAppActive(nextState === 'active');
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Run the showroom-to-driving transition.
  useEffect(() => {
    if (scene.phase !== 'transitioning') {
      return;
    }

    transitionProgress.setValue(0);

    const animation = Animated.timing(transitionProgress, {
      toValue: 1,
      duration: TRANSITION_DURATION_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });

    transitionRef.current = animation;

    animation.start(({ finished }) => {
      if (finished) {
        dispatch({
          type: 'TRANSITION_COMPLETED',
        });
      }
    });

    return () => {
      animation.stop();
      transitionRef.current = null;
    };
  }, [scene.phase, transitionProgress]);

  // Run environment animation only when moving
  // and the application is active.
  useEffect(() => {
    if (!isAnimating) {
      environmentProgress.stopAnimation();
      roadProgress.stopAnimation();

      // Current prototype restarts the road animation
      // after Stop/Resume. We'll preserve its position
      // in a later motion-controller milestone.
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

  const showroomOpacity = transitionProgress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [1, 1, 0],
    extrapolate: 'clamp',
  });

  const drivingOpacity = transitionProgress.interpolate({
    inputRange: [0, 0.15, 0.85, 1],
    outputRange: [0, 0, 1, 1],
    extrapolate: 'clamp',
  });

  const drivingTranslateY = transitionProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [24, 0],
    extrapolate: 'clamp',
  });

  const isTransitioning = scene.phase === 'transitioning';

  const isShowroom = scene.phase === 'showroom';

  const isStopped = scene.phase === 'driving' && scene.motion === 'stopped';

  function startDrivingPreview() {
    dispatch({ type: 'START_DRIVING' });
  }

  function toggleMotion() {
    dispatch({
      type: isStopped ? 'RESUME_MOTION' : 'STOP_MOTION',
    });
  }

  return (
    <View style={[styles.root, { borderColor: colors.border }]}>
      <Animated.View style={[styles.header, { opacity: headerOpacity }]}>
        <AppText variant="label" style={styles.eyebrow}>
          {isShowroom ? 'RUSH SHOWROOM' : 'CITY DRIVE'}
        </AppText>

        <AppText variant="caption" style={styles.status}>
          {isShowroom
            ? 'SHOWROOM PREVIEW'
            : isTransitioning
            ? 'ENTERING DRIVE'
            : isStopped
            ? 'STOPPED IDLE'
            : 'MOTION PREVIEW'}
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
        {showShowroom ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.sceneLayer, { opacity: showroomOpacity }]}
          >
            <ShowroomScene progress={introProgress} />
          </Animated.View>
        ) : null}

        {showDriving ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sceneLayer,
              {
                opacity: drivingOpacity,
                transform: [{ translateY: drivingTranslateY }],
              },
            ]}
          >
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

              {scene.phase === 'driving' ? (
                <View pointerEvents="none" style={styles.drivingCaption}>
                  <AppText variant="label" style={styles.captionText}>
                    {isStopped ? 'VEHICLE STOPPED' : 'DRIVING PREVIEW'}
                  </AppText>
                </View>
              ) : null}
            </View>
          </Animated.View>
        ) : null}
      </View>

      <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
        <View style={styles.vehicleInfo}>
          <AppText variant="heading" style={styles.vehicleName}>
            Toyota Rush Konde
          </AppText>

          <AppText variant="caption" style={styles.vehicleMeta}>
            {isShowroom
              ? '2014 · Showroom preview'
              : isTransitioning
              ? 'Switching to driving view'
              : isStopped
              ? 'Stopped · Driving scene'
              : 'Simulated movement · No GPS'}
          </AppText>
        </View>

        {isShowroom ? (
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
        ) : isTransitioning ? (
          <View style={[styles.actionButton, styles.disabledButton]}>
            <AppText variant="label" style={styles.disabledText}>
              Switching...
            </AppText>
          </View>
        ) : (
          <Pressable
            testID="toggle-driving-motion"
            accessibilityRole="button"
            accessibilityLabel={
              isStopped ? 'Resume simulated motion' : 'Stop simulated motion'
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
              {isStopped ? 'Resume Motion' : 'Stop Motion'}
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

  sceneLayer: {
    ...StyleSheet.absoluteFill,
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

  disabledButton: {
    backgroundColor: '#304158',
    opacity: 0.8,
  },

  disabledText: {
    color: '#C3D2E5',
  },
});
