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

import { GaragePreview } from '../../garage/components/GaragePreview';
import { EnvironmentLayer } from '../scene/EnvironmentLayer';
import { VehicleLayer } from './VehicleLayer';

export function VehicleStage() {
  const { colors } = useTheme();

  const [sceneSize, setSceneSize] = useState({
    width: 0,
    height: 0,
  });

  const [showGarage, setShowGarage] = useState(false);
  const [previewEnabled, setPreviewEnabled] = useState(false);

  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );

  const environmentProgress = useRef(new Animated.Value(0)).current;

  const roadProgress = useRef(new Animated.Value(0)).current;

  const isAnimating =
    !showGarage &&
    previewEnabled &&
    appActive &&
    sceneSize.width > 0 &&
    sceneSize.height > 0;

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

      environmentProgress.setValue(0);
      roadProgress.setValue(0);
    };
  }, [isAnimating, environmentProgress, roadProgress]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      setAppActive(nextState === 'active');
    });

    return () => subscription.remove();
  }, []);

  return (
    <View style={[styles.container, { borderColor: colors.border }]}>
      <View
        style={styles.scene}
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
        {showGarage && appActive ? (
          <GaragePreview />
        ) : (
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
        )}

        <View pointerEvents="none" style={styles.sceneOverlay}>
          <AppText variant="overline" style={styles.sceneLabel}>
            {showGarage ? 'RUSH SHOWROOM' : 'CITY DRIVE'}
          </AppText>

          <AppText variant="caption" style={styles.previewLabel}>
            {showGarage
              ? 'EXPERIMENTAL'
              : isAnimating
              ? 'PERSPECTIVE MOTION'
              : 'SCENE IDLE'}
          </AppText>
        </View>

        <View style={styles.bottomOverlay}>
          <View style={styles.vehicleInfo}>
            <AppText variant="heading" style={styles.whiteText}>
              {showGarage ? 'Rush Konde Concept' : 'Toyota Rush'}
            </AppText>

            <AppText variant="caption" style={styles.secondaryText}>
              {showGarage
                ? 'Procedural 3D · Drag to rotate'
                : '2014 · Vehicle concept'}
            </AppText>
          </View>

          <View style={styles.actions}>
            {!showGarage && (
              <Pressable
                testID="motion-preview-toggle"
                accessibilityRole="button"
                accessibilityLabel={
                  previewEnabled
                    ? 'Stop motion preview'
                    : 'Start motion preview'
                }
                onPress={() => setPreviewEnabled(current => !current)}
                style={({ pressed }) => [
                  styles.motionButton,
                  {
                    backgroundColor: colors.surfaceElevated,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <AppText variant="label" style={{ color: colors.textPrimary }}>
                  {previewEnabled ? 'Stop' : 'Drive'}
                </AppText>
              </Pressable>
            )}

            <Pressable
              testID="garage-mode-toggle"
              accessibilityRole="button"
              accessibilityLabel={
                showGarage ? 'Return to 2D Drive' : 'Enter 3D Garage'
              }
              onPress={() => setShowGarage(current => !current)}
              style={({ pressed }) => [
                styles.motionButton,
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
                {showGarage ? '2D Drive' : '3D Garage'}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 340,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },

  scene: {
    flex: 1,
    minHeight: 340,
    backgroundColor: '#101927',
    overflow: 'hidden',
  },

  sceneOverlay: {
    position: 'absolute',
    top: spacing.lg,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },

  sceneLabel: {
    color: '#D8E9FB',
  },

  previewLabel: {
    color: '#A7C5E4',
  },

  bottomOverlay: {
    position: 'absolute',
    bottom: spacing.lg,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },

  vehicleInfo: {
    flexShrink: 1,
  },

  whiteText: {
    color: '#FFFFFF',
  },

  secondaryText: {
    color: '#AFC1D3',
  },

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },

  motionButton: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
