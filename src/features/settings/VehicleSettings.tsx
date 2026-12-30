import { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import type { ThemeMode } from '../../design-system/themes';
import { vehicles } from '../dashboard/scene/sceneArtwork';
import { useLauncherPreferences } from './LauncherPreferencesProvider';
import { Options } from './SettingsControls';
import { useVehicle } from './useVehicle';

const sceneChoices = [
  { value: 'showroom', label: 'Showroom' },
  { value: 'driving', label: 'Driving' },
] as const;

const lightingChoices = [
  { value: 'light', label: 'Day' },
  { value: 'dark', label: 'Night' },
] as const;

type PreviewScene = (typeof sceneChoices)[number]['value'];

export function VehicleSettings() {
  const { mode, colors } = useTheme();
  const { width } = useWindowDimensions();
  const { setPreference } = useLauncherPreferences();
  const vehicle = useVehicle();
  const [scene, setScene] = useState<PreviewScene>('showroom');
  const [lighting, setLighting] = useState<ThemeMode>(mode);
  const { width: artworkWidth, height: artworkHeight } =
    vehicle.scene[scene].canvas;
  const wide = width >= 850;

  return (
    <View style={[styles.gallery, wide && styles.wide]}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Choose vehicle"
        style={[styles.catalog, wide ? styles.catalogWide : styles.catalogRow]}
      >
        {vehicles.map(profile => {
          const checked = profile.id === vehicle.id;
          return (
            <Pressable
              key={profile.id}
              accessibilityRole="radio"
              accessibilityLabel={profile.name}
              accessibilityState={{ checked }}
              onPress={() => setPreference('vehicle', profile.id)}
              style={({ pressed }) => [
                styles.card,
                !wide && styles.cardFlex,
                {
                  backgroundColor: checked
                    ? colors.surfaceElevated
                    : colors.surface,
                  borderColor: checked ? colors.accent : colors.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View style={styles.thumbnail}>
                <Image
                  source={profile.showroom[mode]}
                  style={styles.thumbnailImage}
                  resizeMode="cover"
                  resizeMethod="resize"
                  fadeDuration={0}
                />
              </View>
              <View style={styles.cardLabel}>
                <AppText
                  variant="label"
                  style={[styles.cardName, checked && { color: colors.accent }]}
                >
                  {profile.name}
                </AppText>
                <View
                  style={[
                    styles.radio,
                    { borderColor: checked ? colors.accent : colors.textMuted },
                  ]}
                >
                  {checked && (
                    <View
                      style={[
                        styles.radioCenter,
                        { backgroundColor: colors.accent },
                      ]}
                    />
                  )}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.preview}>
        <View
          style={[
            styles.previewFrame,
            {
              aspectRatio: artworkWidth / artworkHeight,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Image
            key={`${vehicle.id}:${scene}:${lighting}`}
            accessibilityLabel={`${vehicle.name}, ${
              scene === 'showroom' ? 'Showroom' : 'Driving'
            }, ${lighting === 'light' ? 'Day' : 'Night'} preview`}
            accessible
            source={vehicle[scene][lighting]}
            style={styles.previewImage}
            resizeMode="contain"
            resizeMethod="resize"
            fadeDuration={0}
          />
        </View>
        <View style={styles.previewControls}>
          <Options
            label="Preview scene"
            options={sceneChoices}
            value={scene}
            onChange={setScene}
          />
          <Options
            label="Preview lighting"
            options={lightingChoices}
            value={lighting}
            onChange={setLighting}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gallery: { gap: spacing.lg },
  wide: { flexDirection: 'row', alignItems: 'flex-start' },
  catalog: { gap: spacing.md },
  catalogWide: { flex: 1 },
  catalogRow: { flexDirection: 'row' },
  card: { borderWidth: 2, borderRadius: radius.md, overflow: 'hidden' },
  cardFlex: { flex: 1 },
  thumbnail: { aspectRatio: 2.2, overflow: 'hidden' },
  thumbnailImage: {
    position: 'absolute',
    width: '149%',
    height: '185%',
    left: '-24.5%',
    top: '-53%',
  },
  cardLabel: {
    minHeight: touchTarget.comfortable,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  cardName: { flexShrink: 1, fontSize: 16 },
  radio: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCenter: { width: 10, height: 10, borderRadius: radius.pill },
  preview: { flex: 1.9, minWidth: 0 },
  previewFrame: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  previewImage: { width: '100%', height: '100%' },
  previewControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.lg,
  },
});
