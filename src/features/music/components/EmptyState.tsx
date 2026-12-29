import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/ui/AppText';
import { useTheme } from '../../../design-system/ThemeProvider';
import { radius, spacing, touchTarget } from '../../../design-system/tokens';
import { useMusicLayout } from '../musicLayout';
import { MusicIcon, type MusicIconName } from './MusicIcon';

type Action = {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
};

type Props = {
  icon?: MusicIconName;
  loading?: boolean;
  title: string;
  message?: string;
  actions?: Action[];
};

export function EmptyState({
  icon = 'media',
  loading = false,
  title,
  message,
  actions,
}: Props) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const layout = useMusicLayout();

  return (
    <View style={[styles.container, layout.isNarrow && styles.containerNarrow]}>
      <View
        style={[styles.emblem, dark ? styles.emblemDark : styles.emblemLight]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <MusicIcon name={icon} size={28} color={colors.accent} />
        )}
      </View>

      <AppText
        variant="heading"
        style={[styles.title, layout.isNarrow && styles.titleNarrow]}
      >
        {title}
      </AppText>

      {!!message && (
        <AppText muted style={styles.message}>
          {message}
        </AppText>
      )}

      {actions && actions.length > 0 && (
        <View style={styles.actions}>
          {actions.map(action => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              accessibilityState={{ disabled: action.disabled }}
              disabled={action.disabled}
              onPress={action.onPress}
              style={({ pressed }) => [
                styles.button,
                action.primary
                  ? { backgroundColor: colors.accent }
                  : {
                      backgroundColor: colors.surfaceElevated,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
                (pressed || action.disabled) && {
                  opacity: action.disabled ? 0.45 : 0.78,
                },
              ]}
            >
              <AppText
                variant="label"
                style={{
                  color: action.primary
                    ? colors.accentContrast
                    : colors.textPrimary,
                }}
              >
                {action.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  containerNarrow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  emblem: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xxs,
  },
  emblemDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  emblemLight: {
    backgroundColor: 'rgba(16, 24, 36, 0.05)',
    borderColor: 'rgba(16, 24, 36, 0.08)',
  },
  title: {
    fontSize: 21,
    lineHeight: 28,
    textAlign: 'center',
  },
  titleNarrow: {
    fontSize: 19,
    lineHeight: 25,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 440,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  button: {
    minHeight: touchTarget.minimum,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
