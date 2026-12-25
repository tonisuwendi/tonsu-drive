import type { ThemeColors, ThemeMode } from '../../design-system/themes';
import type { ArtworkPalette } from '../media-library/mediaLibrary';

export interface VinylFallbackPalette {
  /** Subtle matte sleeve container backdrop */
  sleeveGradient: string;
  /** Deterministic rich vinyl center label gradient */
  labelGradient: string;
  /** Center label subtle inner ring color */
  labelRing: string;
  /** Representative primary/secondary hexes used to unify the ambient backdrop */
  primaryHex: string;
  secondaryHex: string;
  /** Subtle glyph/marker tint inside center label */
  labelMark: string;
}

export interface ResolvedAmbient {
  /** Edge-to-edge background gradient CSS string for experimental_backgroundImage */
  canvasGradient: string;
  /** Soft radial atmospheric bloom CSS string behind the artwork */
  artworkBloomGradient: string;
  /** Subtle tonal tint for the persistent mini player */
  miniTint: string;
  /** Subtle contextual accent derived from artwork/vinyl for non-interactive accents */
  atmosphericTint: string;
  /** Preserved user personalized accent for primary interactive controls */
  controlAccent: string;
  controlAccentContrast: string;
}

type RGB = { r: number; g: number; b: number };
type HSL = { h: number; s: number; l: number };

function parseHex(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map(ch => ch + ch)
          .join('')
      : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 24, g: 92, b: 169 };
  return {
    r: Math.floor(num / 65536) % 256,
    g: Math.floor(num / 256) % 256,
    b: num % 256,
  };
}

function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

function hslToRgb({ h, s, l }: HSL): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rn = 0;
  let gn = 0;
  let bn = 0;
  if (h < 60) [rn, gn, bn] = [c, x, 0];
  else if (h < 120) [rn, gn, bn] = [x, c, 0];
  else if (h < 180) [rn, gn, bn] = [0, c, x];
  else if (h < 240) [rn, gn, bn] = [0, x, c];
  else if (h < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];
  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}

function mixRgb(a: RGB, b: RGB, ratio: number): RGB {
  const t = Math.max(0, Math.min(1, ratio));
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

function toHex({ r, g, b }: RGB): string {
  return (
    '#' +
    [r, g, b]
      .map(value =>
        Math.max(0, Math.min(255, value)).toString(16).padStart(2, '0'),
      )
      .join('')
  );
}

function toRgba({ r, g, b }: RGB, alpha: number): string {
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export function stableSeedHash(seed: string): number {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33 + seed.charCodeAt(i)) % 4294967296;
  }
  return hash;
}

/**
 * Curated, refined automotive vinyl label hues — deterministic per track identity,
 * never garish neon, harmonizing naturally with both dark and light themes.
 */
const CURATED_VINYL_HUES = [212, 192, 164, 34, 14, 344, 266, 232] as const;

export function fallbackArtworkColors(
  seed: string | undefined,
  mode: ThemeMode,
  colors: ThemeColors,
): VinylFallbackPalette {
  const accentHsl = rgbToHsl(parseHex(colors.accent));
  const hash = seed ? stableSeedHash(seed) : 0;
  const isMonochromeAccent = accentHsl.s < 0.08;

  // Deterministic hue selection: either curated tasteful automotive hues or monochrome-tinted
  const baseHue = seed
    ? CURATED_VINYL_HUES[hash % CURATED_VINYL_HUES.length]
    : accentHsl.h;
  const primaryHue = isMonochromeAccent
    ? (accentHsl.h + ((hash % 40) - 20) + 360) % 360
    : baseHue;
  const secondaryHue = (primaryHue + 24) % 360;

  if (mode === 'dark') {
    const sleeveTop = hslToRgb({
      h: primaryHue,
      s: isMonochromeAccent ? 0.09 : 0.28,
      l: 0.16,
    });
    const sleeveBottom = hslToRgb({
      h: secondaryHue,
      s: isMonochromeAccent ? 0.07 : 0.22,
      l: 0.09,
    });
    const labelA = hslToRgb({
      h: primaryHue,
      s: isMonochromeAccent ? 0.14 : 0.56,
      l: 0.48,
    });
    const labelB = hslToRgb({
      h: secondaryHue,
      s: isMonochromeAccent ? 0.12 : 0.48,
      l: 0.3,
    });
    return {
      sleeveGradient: `linear-gradient(145deg, ${toHex(sleeveTop)} 0%, ${toHex(
        sleeveBottom,
      )} 100%)`,
      labelGradient: `linear-gradient(135deg, ${toHex(labelA)} 0%, ${toHex(
        labelB,
      )} 100%)`,
      labelRing: 'rgba(255, 255, 255, 0.24)',
      primaryHex: toHex(labelA),
      secondaryHex: toHex(labelB),
      labelMark: 'rgba(255, 255, 255, 0.85)',
    };
  }

  const sleeveTop = hslToRgb({
    h: primaryHue,
    s: isMonochromeAccent ? 0.08 : 0.24,
    l: 0.91,
  });
  const sleeveBottom = hslToRgb({
    h: secondaryHue,
    s: isMonochromeAccent ? 0.06 : 0.2,
    l: 0.83,
  });
  const labelA = hslToRgb({
    h: primaryHue,
    s: isMonochromeAccent ? 0.16 : 0.54,
    l: 0.46,
  });
  const labelB = hslToRgb({
    h: secondaryHue,
    s: isMonochromeAccent ? 0.14 : 0.46,
    l: 0.32,
  });
  return {
    sleeveGradient: `linear-gradient(145deg, ${toHex(sleeveTop)} 0%, ${toHex(
      sleeveBottom,
    )} 100%)`,
    labelGradient: `linear-gradient(135deg, ${toHex(labelA)} 0%, ${toHex(
      labelB,
    )} 100%)`,
    labelRing: 'rgba(255, 255, 255, 0.34)',
    primaryHex: toHex(labelA),
    secondaryHex: toHex(labelB),
    labelMark: 'rgba(255, 255, 255, 0.90)',
  };
}

