import { memo, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import type { ResolvedAmbient } from '../ambientPalette';

type Props = {
  ambient: ResolvedAmbient;
  reducedMotion: boolean;
};

function AmbientBackdropComponent({ ambient, reducedMotion }: Props) {
  const { colors } = useTheme();
  const [previous, setPrevious] = useState<ResolvedAmbient>(ambient);
  const [current, setCurrent] = useState<ResolvedAmbient>(ambient);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (
      ambient.canvasGradient === current.canvasGradient &&
      ambient.artworkBloomGradient === current.artworkBloomGradient
    ) {
      return;
    }
    setPrevious(current);
    setCurrent(ambient);
    if (reducedMotion) {
      opacity.setValue(1);
      return;
    }
    opacity.setValue(0);
    const anim = Animated.timing(opacity, {
      toValue: 1,
      duration: 460,
      useNativeDriver: true,
      isInteraction: false,
    });
    anim.start();
    return () => anim.stop();
  }, [ambient, current, opacity, reducedMotion]);

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvasBase }]}
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          { experimental_backgroundImage: previous.canvasGradient },
        ]}
      >
        <View
          style={[
            StyleSheet.absoluteFill,
            { experimental_backgroundImage: previous.artworkBloomGradient },
          ]}
        />
      </View>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity,
            experimental_backgroundImage: current.canvasGradient,
          },
        ]}
      >
        <View
          style={[
            StyleSheet.absoluteFill,
            { experimental_backgroundImage: current.artworkBloomGradient },
          ]}
        />
      </Animated.View>
    </View>
  );
}

export const AmbientBackdrop = memo(AmbientBackdropComponent);
