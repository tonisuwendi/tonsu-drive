import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../design-system/ThemeProvider';
import { radius, spacing } from '../../design-system/tokens';
import { AppText } from './AppText';

type InfoCardProps = {
  title: string;
  subtitle?: string;
  children?: ReactNode;
};

export function InfoCard({ title, subtitle, children }: InfoCardProps) {
  const { colors } = useTheme();

  const containerStyle = useMemo(
    () => ({
      backgroundColor: colors.surface,
      borderColor: colors.border,
    }),
    [colors],
  );

  return (
    <View style={[styles.container, containerStyle]}>
      <AppText variant="overline" muted>
        {title}
      </AppText>

      {subtitle ? (
        <AppText variant="label" style={styles.subtitle}>
          {subtitle}
        </AppText>
      ) : null}

      {children ? <View style={styles.content}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 106,
    overflow: 'hidden',
  },
  subtitle: {
    marginTop: spacing.xs,
  },
  content: {
    marginTop: spacing.sm,
  },
});