/**
 * Unifies the ambient backdrop with either the real artwork palette or the
 * generated vinyl fallback artwork palette, while preserving the user's
 * personalized launcher accent color for primary interactive controls.
 */
export function resolveAmbientPalette(
  extracted: ArtworkPalette | null | undefined,
  seed: string | undefined,
  mode: ThemeMode,
  colors: ThemeColors,
): ResolvedAmbient {
  const fallback = fallbackArtworkColors(seed, mode, colors);
  const baseCanvas = parseHex(colors.canvasBase);
  const baseSurface = parseHex(colors.surface);

  const hasArtworkPalette = Boolean(extracted && !extracted.isNeutral);
  const rawPrimary = hasArtworkPalette
    ? parseHex(extracted!.primary)
    : parseHex(fallback.primaryHex);
  const rawSecondary = hasArtworkPalette
    ? parseHex(extracted!.secondary)
    : parseHex(fallback.secondaryHex);

  const primaryHsl = rgbToHsl(rawPrimary);
  const secondaryHsl = rgbToHsl(rawSecondary);

  if (mode === 'dark') {
    const toneA = hslToRgb({
      h: primaryHsl.h,
      s: Math.min(0.48, primaryHsl.s * 0.78),
      l: 0.19,
    });
    const toneB = hslToRgb({
      h: secondaryHsl.h,
      s: Math.min(0.38, secondaryHsl.s * 0.65),
      l: 0.11,
    });
    const bloomRgb = hslToRgb({
      h: primaryHsl.h,
      s: Math.min(0.54, primaryHsl.s * 0.82),
      l: 0.32,
    });
    const atmosphericRgb = hslToRgb({
      h: primaryHsl.h,
      s: Math.min(0.58, Math.max(0.28, primaryHsl.s * 0.75)),
      l: 0.72,
    });

    const stop0 = mixRgb(baseCanvas, toneA, hasArtworkPalette ? 0.72 : 0.58);
    const stop1 = mixRgb(baseCanvas, toneB, hasArtworkPalette ? 0.5 : 0.38);
    const stop2 = mixRgb(baseCanvas, toneB, 0.18);

    return {
      canvasGradient: `linear-gradient(124deg, ${toHex(stop0)} 0%, ${toHex(
        stop1,
      )} 46%, ${toHex(stop2)} 100%)`,
      artworkBloomGradient: `radial-gradient(ellipse 62% 78% at 24% 52%, ${toRgba(
        bloomRgb,
        hasArtworkPalette ? 0.34 : 0.28,
      )} 0%, ${toRgba(bloomRgb, 0)} 72%)`,
      miniTint: toHex(
        mixRgb(baseSurface, toneA, hasArtworkPalette ? 0.26 : 0.2),
      ),
      atmosphericTint: toHex(atmosphericRgb),
      controlAccent: colors.accent,
      controlAccentContrast: colors.accentContrast,
    };
  }

  // Light theme: refined tinted porcelain backdrop with crisp text contrast
  const toneA = hslToRgb({
    h: primaryHsl.h,
    s: Math.min(0.38, primaryHsl.s * 0.55),
    l: 0.87,
  });
  const toneB = hslToRgb({
    h: secondaryHsl.h,
    s: Math.min(0.3, secondaryHsl.s * 0.44),
    l: 0.91,
  });
  const bloomRgb = hslToRgb({
    h: primaryHsl.h,
    s: Math.min(0.44, primaryHsl.s * 0.62),
    l: 0.76,
  });
  const atmosphericRgb = hslToRgb({
    h: primaryHsl.h,
    s: Math.min(0.55, Math.max(0.28, primaryHsl.s * 0.72)),
    l: 0.36,
  });

  const stop0 = mixRgb(baseSurface, toneA, hasArtworkPalette ? 0.66 : 0.54);
  const stop1 = mixRgb(baseCanvas, toneB, hasArtworkPalette ? 0.5 : 0.4);
  const stop2 = mixRgb(baseCanvas, baseSurface, 0.58);

  return {
    canvasGradient: `linear-gradient(124deg, ${toHex(stop0)} 0%, ${toHex(
      stop1,
    )} 48%, ${toHex(stop2)} 100%)`,
    artworkBloomGradient: `radial-gradient(ellipse 62% 78% at 24% 52%, ${toRgba(
      bloomRgb,
      hasArtworkPalette ? 0.28 : 0.24,
    )} 0%, ${toRgba(bloomRgb, 0)} 72%)`,
    miniTint: toHex(
      mixRgb(baseSurface, toneA, hasArtworkPalette ? 0.34 : 0.26),
    ),
    atmosphericTint: toHex(atmosphericRgb),
    controlAccent: colors.accent,
    controlAccentContrast: colors.accentContrast,
  };
}
