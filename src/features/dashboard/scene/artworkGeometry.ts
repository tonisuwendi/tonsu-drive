import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ThemeMode } from '../../../design-system/themes';
import type { ArtworkBounds } from './vehicleProfile';

type Size = { width: number; height: number };

export function normalizedBounds(
  canvas: Size,
  x: number,
  y: number,
  width: number,
  height: number,
): ArtworkBounds {
  return {
    x: x / canvas.width,
    y: y / canvas.height,
    width: width / canvas.width,
    height: height / canvas.height,
  };
}

export function coverArtwork(canvas: Size, width: number, height: number) {
  const unit = Math.max(width / canvas.width, height / canvas.height);
  const imageWidth = canvas.width * unit;
  const imageHeight = canvas.height * unit;
  return {
    x: (width - imageWidth) / 2,
    y: (height - imageHeight) / 2,
    width: imageWidth,
    height: imageHeight,
  };
}

export const fullArtwork = { x: 0, y: 0, width: 1, height: 1 };

export function artworkLayerStyle(frame: ArtworkBounds, bounds: ArtworkBounds) {
  return {
    position: 'absolute' as const,
    left: frame.x + bounds.x * frame.width,
    top: frame.y + bounds.y * frame.height,
    width: bounds.width * frame.width,
    height: bounds.height * frame.height,
  };
}

export type ArtworkTheme = { mode: ThemeMode };

export function useArtworkTheme(mode: ThemeMode) {
  const requested = useMemo(() => ({ mode }), [mode]);
  const [displayed, setDisplayed] = useState(requested);
  const request = useRef(requested);
  useLayoutEffect(() => {
    request.current = requested;
  }, [requested]);
  const isCurrent = useCallback(
    (theme: ArtworkTheme) => request.current === theme,
    [],
  );
  const show = useCallback(
    (theme: ArtworkTheme) => {
      if (isCurrent(theme)) setDisplayed(theme);
    },
    [isCurrent],
  );
  return {
    requested,
    displayed,
    themes: displayed.mode === mode ? [requested] : [displayed, requested],
    isCurrent,
    show,
  };
}
