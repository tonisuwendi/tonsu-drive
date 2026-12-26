import type { MediaEntry } from '../media-library/mediaLibrary';
import { resolveVideoDisplayTitle } from '../music/mediaDisplayFormatter';
import { formatDurationMs, formatPositionMs } from '../music/musicFormat';

const VIDEO_EXT_RE =
  /\.(mp4|m4v|mkv|webm|mov|avi|3gp|3gpp|ts|m2ts|flv|wmv|mpg|mpeg)$/i;

/**
 * Resolves a clean local video title via the single shared metadata resolver.
 */
export const videoDisplayTitle = resolveVideoDisplayTitle;

/**
 * Returns a concise container format label (e.g. MP4, MKV, WEBM) only when
 * reliably known from MIME type or filename extension. Never fabricates values.
 */
export function videoContainerLabel(
  mime?: string | null,
  filename?: string | null,
): string | null {
  const lowerMime = mime?.trim().toLowerCase() ?? '';
  if (lowerMime.includes('matroska')) return 'MKV';
  if (lowerMime.includes('webm')) return 'WEBM';
  if (lowerMime.includes('quicktime')) return 'MOV';
  if (lowerMime.includes('x-msvideo') || lowerMime.includes('avi'))
    return 'AVI';
  if (lowerMime.includes('3gpp')) return '3GP';
  if (lowerMime.includes('mp2t')) return 'TS';
  if (lowerMime.includes('mp4') || lowerMime.includes('m4v')) return 'MP4';

  const extMatch = filename?.trim().match(VIDEO_EXT_RE);
  if (extMatch) {
    const ext = extMatch[1].toUpperCase();
    if (ext === 'M4V') return 'MP4';
    if (ext === '3GPP') return '3GP';
    if (ext === 'M2TS') return 'TS';
    return ext;
  }
  return null;
}

/**
 * Returns a standard resolution label (e.g. 1080p, 720p) only when actual
 * decoded dimensions are known from Media3.
 */
export function videoResolutionLabel(
  width?: number | null,
  height?: number | null,
): string | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);
  if (longSide >= 3800 || shortSide >= 2100) return '4K';
  if (shortSide >= 1400) return '1440p';
  if (shortSide >= 1000) return '1080p';
  if (shortSide >= 700) return '720p';
  if (shortSide >= 460) return '480p';
  if (shortSide >= 340) return '360p';
  return `${width}×${height}`;
}

/** Concise secondary metadata line for video cards and list rows. */
export function videoSecondaryMeta(
  entry: Pick<
    MediaEntry,
    'mime' | 'filename' | 'hasAudio' | 'width' | 'height'
  >,
  sourceName?: string | null,
): string | null {
  const parts: string[] = [];
  const res = videoResolutionLabel(entry.width, entry.height);
  if (res) parts.push(res);
  const container = videoContainerLabel(entry.mime, entry.filename);
  if (container) parts.push(container);
  if (entry.hasAudio === false) parts.push('Silent');
  if (sourceName) parts.push(sourceName);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export { formatDurationMs as formatVideoDuration, formatPositionMs };

/** Labels only codec families and profiles explicitly identified by Media3. */
export function videoCodecLabel(raw?: string | null): string | undefined {
  const code = raw?.trim();
  if (!code) return undefined;
  const normalized = code.toLowerCase();
  const family = normalized.split('.')[0];
  const label = /^mp4a\.40\.2$/.test(normalized)
    ? 'AAC-LC'
    : normalized === 'mp4a.40.5'
    ? 'HE-AAC'
    : normalized === 'mp4a.40.29'
    ? 'HE-AAC v2'
    : ['avc1', 'avc3', 'video/avc'].includes(family)
    ? 'H.264 (AVC)'
    : ['hev1', 'hvc1', 'video/hevc'].includes(family)
    ? 'H.265 (HEVC)'
    : ['av01', 'video/av01'].includes(family)
    ? 'AV1'
    : ['vp09', 'vp9'].includes(family) || normalized === 'video/x-vnd.on2.vp9'
    ? 'VP9'
    : ['opus', 'audio/opus'].includes(family)
    ? 'Opus'
    : ['flac', 'audio/flac'].includes(family)
    ? 'FLAC'
    : normalized === 'audio/mp4a-latm' || normalized.startsWith('mp4a.40.')
    ? 'AAC'
    : undefined;
  return label ? `${label} · ${code}` : code;
}
