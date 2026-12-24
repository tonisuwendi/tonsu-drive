import { useMemo } from 'react';
import { Pressable, processColor, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { useLauncherPreferences } from '../../settings/LauncherPreferencesProvider';
import type { SpeedometerStyle } from '../personalization';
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
  statusLabel,
  onResolveStatus,
  actionLabel,
}: {
  reading: SpeedReading;
  width: number;
  previewStart?: number;
  starting?: boolean;
  statusLabel?: string;
  onResolveStatus?: () => void;
  actionLabel?: string;
}) {
  const { mode } = useTheme();
  const { preferences } = useLauncherPreferences();
  const current =
    reading && Number.isFinite(reading.kmh) && reading.kmh >= 0
      ? reading
      : null;
  const simulated =
    current?.kind === 'simulation' || (!current && previewStart !== undefined);
  const label = simulated
    ? 'Simulated speed'
    : current?.source ?? statusLabel ?? 'Speed unavailable';
  return (
    <View style={styles.instrument}>
      <SpeedometerFace
        reading={current}
        width={width}
        previewStart={current ? undefined : previewStart}
        instrumentStyle={preferences.speedometerStyle}
      />
      <Pressable
        disabled={!onResolveStatus}
        onPress={onResolveStatus}
        accessibilityRole={onResolveStatus ? 'button' : undefined}
        accessibilityLabel={
          onResolveStatus ? `${label}. ${actionLabel}` : label
        }
        style={onResolveStatus ? styles.action : undefined}
      >
        <AppText
          variant="caption"
          style={[
            styles.source,
            mode === 'light' ? styles.sourceLight : styles.sourceDark,
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {starting
            ? simulated
              ? 'Starting drive · Simulated speed'
              : 'Starting drive'
            : label}
        </AppText>
        {onResolveStatus && (
          <AppText variant="caption" style={styles.source}>
            {actionLabel}
          </AppText>
        )}
      </Pressable>
    </View>
  );
}

// The Settings previews render this same face with a fixed illustrative reading.
export function SpeedometerFace({
  reading,
  width,
  instrumentStyle,
  illustration = false,
  previewStart,
}: {
  reading: SpeedReading;
  width: number;
  instrumentStyle: SpeedometerStyle;
  illustration?: boolean;
  previewStart?: number;
}) {
  const { mode, colors } = useTheme();
  const { preferences } = useLauncherPreferences();
  const dark = mode === 'dark';
  const originalArc =
    preferences.accentColor === 'blue' && instrumentStyle === 'modern-arc';
  const palette = useMemo(
    () => ({
      foreground: processColor(dark ? '#F4F9FF' : '#0B2242') as number,
      secondary: processColor(dark ? '#B8CDEA' : '#203F64') as number,
      accent: processColor(
        originalArc ? (dark ? '#645CFF' : '#203AB2') : colors.accent,
      ) as number,
      track: processColor(dark ? '#A3B9E0' : '#1C4C80') as number,
      glow: processColor(
        originalArc ? (dark ? '#168DFF' : '#127FBE') : colors.accent,
      ) as number,
      halo: processColor(
        dark ? 'rgba(2,13,29,0.58)' : 'rgba(238,250,255,0.76)',
      ) as number,
      glint: processColor(
        originalArc ? (dark ? '#BEFFFF' : '#A2F8F6') : colors.accent,
      ) as number,
    }),
    [dark, originalArc, colors.accent],
  );
  const size = { width, height: Math.round(width * (190 / 264)) };
  if (NativeGauge) {
    return (
      <NativeGauge
        style={size}
        palette={palette}
        reading={reading}
        previewStart={previewStart}
        instrumentStyle={instrumentStyle}
        illustration={illustration}
      />
    );
  }

  const fraction = Math.min(1, (reading?.kmh ?? 0) / 160);
  return (
    <View style={[styles.fallback, size]}>
      {instrumentStyle !== 'digital' && (
        <View
          style={[
            styles.fallbackDial,
            {
              borderColor: colors.accent,
              width: width * (instrumentStyle === 'analog' ? 0.67 : 0.87),
            },
            instrumentStyle === 'modern-arc' && styles.fallbackArc,
          ]}
        />
      )}
      {instrumentStyle === 'analog' && reading && (
        <View
          style={[
            styles.fallbackNeedle,
            {
              width: width * 0.28,
              backgroundColor: colors.accent,
              transform: [{ rotate: `${135 + fraction * 270}deg` }],
            },
          ]}
        />
      )}
      <AppText
        style={{
          fontSize: width * (instrumentStyle === 'analog' ? 0.16 : 0.27),
          fontVariant: ['tabular-nums'],
        }}
      >
        {reading ? Math.round(reading.kmh) : '– –'}
      </AppText>
      <AppText style={{ fontSize: Math.max(9, width * 0.06) }}>km/h</AppText>
      {instrumentStyle === 'digital' && (
        <View
          style={[styles.fallbackTrack, { backgroundColor: colors.border }]}
        >
          <View
            style={[
              styles.fallbackFill,
              { width: `${fraction * 100}%`, backgroundColor: colors.accent },
            ]}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  instrument: { alignItems: 'center' },
  action: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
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
  fallbackDial: {
    position: 'absolute',
    height: '96%',
    borderWidth: 2,
    borderRadius: 160,
  },
  fallbackArc: { borderBottomColor: 'transparent', borderBottomWidth: 0 },
  fallbackNeedle: {
    position: 'absolute',
    top: '30%',
    left: '50%',
    height: 2,
    transformOrigin: 'left center',
  },
  fallbackFill: { height: '100%' },
  fallbackTrack: {
    width: '74%',
    height: 4,
    marginTop: 4,
    borderRadius: 4,
    overflow: 'hidden',
  },
});
