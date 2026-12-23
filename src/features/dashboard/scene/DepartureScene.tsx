import { Animated, StyleSheet } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import type { Departure } from '../hooks/useDeparture';
import { keyframes } from '../hooks/useStartupAnimation';
import {
  rearCloseOffset,
  rearCloseScale,
  rearViewAt,
  roadEntersAt,
  roadCamera,
} from './departureCamera';

const art = {
  dark: {
    lake: require('../assets/departure/lake-dark.webp'),
    asphalt: require('../assets/departure/asphalt-dark.webp'),
    rush: require('../assets/departure/leave-dark.webp'),
  },
  light: {
    lake: require('../assets/departure/lake-light.webp'),
    asphalt: require('../assets/departure/asphalt-light.webp'),
    rush: require('../assets/departure/leave-light.webp'),
  },
};

// The artwork uses a 1440 x 810 stage. The car's contact point lies
// 92 units below the center of each transparent tile.
const camera = [350, 520, 740, 970, 1150, 1310, 1460, rearViewAt];
const columns = 6;
const rows = 7;

type Props = { departure: Departure; unit: number };
export function DepartureScene({ departure, unit }: Props) {
  const { mode } = useTheme();
  const { progress, onLoad, onError } = departure;
  const source = art[mode];
  const position = keyframes(
    progress,
    [350, 690, 960, 1290, 1510, rearViewAt],
    [0.5, 5.5, 13.5, 27.5, 37.5, 41.5],
  );
  const frame = Animated.subtract(position, Animated.modulo(position, 1));
  const column = Animated.modulo(frame, columns);
  const rowStart = Animated.subtract(frame, column);
  const tileWidth = 720 * unit;
  const tileHeight = 480 * unit;
  const pan = (values: number[]) =>
    keyframes(
      progress,
      camera,
      values.map(value => value * unit),
    );
  const transform = [
    { translateX: pan([0, -5, -24, -47, -52, -37, -16, 0]) },
    {
      translateY: pan([
        73,
        72,
        66,
        62,
        71,
        90,
        112,
        141 * rearCloseScale + rearCloseOffset,
      ]),
    },
    {
      scale: keyframes(progress, camera, [
        1,
        0.998,
        0.993,
        0.987,
        0.986,
        0.99,
        0.995,
        0.6983 * rearCloseScale,
      ]),
    },
  ];
  const plane = { width: 1440 * unit, height: 810 * unit };
  return (
    <>
      <Animated.View
        needsOffscreenAlphaCompositing
        style={[
          styles.stage,
          {
            opacity: keyframes(
              progress,
              [80, 340, rearViewAt, rearViewAt + 190],
              [0, 1, 1, 0],
            ),
          },
        ]}
      >
        <Animated.Image
          testID="departure-lake"
          source={source.lake}
          fadeDuration={0}
          onLoad={() => onLoad('lake')}
          onError={onError}
          style={[
            styles.layer,
            plane,
            {
              transform: [
                {
                  translateX: keyframes(
                    progress,
                    [350, 850, 1410],
                    [0, 10 * unit, 60 * unit],
                  ),
                },
                {
                  translateY: keyframes(
                    progress,
                    [350, 850, 1170, 1410],
                    [0, -10 * unit, -45 * unit, -75 * unit],
                  ),
                },
                {
                  scale: keyframes(
                    progress,
                    [350, 850, 1170, 1410],
                    [1, 1.04, 1.13, 1.2],
                  ),
                },
              ],
            },
          ]}
        />
        <Animated.Image
          testID="departure-asphalt"
          source={source.asphalt}
          fadeDuration={0}
          onLoad={() => onLoad('asphalt')}
          onError={onError}
          style={[
            styles.layer,
            plane,
            {
              opacity: keyframes(
                progress,
                [roadEntersAt, 930, 1130, 1410],
                [0, 0.14, 0.58, 1],
              ),
              transform: roadCamera(progress, unit, 'entrance'),
            },
          ]}
        />
        <Animated.View
          style={[
            styles.stage,
            { transform: roadCamera(progress, unit, 'vehicle') },
          ]}
        >
          <Animated.View
            style={[
              styles.window,
              { width: tileWidth, height: tileHeight, transform },
            ]}
          >
            <Animated.Image
              testID="departure-rush"
              source={source.rush}
              resizeMethod="none"
              resizeMode="stretch"
              fadeDuration={0}
              onLoad={() => onLoad('rush')}
              onError={onError}
              style={{
                width: columns * tileWidth,
                height: rows * tileHeight,
                transform: [
                  { translateX: Animated.multiply(column, -tileWidth) },
                  {
                    translateY: Animated.multiply(
                      rowStart,
                      -tileHeight / columns,
                    ),
                  },
                ],
              }}
            />
          </Animated.View>
        </Animated.View>
      </Animated.View>
      {[807, 989].map(x => (
        <Animated.View
          key={x}
          style={[
            styles.lamp,
            {
              width: 114 * unit,
              height: 104 * unit,
              opacity: keyframes(
                progress,
                [0, 130, 270, 410, 550],
                [0, 0.85, 0.93, 0.4, 0],
              ),
              transform: [
                { translateX: (x - 720) * unit },
                { translateY: -78 * unit },
              ],
            },
          ]}
        />
      ))}
    </>
  );
}
const styles = StyleSheet.create({
  stage: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  layer: { position: 'absolute' },
  window: { position: 'absolute', overflow: 'hidden' },
  lamp: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFAD1, #FF6840 7%, rgba(255,23,43,0.60) 15%, rgba(255,19,28,0.19) 36%, transparent 70%)',
  },
});
