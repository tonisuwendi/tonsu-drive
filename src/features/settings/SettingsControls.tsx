import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { radius, spacing, touchTarget } from '../../design-system/tokens';
import { useTheme } from '../../design-system/ThemeProvider';

export function SettingsAction({
  label,
  onPress,
  disabled,
  link,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  link?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={link ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: colors.surfaceElevated,
          opacity: pressed || disabled ? 0.6 : 1,
        },
      ]}
    >
      <AppText variant="label" style={{ color: colors.accent }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function SettingsRow({
  title,
  detail,
  children,
}: PropsWithChildren<{ title: string; detail?: string }>) {
  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        <AppText style={styles.title}>{title}</AppText>
        {detail && (
          <AppText muted variant="label">
            {detail}
          </AppText>
        )}
      </View>
      {children}
    </View>
  );
}

export function SwitchRow({
  label,
  detail,
  value,
  onChange,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <SettingsRow title={label} detail={detail}>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        hitSlop={{ left: 12, right: 12 }}
        trackColor={{ false: colors.textMuted, true: colors.accent }}
        thumbColor={value ? colors.accentContrast : colors.textSecondary}
        style={styles.switch}
      />
    </SettingsRow>
  );
}

export function Options<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string; swatch?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.optionGroup}>
      <AppText style={styles.title}>{label}</AppText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={styles.options}
      >
        {options.map(option => {
          const checked = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked }}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: checked
                    ? colors.accent
                    : colors.surfaceElevated,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              {option.swatch && (
                <View
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: option.swatch,
                      borderColor: checked
                        ? colors.accentContrast
                        : colors.border,
                    },
                  ]}
                />
              )}
              <AppText
                variant="label"
                style={{
                  color: checked ? colors.accentContrast : colors.textPrimary,
                }}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function SettingsGroup({ children }: { children: ReactNode[] }) {
  const { colors } = useTheme();
  return (
    <View>
      {children.map((child, index) => (
        <View
          key={index}
          style={
            index > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
            }
          }
        >
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 80,
  },
  copy: { flex: 1, minWidth: 138, gap: spacing.xxs },
  title: { fontSize: 18, fontWeight: '600' },
  action: {
    minHeight: touchTarget.comfortable,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    flexShrink: 1,
  },
  switch: { minHeight: touchTarget.comfortable, minWidth: 64 },
  optionGroup: { paddingVertical: spacing.md, gap: spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  swatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
  option: {
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: touchTarget.comfortable,
    minWidth: 104,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
