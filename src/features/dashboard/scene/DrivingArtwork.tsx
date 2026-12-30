import { useCallback, useMemo, useState, useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { NativePreviewRoad } from '../native/dashboardViews';
import {
  artworkLayerStyle,
  useArtworkTheme,
  type ArtworkTheme,
} from './artworkGeometry';
import type { RoadMotionProps } from './RoadMotionLayer';
import { VehicleLightingLayers } from './VehicleLightingLayers';
import type {
  ArtworkBounds,
  CalibratedRoad,
  VehicleProfile,
} from './vehicleProfile';

type Props = Pick<
  RoadMotionProps,
  | 'active'
  | 'speedKmh'
  | 'visible'
  | 'previewStart'
  | 'forceAnimations'
  | 'departure'
> & {
  reduced: boolean;
  lightingAnimations: boolean;
  road?: CalibratedRoad;
  frame: ArtworkBounds;
  vehicle: VehicleProfile;
};

function DrivingArtworkVariant({
  theme,
  vehicle,
  road,
  frame,
  animateLighting,
  lightingAnimations,
  showPatch,
  onSettled,
}: Pick<Props, 'vehicle' | 'road' | 'frame' | 'lightingAnimations'> & {
  theme: ArtworkTheme;
  animateLighting: boolean;
  showPatch: boolean;
  onSettled: (theme: ArtworkTheme, loaded: boolean, cleanRoad: boolean) => void;
}) {
  const { mode } = theme;
  const patch = road?.patches[mode];
  const lighting = lightingAnimations
    ? vehicle.lighting?.driving?.[mode]
    : undefined;
  const [artwork, setArtwork] = useState<boolean>();
  const [patchStatus, setPatchStatus] = useState<boolean>();
  useEffect(() => {
    if (
      artwork === false ||
      (artwork && (!patch || patchStatus !== undefined))
    ) {
      onSettled(theme, artwork, patchStatus === true);
    }
  }, [artwork, onSettled, patch, patchStatus, theme]);
  return (
    <>
      <Image
        testID="vehicle-image"
        source={vehicle.driving[mode]}
        style={styles.image}
        resizeMode="cover"
        fadeDuration={0}
        onLoad={() => setArtwork(true)}
        onError={() => setArtwork(false)}
      />
      {lighting && (
        <VehicleLightingLayers
          lighting={lighting}
          frame={frame}
          animate={animateLighting}
        />
      )}
      {patch && patchStatus !== false && (
        <Image
          testID="vehicle-road-clean-patch"
          source={patch.source}
          style={[
            artworkLayerStyle(frame, patch.bounds),
            !showPatch && styles.hidden,
          ]}
          resizeMode="stretch"
          fadeDuration={0}
          onLoad={() => setPatchStatus(true)}
          onError={() => setPatchStatus(false)}
        />
      )}
    </>
  );
}

export function DrivingArtwork({
  active,
  speedKmh,
  visible,
  previewStart,
  forceAnimations = false,
  departure,
  reduced,
  lightingAnimations,
  road,
  frame,
  vehicle,
}: Props) {
  const { mode } = useTheme();
  const { themes, displayed, isCurrent, show } = useArtworkTheme(mode);
  const [cleanTheme, setCleanTheme] = useState<typeof mode>();
  const { onRoadLoad, onRoadError } = departure;
  const onSettled = useCallback(
    (theme: ArtworkTheme, loaded: boolean, cleanRoad: boolean) => {
      if (!isCurrent(theme)) return;
      if (loaded) {
        setCleanTheme(cleanRoad ? theme.mode : undefined);
        show(theme);
        onRoadLoad();
      } else {
        onRoadError();
      }
    },
    [isCurrent, onRoadError, onRoadLoad, show],
  );
  const calibration = useMemo(
    () => road && { ...road.calibration, color: road.colors[displayed.mode] },
    [road, displayed.mode],
  );
  const enabled = active && !reduced && cleanTheme === displayed.mode;
  return (
    <>
      {themes.map(theme => (
        <View
          key={theme.mode}
          style={[
            StyleSheet.absoluteFill,
            theme.mode !== displayed.mode && styles.hidden,
          ]}
        >
          <DrivingArtworkVariant
            theme={theme}
            vehicle={vehicle}
            frame={frame}
            road={road}
            lightingAnimations={lightingAnimations}
            animateLighting={
              active &&
              visible &&
              !reduced &&
              mode === theme.mode &&
              displayed.mode === theme.mode
            }
            showPatch={enabled && theme.mode === displayed.mode}
            onSettled={onSettled}
          />
        </View>
      ))}
      {NativePreviewRoad && calibration && (
        <NativePreviewRoad
          testID="vehicle-calibrated-road"
          style={[StyleSheet.absoluteFill, !enabled && styles.hidden]}
          calibration={calibration}
          previewStart={previewStart ?? 0}
          visualsVisible={visible}
          active={enabled}
          speedKmh={speedKmh ?? -1}
          reducedMotion={reduced}
          forceAnimations={forceAnimations}
          importantForAccessibility="no"
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
  hidden: { opacity: 0 },
});
