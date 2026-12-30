import { memo, useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { keyframes } from '../hooks/useStartupAnimation';
import { hasCalibratedRoad } from '../native/dashboardViews';
import { coverArtwork } from './artworkGeometry';
import { DepartureScene } from './DepartureScene';
import { DrivingArtwork } from './DrivingArtwork';
import { rearViewAt, roadCamera, roadEntersAt } from './departureCamera';
import { RoadMotionLayer, type RoadMotionProps } from './RoadMotionLayer';
import type { VehicleProfile } from './vehicleProfile';

type Props = Omit<RoadMotionProps, 'imageWidth' | 'imageHeight'> & {
  vehicle: VehicleProfile;
  width: number;
  lightingAnimations?: boolean;
};

export const EnvironmentLayer = memo(function DrivingEnvironment({
  vehicle,
  width,
  height,
  departure,
  lightingAnimations = true,
  ...roadProps
}: Props) {
  const { mode } = useTheme();
  const { progress } = departure;
  const { driving, reducedMotion, forceAnimations } = roadProps;
  const reduced =
    !forceAnimations && Boolean(reducedMotion || departure.reduced);
  const transition = vehicle.departure;
  const rush = transition?.kind === 'rush-pan' ? transition : undefined;
  const canvas = vehicle.scene.driving.canvas;
  const unit = Math.max(width / canvas.width, height / canvas.height);
  const motion = vehicle.environment.roadMotion;
  const calibrated = motion && motion !== 'rush-stripes' ? motion : undefined;
  const artworkFrame = useMemo(
    () => coverArtwork(canvas, width, height),
    [canvas, width, height],
  );
  const cameraTransform = useMemo(
    () => (rush ? roadCamera(progress, unit, rush.duration) : undefined),
    [progress, rush, unit],
  );
  const { roadOpacity, stripeOpacity } = useMemo(
    () => ({
      roadOpacity: rush
        ? keyframes(progress, [400, 500], [0, 1])
        : transition
        ? keyframes(progress, [0, transition.duration], [0, 1])
        : undefined,
      stripeOpacity: rush
        ? keyframes(
            progress,
            [roadEntersAt, 900, 1330, rearViewAt],
            [0, 0.18, 0.68, 1],
          )
        : undefined,
    }),
    [progress, rush, transition],
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      {calibrated || vehicle.lighting?.driving ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { opacity: roadOpacity, transform: cameraTransform },
          ]}
        >
          <DrivingArtwork
            {...roadProps}
            departure={departure}
            road={hasCalibratedRoad ? calibrated : undefined}
            frame={artworkFrame}
            reduced={reduced}
            lightingAnimations={lightingAnimations}
            vehicle={vehicle}
          />
        </Animated.View>
      ) : (
        <Animated.Image
          key={`road-${mode}`}
          testID="vehicle-image"
          style={[
            styles.image,
            { opacity: roadOpacity, transform: cameraTransform },
          ]}
          onLoad={transition ? departure.onRoadLoad : undefined}
          onError={transition ? departure.onRoadError : undefined}
          source={vehicle.driving[mode]}
          resizeMode="cover"
          fadeDuration={0}
        />
      )}
      {rush && !driving && !reduced && (
        <DepartureScene
          key={`departure-${mode}`}
          departure={departure}
          transition={rush}
          unit={unit}
        />
      )}
      {motion === 'rush-stripes' && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: stripeOpacity ?? roadOpacity,
              transform: cameraTransform,
            },
          ]}
        >
          <RoadMotionLayer
            {...roadProps}
            departure={departure}
            height={height}
            imageWidth={canvas.width * unit}
            imageHeight={canvas.height * unit}
          />
        </Animated.View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
});
