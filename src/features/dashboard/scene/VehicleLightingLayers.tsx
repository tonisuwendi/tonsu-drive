import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { keyframes } from '../hooks/useStartupAnimation';
import { artworkLayerStyle, fullArtwork } from './artworkGeometry';
import type {
  ArtworkBounds,
  LightingLayer,
  LightingScene,
} from './vehicleProfile';

type LightingReveal = {
  progress: Animated.Value;
  startAt: number;
  fullAt: number;
};

type Props = {
  lighting: LightingScene;
  frame: ArtworkBounds;
  animate: boolean;
  reveal?: LightingReveal;
  onSettled?: (ready: boolean) => void;
};

const cycle = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const breath = cycle.map(time => (1 + Math.cos(2 * Math.PI * time)) / 2);
const variation: Record<LightingLayer['kind'], number> = {
  'headlight-emission': 0.025,
  'taillight-emission': 0.02,
  glow: 0.14,
  'ground-reflection': 0.18,
  'body-illumination': 0.12,
  'ambient-sweep': 0.14,
};

export function VehicleLightingLayers({
  lighting,
  frame,
  animate,
  reveal,
  onSettled,
}: Props) {
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(() => new Set());
  const [failed, setFailed] = useState(false);
  const ready =
    !failed && loaded.size === lighting.layers.length + Number(!!lighting.base);
  useEffect(() => {
    if (failed || ready) onSettled?.(ready);
  }, [failed, ready, onSettled]);

  const clocks = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(lighting.channels).map(id => [id, new Animated.Value(0)]),
      ),
    [lighting.channels],
  );
  useEffect(() => {
    if (!ready || !animate) return;
    const loops = Object.entries(lighting.channels).flatMap(
      ([id, { periodMs, peakIntensity }]) =>
        periodMs > 0 && peakIntensity > 0
          ? [
              Animated.loop(
                Animated.timing(clocks[id], {
                  toValue: 1,
                  duration: periodMs,
                  easing: Easing.linear,
                  useNativeDriver: true,
                  isInteraction: false,
                }),
              ),
            ]
          : [],
    );
    loops.forEach(loop => loop.start());
    return () => {
      loops.forEach(loop => loop.stop());
      Object.values(clocks).forEach(clock => clock.setValue(0));
    };
  }, [animate, clocks, lighting.channels, ready]);

  const progress = reveal?.progress;
  const startAt = reveal?.startAt;
  const fullAt = reveal?.fullAt;
  const opacities = useMemo(() => {
    const ignition =
      progress !== undefined && startAt !== undefined && fullAt !== undefined
        ? keyframes(
            progress,
            [
              startAt,
              startAt + (fullAt - startAt) * 0.24,
              startAt + (fullAt - startAt) * 0.72,
              fullAt,
            ],
            [0, 0.12, 0.86, 1],
          )
        : undefined;
    return lighting.layers.map(layer => {
      const channel = lighting.channels[layer.channel];
      if (!channel) return 0;
      const peak = Math.min(
        1,
        Math.max(0, channel.peakIntensity * (layer.maxOpacity ?? 1)),
      );
      const ambient = clocks[layer.channel].interpolate({
        inputRange: cycle,
        outputRange: breath.map(
          level => peak * (1 - variation[layer.kind] * (1 - level)),
        ),
      });
      return ignition ? Animated.multiply(ignition, ambient) : ambient;
    });
  }, [clocks, fullAt, lighting, progress, startAt]);

  const loadedAsset = (index: number) =>
    setLoaded(current =>
      current.has(index) ? current : new Set([...current, index]),
    );
  const fail = () => setFailed(true);

  if (failed) return null;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, !ready && styles.hidden]}
    >
      {lighting.base && (
        <Image
          testID="vehicle-lighting-base"
          source={lighting.base}
          style={artworkLayerStyle(frame, fullArtwork)}
          resizeMode="stretch"
          fadeDuration={0}
          onLoad={() => loadedAsset(-1)}
          onError={fail}
        />
      )}
      {lighting.layers.map((layer, index) => (
        <Animated.Image
          key={index}
          testID={`vehicle-lighting-${layer.kind}`}
          source={layer.source}
          style={[
            artworkLayerStyle(frame, layer.bounds),
            { opacity: opacities[index] },
          ]}
          resizeMode="stretch"
          fadeDuration={0}
          onLoad={() => loadedAsset(index)}
          onError={fail}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ hidden: { opacity: 0 } });
