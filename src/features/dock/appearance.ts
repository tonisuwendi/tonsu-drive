import { touchTarget } from '../../design-system/tokens';
import type { DockIconSize } from '../dashboard/personalization';

export function dockAppearance(
  size: DockIconSize,
  compact: boolean,
  showLabels: boolean,
  availableWidth: number,
  itemCount: number,
) {
  const padding = compact ? 4 : 9;
  const sizes = {
    compact: {
      width: compact ? 48 : 60,
      icon: compact ? 31 : 36,
      systemIcon: 23,
      height: compact ? 48 : 52,
    },
    standard: {
      width: compact ? 50 : 76,
      icon: compact ? 38 : 46,
      systemIcon: compact ? 25 : 29,
      height: compact ? 48 : 60,
    },
    large: {
      width: compact ? 64 : 88,
      icon: compact ? 47 : 56,
      systemIcon: compact ? 30 : 34,
      height: compact ? 58 : 68,
    },
  };
  const desired = sizes[size];
  const width = Math.max(
    touchTarget.minimum,
    Math.min(
      desired.width,
      Math.floor((availableWidth - padding * 2 - 3) / itemCount),
    ),
  );
  const icon = Math.min(desired.icon, width - 6);
  const labelGap = showLabels ? 6 : 0;
  return {
    width,
    icon,
    systemIcon: desired.systemIcon,
    height: Math.max(
      desired.height,
      icon + (showLabels ? labelGap + 16 + 8 : 2),
    ),
    labelGap,
    showLabels,
  };
}
