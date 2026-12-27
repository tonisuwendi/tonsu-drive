import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { keyframes } from '../hooks/useStartupAnimation';
import { atlasOffset, cameraAt, tile, turn } from './rushTurn';
import { HudIcon } from './HudIcon';
import { useVehicle } from '../../settings/useVehicle';
import { approachAt, centerAt, exitAt, revealAt } from '../scene/startupTiming';

type Timeline = { progress: Animated.Value };
const letters = Array.from('TONSU DRIVE');

function IgnitionMark({ progress }: Timeline) {
  const opacity = keyframes(progress, [360, 500, 930, 1080], [0, 1, 1, 0]);
  const scale = keyframes(
    progress,
    [360, 650, 930, 1080],
    [0.94, 1, 1.01, 1.055],
  );
  return (
    <Animated.View
      style={[styles.signature, { opacity, transform: [{ scale }] }]}
    >
      <HudIcon name="mark" size={68} color="#AFE1FF" />
      <View style={styles.wordmark}>
        {letters.map((letter, i) => {
          const start = 400 + i * 23;
          return (
            <Animated.Text
              key={start}
              allowFontScaling={false}
              style={[
                styles.letter,
                {
                  opacity: keyframes(progress, [start, start + 110], [0, 1]),
                  transform: [
                    {
                      translateY: keyframes(
                        progress,
                        [start, start + 140],
                        [5, 0],
                      ),
                    },
                  ],
                },
              ]}
            >
              {letter}
            </Animated.Text>
          );
        })}
      </View>
      <Animated.View
        style={[
          styles.glint,
          {
            opacity: keyframes(
              progress,
              [410, 490, 740, 880],
              [0, 0.95, 0.8, 0],
            ),
            transform: [
              { translateX: keyframes(progress, [400, 770], [-175, 175]) },
            ],
          },
        ]}
      />
    </Animated.View>
  );
}

function Headlight({ progress, right }: Timeline & { right: boolean }) {
  const brightness = keyframes(
    progress,
    [1170, 1350, 1520, centerAt, centerAt + 140, centerAt + 315, exitAt],
    right ? [0, 0.8, 0.6, 0.92, 1, 0.95, 0] : [0, 0.92, 0.73, 0.92, 0.4, 0, 0],
  );
  const stretch = keyframes(
    progress,
    [1170, 1360, 1540, centerAt, centerAt + 245, centerAt + 455],
    [0.1, 0.65, 0.38, 0.68, right ? 1.42 : 0.35, 0.3],
  );
  return (
    <Animated.View
      style={[
        styles.lamp,
        {
          opacity: brightness,
          transform: [
            {
              translateX: keyframes(
                progress,
                turn.lampTimes,
                right ? turn.right : turn.left,
              ),
            },
            {
              scale: keyframes(
                progress,
                [1170, centerAt, centerAt + 245],
                [0.85, 0.76, 0.7],
              ),
            },
          ],
        },
      ]}
    >
      <View style={styles.halo} />
      <Animated.View
        style={[styles.streak, { transform: [{ scaleX: stretch }] }]}
      />
      <View style={styles.bulb} />
    </Animated.View>
  );
}

function ApproachingRush({
  progress,
  onTurnReady,
  onAssetError,
}: Timeline & { onTurnReady?: () => void; onAssetError?: () => void }) {
  const { width, height } = useWindowDimensions();
  const vehicle = useVehicle();
  const atlas = atlasOffset(progress);
  const path = Array.from({ length: (exitAt - approachAt) / 20 + 1 }, (_, i) =>
    cameraAt(approachAt + 20 * i, width, height),
  );
  const times = path.map(p => p.time);
  const scale = keyframes(
    progress,
    times,
    path.map(p => p.scale),
  );
  const translateX = keyframes(
    progress,
    times,
    path.map(p => p.x),
  );
  const translateY = keyframes(
    progress,
    times,
    path.map(p => p.y),
  );
  const shutter = keyframes(
    progress,
    [1020, 1160, 1290, 1440, 1580],
    [-92, -5, 130, 285, 400],
  );
  return (
    <Animated.View
      style={[
        styles.plate,
        { transform: [{ translateX }, { translateY }, { scale }] },
      ]}
    >
      <Animated.View
        style={[
          styles.viewport,
          {
            opacity: keyframes(
              progress,
              [1010, 1170, 1330, 1520],
              [0, 0.34, 0.83, 1],
            ),
          },
        ]}
      >
        <Animated.Image
          source={vehicle.startup.turn}
          onLoad={onTurnReady}
          onError={onAssetError}
          fadeDuration={0}
          resizeMode="stretch"
          resizeMethod="none"
          style={[
            styles.atlas,
            {
              transform: [
                { translateX: atlas.translateX },
                { translateY: atlas.translateY },
              ],
            },
          ]}
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.shutter,
          {
            opacity: keyframes(progress, [990, 1020, 1710, 1790], [0, 1, 1, 0]),
            transform: [{ translateY: shutter }],
          },
        ]}
      />
      <Headlight progress={progress} right={false} />
      <Headlight progress={progress} right />
    </Animated.View>
  );
}

