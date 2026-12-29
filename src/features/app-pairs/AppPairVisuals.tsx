import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { AppIcon } from '../dock/AppIcon';
import { MusicIcon } from '../music/components/MusicIcon';
import type { ResolvedPairTarget } from './helpers';

export function SplitPaneIcon({
  size = 20,
  color,
}: {
  size?: number;
  color: string;
}) {
  const stroke = Math.max(1.5, Math.round(size * 0.09 * 10) / 10);
  const outerRadius = Math.max(3, Math.round(size * 0.22));
  const innerHeight = Math.round(size * 0.78);
  return (
    <View
      accessible={false}
      style={[
        styles.splitFrame,
        {
          width: size,
          height: innerHeight,
          borderRadius: outerRadius,
          borderWidth: stroke,
          borderColor: color,
        },
      ]}
    >
      <View
        style={[styles.splitDivider, { width: stroke, backgroundColor: color }]}
      />
    </View>
  );
}

export function PairTargetBadge({
  target,
  size = 38,
}: {
  target?: ResolvedPairTarget;
  size?: number;
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const boxSize = Math.round(size * 1.18);
  const borderRadius = Math.round(boxSize * 0.26);
  const emptyBg = dark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(16, 24, 36, 0.04)';
  const subtleBg = dark
    ? 'rgba(255, 255, 255, 0.07)'
    : 'rgba(16, 24, 36, 0.05)';

  if (!target) {
    return (
      <View
        style={[
          styles.badge,
          styles.emptyBadge,
          {
            width: boxSize,
            height: boxSize,
            borderRadius,
            borderColor: colors.glassBorder,
            backgroundColor: emptyBg,
          },
        ]}
      >
        <MusicIcon
          name="plus"
          size={Math.round(size * 0.44)}
          color={colors.textMuted}
        />
      </View>
    );
  }

  const issue =
    target.status === 'unavailable' || target.status === 'restricted';
  const warningColor = dark ? '#F5B971' : '#B25E09';
  const warningBg = dark
    ? 'rgba(245, 185, 113, 0.14)'
    : 'rgba(178, 94, 9, 0.10)';

  return (
    <View
      style={[
        styles.badge,
        {
          width: boxSize,
          height: boxSize,
          borderRadius,
          backgroundColor: issue ? warningBg : subtleBg,
          borderColor: issue ? warningColor : colors.glassBorder,
        },
      ]}
    >
      {target.app ? (
        <AppIcon app={target.app} size={size} />
      ) : (
        <MusicIcon
          name="apps"
          size={Math.round(size * 0.56)}
          color={issue ? warningColor : colors.textMuted}
        />
      )}
      {issue && (
        <View
          style={[
            styles.issueDot,
            {
              backgroundColor: warningColor,
              borderColor: colors.surface,
            },
          ]}
        >
          <AppText style={styles.issueMark}>!</AppText>
        </View>
      )}
    </View>
  );
}

export function PairedIconsBadge({
  first,
  second,
  iconSize = 34,
}: {
  first: ResolvedPairTarget;
  second: ResolvedPairTarget;
  iconSize?: number;
}) {
  const { colors, mode } = useTheme();
  const dark = mode === 'dark';
  const shellBg = dark
    ? 'rgba(255, 255, 255, 0.045)'
    : 'rgba(16, 24, 36, 0.04)';
  const dividerBg = dark
    ? 'rgba(255, 255, 255, 0.16)'
    : 'rgba(16, 24, 36, 0.14)';

  return (
    <View
      style={[
        styles.pairedShell,
        {
          backgroundColor: shellBg,
          borderColor: colors.glassBorder,
        },
      ]}
    >
      <PairTargetBadge target={first} size={iconSize} />
      <View
        style={[
          styles.pairedSplitBar,
          {
            backgroundColor: dividerBg,
          },
        ]}
      />
      <PairTargetBadge target={second} size={iconSize} />
    </View>
  );
}

const styles = StyleSheet.create({
  splitFrame: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitDivider: {
    height: '100%',
  },
  badge: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBadge: {
    borderStyle: 'dashed',
  },
  issueDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  issueMark: {
    color: '#11161F',
    fontSize: 10,
    lineHeight: 11,
    fontWeight: '800',
  },
  pairedShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 5,
    borderRadius: 15,
    borderWidth: 1,
    flexShrink: 0,
  },
  pairedSplitBar: {
    width: 1.5,
    height: 24,
    borderRadius: 1,
  },
});
