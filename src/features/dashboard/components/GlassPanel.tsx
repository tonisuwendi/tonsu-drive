import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';

type Props = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  strong?: boolean;
}>;

export function GlassPanel({ children, style, strong }: Props) {
  const { mode, colors } = useTheme();
  return (
    <View
      style={[
        styles.glass,
        mode === 'dark' ? styles.dark : styles.light,
        {
          backgroundColor: strong
            ? colors.glassSurfaceStrong
            : colors.glassSurface,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function ShowroomPanel({ children, style }: Omit<Props, 'strong'>) {
  const { mode } = useTheme();
  return (
    <GlassPanel
      style={[
        styles.showroom,
        mode === 'dark' ? styles.showroomDark : styles.showroomLight,
        style,
      ]}
    >
      {children}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  showroom: { borderRadius: 15, overflow: 'hidden' },
  showroomDark: {
    experimental_backgroundImage:
      'linear-gradient(140deg, rgba(100,137,184,0.18), rgba(9,21,48,0.22))',
  },
  showroomLight: {
    experimental_backgroundImage:
      'linear-gradient(140deg, rgba(255,255,255,0.56), rgba(195,218,246,0.17))',
  },
  glass: {
    borderRadius: 26,
    borderWidth: 1,
    boxShadow: '0 8px 28px rgba(2,10,32,0.14)',
  },
  dark: {
    borderColor: 'rgba(219,233,255,0.21)',
    borderTopColor: 'rgba(236,248,255,0.46)',
    experimental_backgroundImage:
      'linear-gradient(145deg, rgba(157,192,255,0.23), rgba(104,130,193,0.08) 55%, rgba(130,163,255,0.17))',
  },
  light: {
    borderColor: 'rgba(255,255,255,0.65)',
    borderTopColor: '#FFF',
    experimental_backgroundImage:
      'linear-gradient(145deg, rgba(255,255,255,0.6), rgba(204,226,255,0.16))',
  },
});
