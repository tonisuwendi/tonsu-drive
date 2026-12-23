import { useMemo } from 'react';
import { processColor, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { NativeGauge } from '../native/dashboardViews';

// Pass null when a provider has lost its fix or its last sample is stale.
export type SpeedReading =
  | { kind: 'verified'; kmh: number; source: string }
  | { kind: 'simulation'; kmh: number }
  | null;

export function Speedometer({
  reading,
  width,
  previewStart,
  starting = false,
}: {
  reading: SpeedReading;
  width: number;
  previewStart?: number;
  starting?: boolean;
}) {
  const { mode } = useTheme();
  const current =
    reading && Number.isFinite(reading.kmh) && reading.kmh >= 0
      ? reading
      : null;
  const palette = useMemo(
    () => ({
      foreground: processColor(
        mode === 'dark' ? '#F4F9FF' : '#0B2242',
      ) as number,
      secondary: processColor(
        mode === 'dark' ? '#B8CDEA' : '#203F64',
      ) as number,
      accent: processColor(mode === 'dark' ? '#645CFF' : '#203AB2') as number,
      track: processColor(mode === 'dark' ? '#A3B9E0' : '#1C4C80') as number,
      glow: processColor(mode === 'dark' ? '#168DFF' : '#127FBE') as number,
      halo: processColor(
        mode === 'dark' ? 'rgba(2,13,29,0.58)' : 'rgba(238,250,255,0.76)',
      ) as number,
      glint: processColor(mode === 'dark' ? '#BEFFFF' : '#A2F8F6') as number,
    }),
    [mode],
  );
  const label =
    current?.kind === 'simulation' || (!current && previewStart !== undefined)
      ? 'Simulated speed'
      : current?.source ?? 'Speed unavailable';
  const size = { width, height: Math.round(width * (190 / 264)) };
  return (
    <View style={styles.instrument}>
      {NativeGauge ? (
        <NativeGauge
          style={size}
          palette={palette}
          reading={current}
          previewStart={current ? undefined : previewStart}
        />
      ) : (
        <View style={[styles.fallback, size]}>
          <AppText variant="display">
            {current ? Math.round(current.kmh) : '– –'}
          </AppText>
          <AppText variant="caption">km/h</AppText>
        </View>
      )}
      <AppText
        variant="caption"
        style={[
          styles.source,
          mode === 'light' ? styles.sourceLight : styles.sourceDark,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {starting ? 'Starting drive' : label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  instrument: { alignItems: 'center' },
  source: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
  sourceDark: {
    color: '#D0E2F9',
    textShadowColor: '#081427',
    textShadowRadius: 3,
  },
  sourceLight: {
    color: '#163657',
    textShadowColor: '#F0FAFF',
    textShadowRadius: 3,
  },
  fallback: { alignItems: 'center', justifyContent: 'center' },
});
