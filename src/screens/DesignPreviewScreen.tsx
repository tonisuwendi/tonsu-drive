import { useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  radius,
  spacing,
  touchTarget,
  typography,
} from '../design-system/tokens';
import { useTheme } from '../design-system/ThemeProvider';
import type { ThemeColors } from '../design-system/themes';

export function DesignPreviewScreen() {
  const insets = useSafeAreaInsets();
  const { mode, colors, toggleTheme } = useTheme();

  const styles = useMemo(() => createStyles(colors), [colors]);

  const nextMode = mode === 'dark' ? 'Light' : 'Dark';

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: Math.max(insets.top, spacing.lg),
          paddingBottom: Math.max(insets.bottom, spacing.lg),
          paddingLeft: Math.max(insets.left, spacing.xl),
          paddingRight: Math.max(insets.right, spacing.xl),
        },
      ]}
    >
      <StatusBar
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
      />

      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>
            TONSU <Text style={styles.logoAccent}>DRIVE</Text>
          </Text>

          <Text style={styles.headerCaption}>Design foundation / 01</Text>
        </View>

        <Pressable
          testID="theme-toggle"
          accessibilityRole="button"
          accessibilityLabel={`Switch to ${nextMode} theme`}
          accessibilityHint="Changes the preview theme without saving it"
          onPress={toggleTheme}
          style={({ pressed }) => [
            styles.themeButton,
            pressed && styles.themeButtonPressed,
          ]}
        >
          <Text style={styles.themeButtonText}>Switch to {nextMode}</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.statusRow}>
            <View style={styles.statusDot} />
            <Text style={styles.overline}>ENGINEERING DESIGN SYSTEM</Text>
          </View>

          <Text style={styles.display}>Focus meets motion.</Text>

          <Text style={styles.description}>
            A calm, focused interface for every journey.
          </Text>
        </View>

        <View style={styles.cardRow}>
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>01 / TYPOGRAPHY</Text>

            <Text style={styles.heading}>Quiet by design.</Text>

            <Text style={styles.body}>
              Designed for clarity, readability, and effortless interaction.
            </Text>

            <Text style={styles.caption}>
              System font · Consistent type scale
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionLabel}>02 / SEMANTIC COLORS</Text>

            <View style={styles.swatchRow}>
              <View style={styles.swatchItem}>
                <View
                  style={[styles.swatch, { backgroundColor: colors.accent }]}
                />
                <Text style={styles.swatchLabel}>Accent</Text>
              </View>

              <View style={styles.swatchItem}>
                <View
                  style={[styles.swatch, { backgroundColor: colors.surface }]}
                />
                <Text style={styles.swatchLabel}>Surface</Text>
              </View>

              <View style={styles.swatchItem}>
                <View
                  style={[styles.swatch, { backgroundColor: colors.positive }]}
                />
                <Text style={styles.swatchLabel}>Positive</Text>
              </View>
            </View>

            <Text style={styles.caption}>
              Spacing scale: 4 / 8 / 12 / 16 / 24 / 32 / 48
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Text style={styles.footerText}>T O N S U D R I V E</Text>

        <Text style={styles.footerText}>ANDROID AUTOMOTIVE-STYLE LAUNCHER</Text>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },

    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.md,
    },

    logo: {
      ...typography.heading,
      color: colors.textPrimary,
      letterSpacing: 1,
    },

    logoAccent: {
      color: colors.accent,
    },

    headerCaption: {
      ...typography.caption,
      color: colors.textSecondary,
      marginTop: spacing.xxs,
    },

    themeButton: {
      minHeight: touchTarget.minimum,
      paddingHorizontal: spacing.lg,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.pill,
    },

    themeButtonPressed: {
      opacity: 0.7,
    },

    themeButtonText: {
      ...typography.label,
      color: colors.textPrimary,
    },

    scroll: {
      flex: 1,
      marginTop: spacing.xl,
    },

    content: {
      width: '100%',
      maxWidth: 1160,
      alignSelf: 'center',
      paddingBottom: spacing.xl,
    },

    hero: {
      paddingVertical: spacing.lg,
    },

    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.md,
    },

    statusDot: {
      width: 8,
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.positive,
    },

    overline: {
      ...typography.overline,
      color: colors.textSecondary,
    },

    display: {
      ...typography.display,
      color: colors.textPrimary,
    },

    description: {
      ...typography.body,
      color: colors.textSecondary,
      marginTop: spacing.sm,
    },

    cardRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
      marginTop: spacing.lg,
    },

    card: {
      flexGrow: 1,
      flexBasis: 320,
      minWidth: 260,
      minHeight: 240,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.lg,
      padding: spacing.lg,
    },

    sectionLabel: {
      ...typography.overline,
      color: colors.accent,
      marginBottom: spacing.lg,
    },

    heading: {
      ...typography.heading,
      color: colors.textPrimary,
    },

    body: {
      ...typography.body,
      color: colors.textSecondary,
      marginTop: spacing.sm,
    },

    caption: {
      ...typography.caption,
      color: colors.textSecondary,
      marginTop: spacing.lg,
    },

    swatchRow: {
      flexDirection: 'row',
      gap: spacing.lg,
    },

    swatchItem: {
      alignItems: 'center',
      gap: spacing.xs,
    },

    swatch: {
      width: 52,
      height: 52,
      borderRadius: radius.sm,
      borderColor: colors.border,
      borderWidth: 1,
    },

    swatchLabel: {
      ...typography.caption,
      color: colors.textSecondary,
    },

    footer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: spacing.md,
    },

    footerText: {
      ...typography.caption,
      color: colors.textSecondary,
      letterSpacing: 1,
    },
  });
}
