import { useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '../../design-system/ThemeProvider';
import { typography } from '../../design-system/tokens';

type TextVariant = keyof typeof typography;

type AppTextProps = TextProps & {
  children: ReactNode;
  variant?: TextVariant;
  muted?: boolean;
};

export function AppText({
  children,
  variant = 'body',
  muted = false,
  style,
  ...props
}: AppTextProps) {
  const { colors } = useTheme();

  const textStyle = useMemo<TextStyle>(
    () => ({
      ...typography[variant],
      color: muted ? colors.textSecondary : colors.textPrimary,
    }),
    [variant, muted, colors],
  );

  return (
    <Text {...props} style={[styles.base, textStyle, style]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    includeFontPadding: false,
  },
});
