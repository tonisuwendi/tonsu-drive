import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import type { SceneState } from '../state/sceneMachine';
import { GlassPanel } from './GlassPanel';
import { HudIcon } from './HudIcon';

type Props = { scene: SceneState; compact: boolean; onPress: () => void };

const controls = {
  showroom: {
    label: 'Preview drive',
    caption: '2014',
    icon: 'drive',
    accessibilityLabel: 'Start driving preview',
  },
  transitioning: {
    label: 'Starting…',
    caption: 'Starting…',
    icon: 'pause',
    accessibilityLabel: 'Starting driving preview',
  },
  moving: {
    label: 'Pause',
    caption: 'In motion',
    icon: 'pause',
    accessibilityLabel: 'Stop simulated motion',
  },
  stopped: {
    label: 'Resume',
    caption: 'Paused',
    icon: 'play',
    accessibilityLabel: 'Resume simulated motion',
  },
} as const;

export function SceneControls({ scene, compact, onPress }: Props) {
  const { colors } = useTheme();
  const parked = scene.phase === 'showroom';
  const busy = scene.phase === 'transitioning';
  const control =
    controls[scene.phase === 'driving' ? scene.motion : scene.phase];
  return (
    <GlassPanel strong style={[styles.panel, compact && styles.small]}>
      <View style={styles.row}>
        {!compact && (
          <View style={[styles.thumbnail, styles.vehicle]}>
            <HudIcon
              name={parked ? 'car' : 'drive'}
              color={colors.accent}
              size={29}
            />
          </View>
        )}
        <View style={styles.copy}>
          <AppText
            variant="label"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={styles.title}
          >
            {parked ? 'Toyota Rush' : 'Drive simulation'}
          </AppText>
          {!compact && (
            <AppText
              variant="caption"
              style={styles.caption}
              muted
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {control.caption}
            </AppText>
          )}
        </View>
      </View>
      <Pressable
        testID={parked ? 'start-driving-preview' : 'toggle-driving-motion'}
        accessibilityRole="button"
        accessibilityLabel={control.accessibilityLabel}
        disabled={busy}
        onPress={onPress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        {!compact && <HudIcon name={control.icon} color="#FFF" size={21} />}
        <AppText variant="label" style={styles.buttonLabel}>
          {control.label}
        </AppText>
        {parked && !compact && <HudIcon name="arrow" color="#FFF" size={16} />}
      </Pressable>
    </GlassPanel>
  );
}

export function MediaPanel({ compact }: { compact: boolean }) {
  const { colors } = useTheme();
  return (
    <GlassPanel strong style={[styles.panel, compact && styles.small]}>
      <View style={styles.row}>
        {!compact && (
          <View style={[styles.thumbnail, styles.album]}>
            <HudIcon name="media" color="#FFF" size={26} />
          </View>
        )}
        <View style={styles.copy}>
          <AppText variant="label" style={styles.title}>
            Media
          </AppText>
          {!compact && (
            <AppText
              variant="caption"
              style={styles.caption}
              muted
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              Nothing playing
            </AppText>
          )}
        </View>
        {!compact && (
          <View style={styles.equalizer}>
            {[8, 18, 12, 21, 9].map(h => (
              <View
                key={h}
                style={[
                  styles.bar,
                  { height: h, backgroundColor: colors.accent },
                ]}
              />
            ))}
          </View>
        )}
      </View>
      <View
        style={styles.controls}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <HudIcon name="prev" color={colors.textSecondary} size={22} />
        <View style={[styles.play, { backgroundColor: colors.glassHighlight }]}>
          <HudIcon name="play" color={colors.textPrimary} size={20} />
        </View>
        <HudIcon name="next" color={colors.textSecondary} size={22} />
      </View>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 16, gap: 16 },
  small: { padding: 8, borderRadius: 18, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  thumbnail: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicle: {
    backgroundColor: 'rgba(93,161,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(153,207,255,0.26)',
  },
  album: {
    backgroundColor: '#7D68CC',
    experimental_backgroundImage:
      'linear-gradient(145deg, #FFBD87, #E987AE 32%, #9868D9 57%, #3455CB)',
  },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '500' },
  caption: { fontSize: 14, lineHeight: 20 },
  button: {
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#306DFA',
    experimental_backgroundImage: 'linear-gradient(110deg, #268FFE, #415EF2)',
    borderWidth: 1,
    borderColor: 'rgba(195,226,255,0.38)',
  },
  buttonLabel: { color: '#FFF', fontSize: 16, fontWeight: '500' },
  pressed: { opacity: 0.7 },
  controls: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
  },
  play: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    width: 46,
    borderRadius: 24,
  },
  equalizer: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bar: { width: 3, borderRadius: 2 },
});
