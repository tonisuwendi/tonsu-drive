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

type SceneMode = 'showroom' | 'transitioning' | 'driving';

type VehicleStageProps = {
  introProgress: Animated.Value;
};

const TRANSITION_DURATION = 900;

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

  // Transition and driving animations are independent.
  const transitionProgress = useRef(new Animated.Value(0)).current;

  const environmentProgress = useRef(new Animated.Value(0)).current;

  const roadProgress = useRef(new Animated.Value(0)).current;

  const transitionRef = useRef<Animated.CompositeAnimation | undefined>(
    undefined,
  );

  // Both scenes exist during transition.
  const showShowroom = mode !== 'driving';
  const showDriving = mode !== 'showroom';

  const isAnimating =
    showDriving &&
    motionEnabled &&
    appActive &&
    sceneSize.width > 0 &&
    sceneSize.height > 0;

  // App lifecycle.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setAppActive(nextState === 'active');
    });

    return () => subscription.remove();
  }, []);

  // Stop any pending transition if this component unmounts.
  useEffect(() => {
    return () => {
      transitionRef.current?.stop();
    };
  }, []);

  // Driving environment animation.
  useEffect(() => {
    if (!isAnimating) {
      environmentProgress.stopAnimation();
      roadProgress.stopAnimation();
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
    if (mode !== 'showroom') {
      return;
    }

    // The driving layer is mounted beneath the transition.
    transitionProgress.setValue(0);

    setMotionEnabled(true);
    setMode('transitioning');

    const animation = Animated.timing(transitionProgress, {
      toValue: 1,
      duration: TRANSITION_DURATION,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });

    transitionRef.current = animation;

    animation.start(({ finished }) => {
      if (finished) {
        // Permanently unmount showroom for this session.
        setMode('driving');
      }
    });
  }

  function toggleMotion() {
    if (mode !== 'driving') {
      return;
    }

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

  return (
    <View style={[styles.root, { borderColor: colors.border }]}>
      <Animated.View style={[styles.header, { opacity: headerOpacity }]}>
        <AppText variant="label" style={styles.eyebrow}>
          {mode === 'showroom' ? 'RUSH SHOWROOM' : 'CITY DRIVE'}
        </AppText>

        <AppText variant="caption" style={styles.status}>
          {mode === 'showroom'
            ? 'CINEMATIC PREVIEW'
            : mode === 'transitioning'
            ? 'ENTERING DRIVE'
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

              {mode === 'driving' ? (
                <View style={styles.drivingCaption}>
                  <AppText variant="label" style={styles.captionText}>
                    {motionEnabled ? 'DRIVING PREVIEW' : 'VEHICLE STOPPED'}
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
            {mode === 'showroom'
              ? '2014 · Cinematic showroom'
              : mode === 'transitioning'
              ? 'Switching to driving view'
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
        ) : mode === 'transitioning' ? (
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
