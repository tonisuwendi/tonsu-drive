import {
  createContext,
  useContext,
  useMemo,
  type PropsWithChildren,
} from 'react';
import { useWindowDimensions } from 'react-native';
import {
  useSafeAreaInsets,
  type EdgeInsets,
} from 'react-native-safe-area-context';
import { spacing } from '../../design-system/tokens';

export type MusicLayoutCategory = 'expanded' | 'compact' | 'narrow';

/**
 * Window-width breakpoints (in dp, measured from actual available content width
 * inside safe-area insets) aligned with Android 13 split-screen stages on
 * 1280x720 @ 160dpi (1280 fullscreen, 838 2/3 split, 635 1/2 split, 432 1/3 split).
 */
export const MUSIC_BREAKPOINTS = {
  expandedMinWidth: 960,
  compactMinWidth: 480,
} as const;

export interface MusicLayoutMetrics {
  windowWidth: number;
  windowHeight: number;
  contentWidth: number;
  contentHeight: number;
  category: MusicLayoutCategory;
  isExpanded: boolean;
  isCompact: boolean;
  isNarrow: boolean;
  /** True for compact widths below 720dp (e.g. 635dp equal split). */
  isTightCompact: boolean;
  /** True below 360dp where even icon-only tab strips need an overflow menu. */
  isUltraNarrow: boolean;
  /** True when vertical content height is constrained (< 520dp). */
  isShortHeight: boolean;
  horizontalPadding: number;
}

export function resolveMusicLayoutCategory(
  contentWidth: number,
): MusicLayoutCategory {
  if (contentWidth >= MUSIC_BREAKPOINTS.expandedMinWidth) return 'expanded';
  if (contentWidth >= MUSIC_BREAKPOINTS.compactMinWidth) return 'compact';
  return 'narrow';
}

export function resolveMusicLayout(
  width: number,
  height: number,
  insets?: Partial<EdgeInsets>,
): MusicLayoutMetrics {
  const safeLeft = Math.max(0, insets?.left ?? 0);
  const safeRight = Math.max(0, insets?.right ?? 0);
  const safeTop = Math.max(insets?.top ?? 0, 8);
  const safeBottom = Math.max(0, insets?.bottom ?? 0);

  const windowWidth = Math.max(0, Math.round(width));
  const windowHeight = Math.max(0, Math.round(height));
  const contentWidth = Math.max(0, Math.round(width - safeLeft - safeRight));
  const contentHeight = Math.max(0, Math.round(height - safeTop - safeBottom));
  const category = resolveMusicLayoutCategory(contentWidth);
  const isExpanded = category === 'expanded';
  const isCompact = category === 'compact';
  const isNarrow = category === 'narrow';

  return {
    windowWidth,
    windowHeight,
    contentWidth,
    contentHeight,
    category,
    isExpanded,
    isCompact,
    isNarrow,
    isTightCompact: isCompact && contentWidth < 720,
    isUltraNarrow: contentWidth < 360,
    isShortHeight: contentHeight < 520,
    horizontalPadding: isExpanded
      ? spacing.lg
      : isCompact
      ? spacing.md
      : spacing.sm,
  };
}

const MusicLayoutContext = createContext<MusicLayoutMetrics | null>(null);

export function MusicLayoutProvider({
  value,
  children,
}: PropsWithChildren<{ value: MusicLayoutMetrics }>) {
  return (
    <MusicLayoutContext.Provider value={value}>
      {children}
    </MusicLayoutContext.Provider>
  );
}

/**
 * Returns actual available layout metrics for the Tonsu Music container.
 * Uses container measurements from MusicLayoutProvider when available,
 * falling back to window dimensions + safe-area insets in isolated tests.
 */
export function useMusicLayout(): MusicLayoutMetrics {
  const provided = useContext(MusicLayoutContext);
  const windowDims = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const fallback = useMemo(
    () => resolveMusicLayout(windowDims.width, windowDims.height, insets),
    [insets, windowDims.height, windowDims.width],
  );

  return provided ?? fallback;
}
