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

export function VehicleStage() {
  const { colors } = useTheme();

  const [sceneWidth, setSceneWidth] = useState(0);
  const [previewEnabled, setPreviewEnabled] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );

  const skylineProgress = useRef(new Animated.Value(0)).current;

  const roadProgress = useRef(new Animated.Value(0)).current;

  const isAnimating = previewEnabled && appActive && sceneWidth > 0;

  useEffect(() => {
    if (!isAnimating) {
      skylineProgress.stopAnimation();
      roadProgress.stopAnimation();

      skylineProgress.setValue(0);
      roadProgress.setValue(0);

      return;
    }

    const skylineAnimation = Animated.loop(
      Animated.timing(skylineProgress, {
        toValue: 1,
        duration: 18000,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );

    const roadAnimation = Animated.loop(
      Animated.timing(roadProgress, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );

    skylineAnimation.start();
    roadAnimation.start();

    return () => {
      skylineAnimation.stop();
      roadAnimation.stop();

      skylineProgress.setValue(0);
      roadProgress.setValue(0);
    };
  }, [isAnimating, skylineProgress, roadProgress]);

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
          const nextWidth = Math.round(event.nativeEvent.layout.width);

          setSceneWidth(current =>
            current === nextWidth ? current : nextWidth,
          );
        }}
      >
        <EnvironmentLayer
          sceneWidth={sceneWidth}
          skylineProgress={skylineProgress}
          roadProgress={roadProgress}
        />

        <View pointerEvents="none" style={styles.vehicleContainer}>
          <View style={styles.vehicleShadow} />

          <View style={styles.vehicle}>
            <View style={styles.vehicleRoof}>
              <View style={styles.rearWindow} />
            </View>

            <View style={styles.vehicleBody}>
              <View style={styles.tailLights}>
                <View style={styles.tailLight} />
                <View style={styles.tailLight} />
              </View>

              <View style={styles.licensePlate} />
            </View>

            <View style={styles.wheels}>
              <View style={styles.wheel} />
              <View style={styles.wheel} />
            </View>
          </View>
        </View>

        <View style={styles.sceneOverlay}>
          <AppText variant="overline" style={styles.sceneLabel}>
            CITY DRIVE
          </AppText>

          <AppText variant="caption" style={styles.previewLabel}>
            {isAnimating ? 'ANIMATED PREVIEW' : 'SCENE IDLE'}
          </AppText>
        </View>

        <View style={styles.bottomOverlay}>
          <View style={styles.vehicleInfo}>
            <AppText variant="heading" style={styles.whiteText}>
              Toyota Rush
            </AppText>

            <AppText variant="caption" style={styles.secondaryText}>
              2014 · Concept vehicle scene
            </AppText>
          </View>

          <Pressable
            testID="motion-preview-toggle"
            accessibilityRole="button"
            accessibilityLabel={
              previewEnabled ? 'Stop motion preview' : 'Start motion preview'
            }
            onPress={() => setPreviewEnabled(current => !current)}
            style={({ pressed }) => [
              styles.motionButton,
              {
                backgroundColor: colors.accent,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <AppText variant="label" style={{ color: colors.accentContrast }}>
              {previewEnabled ? 'Stop Motion' : 'Start Motion'}
            </AppText>
          </Pressable>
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
    backgroundColor: '#0B1423',
    overflow: 'hidden',
  },

  vehicleContainer: {
    position: 'absolute',
    top: '25%',
    bottom: '16%',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },

  vehicleShadow: {
    position: 'absolute',
    bottom: '8%',
    width: 215,
    height: 36,
    backgroundColor: '#050A11',
    opacity: 0.7,
    borderRadius: 100,
  },

  vehicle: {
    width: 210,
    height: 155,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },

  vehicleRoof: {
    width: 154,
    height: 80,
    borderTopLeftRadius: 35,
    borderTopRightRadius: 35,
    backgroundColor: '#E7EEF5',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },

  rearWindow: {
    width: 130,
    height: 55,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: '#233C55',
    borderWidth: 3,
    borderColor: '#C1CCD8',
  },

  vehicleBody: {
    width: 205,
    height: 65,
    borderRadius: 18,
    backgroundColor: '#D8E1EB',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },

  tailLights: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
  },

  tailLight: {
    width: 39,
    height: 12,
    borderRadius: radius.sm,
    backgroundColor: '#D34F57',
  },

  licensePlate: {
    width: 70,
    height: 17,
    borderRadius: 4,
    backgroundColor: '#101720',
  },

  wheels: {
    position: 'absolute',
    bottom: -7,
    width: 178,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  wheel: {
    width: 29,
    height: 20,
    backgroundColor: '#070A10',
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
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

  motionButton: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