// The light lingers in screen space after the car clears the left edge.
function LightTrail({ progress }: Timeline) {
  const { width } = useWindowDimensions();
  const times = [
    centerAt + 95,
    centerAt + 185,
    centerAt + 275,
    centerAt + 375,
    exitAt,
    exitAt + 140,
    revealAt + 130,
    revealAt + 280,
  ];
  const opacity = keyframes(
    progress,
    times,
    [0, 0.28, 0.98, 1, 0.96, 0.78, 0.32, 0],
  );
  const translateX = keyframes(
    progress,
    times,
    [0.06, 0.01, -0.08, -0.12, -0.16, -0.21, -0.3, -0.44].map(n => n * width),
  );
  const scaleX = keyframes(
    progress,
    times,
    [0.08, 0.4, 0.85, 1.1, 1.14, 0.97, 0.74, 0.4],
  );
  const scaleY = keyframes(
    progress,
    times,
    [0.1, 0.35, 1, 0.85, 0.67, 0.38, 0.19, 0.05],
  );
  return (
    <Animated.View
      style={[
        styles.trail,
        {
          opacity,
          transform: [
            { translateX },
            { rotate: '-1deg' },
            { scaleX },
            { scaleY },
          ],
        },
      ]}
    >
      <View style={styles.bloom} />
      <View style={styles.ribbon} />
      <View style={styles.filament} />
    </Animated.View>
  );
}

export function StartupOverlay({
  progress,
  isPlaying,
  onTurnReady,
  onAssetError,
}: Timeline & {
  isPlaying: boolean;
  onTurnReady?: () => void;
  onAssetError?: () => void;
}) {
  if (!isPlaying) return null;
  return (
    <View
      style={styles.root}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          styles.black,
          {
            opacity: keyframes(
              progress,
              [revealAt, revealAt + 160, revealAt + 390],
              [1, 0.62, 0],
            ),
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ambient,
          {
            opacity: keyframes(
              progress,
              [0, 400, 890, 1010],
              [0, 0.6, 0.74, 0],
            ),
          },
        ]}
      />
      <IgnitionMark progress={progress} />
      <ApproachingRush
        progress={progress}
        onTurnReady={onTurnReady}
        onAssetError={onAssetError}
      />
      <LightTrail progress={progress} />
    </View>
  );
}
const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  black: { ...StyleSheet.absoluteFill, backgroundColor: '#000' },
  ambient: {
    ...StyleSheet.absoluteFill,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #103366, #040F25 38%, #000000 73%)',
  },
  signature: { position: 'absolute', alignItems: 'center', gap: 12 },
  wordmark: { flexDirection: 'row', gap: 5 },
  letter: {
    color: '#F0F9FF',
    fontSize: 34,
    lineHeight: 42,
    fontWeight: '700',
    fontStyle: 'italic',
    textShadowColor: '#629ADD',
    textShadowRadius: 9,
  },
  glint: {
    position: 'absolute',
    bottom: 0,
    width: 120,
    height: 38,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFFFF, #8DCEFF 6%, rgba(63,139,255,0.42) 18%, transparent 66%)',
  },
  plate: { position: 'absolute', width: tile.width, height: tile.height },
  viewport: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  atlas: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: tile.width * tile.columns,
    height: tile.height * tile.rows,
  },
  shutter: {
    position: 'absolute',
    top: 0,
    width: '100%',
    height: '140%',
    experimental_backgroundImage:
      'linear-gradient(180deg, transparent, rgba(0,0,0,0.85) 17%, #000000 24%)',
  },
  lamp: {
    position: 'absolute',
    top: '48%',
    left: '50%',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  halo: {
    position: 'absolute',
    width: 348,
    height: 254,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFFFF, #9FE7FF 9%, rgba(48,130,255,0.75) 21%, rgba(20,85,255,0.32) 42%, transparent 70%)',
  },
  streak: {
    position: 'absolute',
    height: 14,
    width: 680,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFFFF, #B8F4FF 10%, rgba(52,146,255,0.78) 23%, transparent 71%)',
  },
  bulb: {
    position: 'absolute',
    height: 76,
    width: 128,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFFFF 14%, #D5F7FF 22%, rgba(109,212,255,0.55) 39%, transparent 70%)',
  },
  trail: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: '140%',
    height: '32%',
  },
  bloom: {
    ...StyleSheet.absoluteFill,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #E4FAFF, #67C2FF 5%, rgba(18,104,255,0.85) 16%, rgba(12,65,239,0.36) 35%, transparent 70%)',
  },
  ribbon: {
    position: 'absolute',
    width: '100%',
    height: '22%',
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFFFF 8%, #96EEFF 23%, rgba(31,139,255,0.73) 41%, transparent 69%)',
  },
  filament: {
    position: 'absolute',
    width: '88%',
    height: '4%',
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFFFF 24%, #A6F6FF 39%, transparent 70%)',
  },
});
