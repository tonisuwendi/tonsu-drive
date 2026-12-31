import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { keyframes } from '../hooks/useStartupAnimation';
import {
  NativeShowroomLighting,
  type StartupPlaybackListener,
} from '../native/dashboardViews';
import {
  artworkLayerStyle,
  coverArtwork,
  fullArtwork,
  useArtworkTheme,
  type ArtworkTheme,
} from '../scene/artworkGeometry';
import { VehicleLightingLayers } from '../scene/VehicleLightingLayers';
import type { StartupAsset, VehicleProfile } from '../scene/vehicleProfile';

type Props = {
  vehicle: VehicleProfile;
  progress: Animated.Value;
  revealing: boolean;
  animateLighting?: boolean;
  lightingAnimations?: boolean;
  size: { width: number; height: number };
  returnOpacity?: Animated.Value;
  onStartupAssetReady?: (asset: StartupAsset) => void;
  onStartupAssetUnready?: (asset: StartupAsset) => void;
  onStartupAssetError?: (asset?: StartupAsset) => void;
  onArtworkSettled?: () => void;
  handoffRunId?: number;
  onStartupPlayback?: StartupPlaybackListener;
};

function ShowroomArtwork({
  vehicle,
  progress,
  revealing,
  animateLighting,
  lightingAnimations = true,
  size,
  onStartupAssetReady,
  onStartupAssetError,
  onArtworkSettled,
  handoffRunId,
  onStartupPlayback,
  theme,
  onUsable,
}: Props & {
  theme: ArtworkTheme;
  onUsable: (theme: ArtworkTheme) => void;
}) {
  const { mode } = theme;
  const ambience = vehicle.showroomAmbience;
  const cinematic = vehicle.startup?.kind === 'cinematic';
  const lighting =
    lightingAnimations && ((revealing && !cinematic) || !ambience)
      ? vehicle.lighting?.showroom?.[mode]
      : undefined;
  const frame = coverArtwork(
    vehicle.scene.showroom.canvas,
    size.width,
    size.height,
  );
  const [artwork, setArtwork] = useState<boolean>();
  const [layerStatus, setLayerStatus] = useState<boolean>();
  const layers = lighting ? layerStatus : true;
  useLayoutEffect(() => {
    if (!lighting) setLayerStatus(undefined);
  }, [lighting]);
  useEffect(() => {
    if (revealing || !ambience || cinematic) {
      if (artwork === false || layers === false) {
        onStartupAssetError?.('showroom');
      } else if (artwork && layers) {
        onStartupAssetReady?.('showroom');
      }
    }
    if (artwork !== undefined && layers !== undefined) onArtworkSettled?.();
  }, [
    ambience,
    artwork,
    cinematic,
    layers,
    onArtworkSettled,
    onStartupAssetError,
    onStartupAssetReady,
    revealing,
  ]);
  useEffect(() => {
    if (artwork || (lighting?.base && layers)) onUsable(theme);
  }, [artwork, layers, lighting?.base, onUsable, theme]);
  const welcome =
    vehicle.startup?.kind === 'fade' ? vehicle.startup.lighting : undefined;

  return (
    <>
      <Animated.Image
        testID="showroom-image"
        source={vehicle.showroom[mode]}
        onLoad={() => setArtwork(true)}
        onError={() => setArtwork(false)}
        resizeMode="cover"
        fadeDuration={0}
        style={styles.scene}
      />
      {lighting && (
        <VehicleLightingLayers
          lighting={lighting}
          frame={frame}
          animate={Boolean(animateLighting && !revealing)}
          onSettled={setLayerStatus}
          reveal={welcome && { ...welcome, progress }}
        />
      )}
      {ambience &&
        lightingAnimations &&
        (!revealing || handoffRunId !== undefined) &&
        artwork &&
        NativeShowroomLighting && (
          <NativeShowroomLighting
            testID="showroom-ambience"
            artwork={ambience}
            theme={mode}
            active={Boolean(animateLighting)}
            handoffRunId={handoffRunId}
            onStartupPlayback={onStartupPlayback}
            style={artworkLayerStyle(frame, fullArtwork)}
            importantForAccessibility="no"
          />
        )}
    </>
  );
}

function ThemedShowroom(props: Props) {
  const { mode } = useTheme();
  const { themes, requested, displayed, show } = useArtworkTheme(mode);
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
          <ShowroomArtwork
            {...props}
            theme={theme}
            onUsable={show}
            animateLighting={
              props.animateLighting &&
              theme === requested &&
              theme.mode === displayed.mode
            }
            onStartupAssetReady={
              theme === requested ? props.onStartupAssetReady : undefined
            }
            onStartupAssetError={
              theme === requested ? props.onStartupAssetError : undefined
            }
            onArtworkSettled={
              theme === requested ? props.onArtworkSettled : undefined
            }
          />
        </View>
      ))}
    </>
  );
}

export function ShowroomScene(props: Props) {
  const {
    vehicle,
    progress,
    revealing,
    returnOpacity,
    onStartupAssetReady,
    onStartupAssetUnready,
    onStartupAssetError,
    onArtworkSettled,
  } = props;
  const { mode } = useTheme();
  const waitsForWelcomeLayers = Boolean(
    vehicle.showroomAmbience &&
      vehicle.startup?.kind !== 'cinematic' &&
      revealing,
  );
  useLayoutEffect(
    () => () => onStartupAssetUnready?.('showroom'),
    [mode, onStartupAssetUnready, waitsForWelcomeLayers],
  );
  const onLoad = useCallback(() => {
    onStartupAssetReady?.('showroom');
    onArtworkSettled?.();
  }, [onArtworkSettled, onStartupAssetReady]);
  const onError = useCallback(() => {
    onStartupAssetError?.('showroom');
    onArtworkSettled?.();
  }, [onArtworkSettled, onStartupAssetError]);
  const startup = vehicle.startup;
  const rush = startup?.kind === 'rush-turn' ? startup : undefined;
  const revealAt = rush?.revealAt ?? 0;
  // The cutout and artwork share the same 16:9 crop and camera transform.
  const scale =
    rush &&
    keyframes(
      progress,
      [
        revealAt - 30,
        revealAt + 170,
        revealAt + 370,
        revealAt + 510,
        revealAt + 630,
      ],
      [1.13, 1.064, 1.022, 1.004, 1],
    );
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        scale && { transform: [{ scale }] },
        returnOpacity && [styles.returning, { opacity: returnOpacity }],
      ]}
    >
      {vehicle.lighting?.showroom || vehicle.showroomAmbience ? (
        <ThemedShowroom {...props} />
      ) : (
        <Animated.Image
          key={mode}
          testID="showroom-image"
          source={vehicle.showroom[mode]}
          onLoad={onLoad}
          onError={onError}
          resizeMode="cover"
          fadeDuration={0}
          style={styles.scene}
        />
      )}
      {revealing && rush && (
        <Animated.Image
          source={rush.mask}
          onLoad={() => onStartupAssetReady?.('mask')}
          onError={() => onStartupAssetError?.()}
          resizeMode="cover"
          fadeDuration={0}
          style={[
            styles.scene,
            styles.mask,
            {
              opacity: keyframes(
                progress,
                [revealAt + 60, revealAt + 180, revealAt + 400, revealAt + 570],
                [1, 0.9, 0.38, 0],
              ),
            },
          ]}
        />
      )}
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  scene: { width: '100%', height: '100%' },
  mask: { position: 'absolute', top: 0, left: 0 },
  hidden: { opacity: 0 },
  returning: { zIndex: 1 },
});
