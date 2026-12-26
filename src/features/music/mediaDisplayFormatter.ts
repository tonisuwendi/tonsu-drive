const MEDIA_EXTENSION_RE =
  /\.(mp3|m4a|aac|wav|flac|ogg|opus|oga|amr|aiff|mp4|mkv|webm|avi|mov|3gp|3g2|mpeg|mpg|m4v|ts)$/i;

/**
 * Leading filename track numbers like "01 - ", "03_", "12. " when followed by a
 * letter or Unicode word character. Avoids stripping titles like "1984" or "24K Magic".
 */
const LEADING_TRACK_NUMBER_RE = /^\d{1,3}(?:\s*[-._)]\s*|\s+-\s+)(?=[^\d\s])/;

/**
 * Unambiguous promotional-only bracketed suffixes.
 * Meaningful descriptors (Live, Acoustic, Remix, Cover, Unplugged, Instrumental,
 * Extended, Deluxe, Session, Version, Radio Edit, feat./ft.) are preserved!
 */
const PURE_PROMO_BRACKET_RE =
  /\s*[([](?:official\s+(?:music\s+video|video|audio|lyric\s+video|lyrics|visualizer|mv|m\/v)|music\s+video|lyric\s+video|lyrics?|audio\s+only|official|video\s+klip|video\s+musik(?:\s+resmi)?|musik\s+resmi|hd|hq|4k|uhd|320\s*kbps|128\s*kbps|full\s+hd|mv|m\/v)[)\]]/gi;

/**
 * Bracketed phrases that mix promotional words with a meaningful descriptor
 * like "(OFFICIAL LIVE MUSIC)" or "[Official Acoustic Video]".
 * Preserves the meaningful descriptor cleanly: "(Live)", "(Acoustic)".
 */
const MIXED_PROMO_LIVE_RE =
  /\s*[([]\s*official\s+(live|acoustic|remix|cover|unplugged|instrumental|session)(?:\s+(?:music|video|audio|performance|version|mv))?\s*[)\]]/gi;

/**
 * Trailing standalone promotional/channel suffixes after a second separator in
 * 3-part filenames like "DENNY CAKNAN - SANES (OFFICIAL LIVE MUSIC) - DC MUSIK".
 */
const CHANNEL_OR_PROMO_TAIL_RE =
  /(?:^|\s)(?:official|musik|music|channel|records|record|entertainment|tv|production|productions|vevo|studio|studios|media|label|audio|video|mv|lyrics?)(?:\s|$)/i;

const GENERIC_FOLDER_NAMES = new Set([
  'download',
  'downloads',
  'music',
  'movies',
  'video',
  'videos',
  'audio',
  'documents',
  'recordings',
  'podcasts',
  'ringtones',
  'notifications',
  'alarms',
  'dcim',
  'media',
  'songs',
  'tracks',
  'unknown',
  '<unknown>',
]);

/**
 * Exact, uninformative platform/placeholder metadata tags (e.g. "YouTube" on
 * downloaded videos). Matched strictly as whole normalized tags so legitimate
 * titles containing "YouTube" (e.g. "YouTube Rewind 2024") are preserved.
 */
const GENERIC_MEDIA_TAGS = new Set([
  'youtube',
  'youtube video',
  'tiktok',
  'instagram',
  'facebook',
  'twitter',
  'whatsapp',
  'whatsapp video',
  'telegram',
  'snapchat',
  'vimeo',
  'dailymotion',
  'bilibili',
  'video',
  'movie',
  'clip',
  'untitled',
  'untitled video',
  'unknown',
  '<unknown>',
  'none',
  'null',
  'n/a',
  'na',
  'default',
  'media',
  'videoplayback',
  'download',
  'downloaded video',
  'screen recording',
  'camera',
  'mp4',
  'mkv',
  'webm',
  'mov',
]);

function normalizeTagKey(value: string): string {
  return value
    .trim()
    .replace(/^[\s._\-:;!?]+/, '')
    .replace(/[\s._\-:;!?]+$/, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Returns true when an embedded title or artist tag is an exact uninformative
 * platform/placeholder value rather than real media metadata.
 */
export function isGenericMediaTag(value?: string | null): boolean {
  if (!value) return true;
  const key = normalizeTagKey(value);
  return !key || GENERIC_MEDIA_TAGS.has(key);
}

/**
 * Single authoritative video title resolver used consistently across video
 * grid, video list, folders, fullscreen player, queue, Tonsu Music, and
 * dashboard media metadata.
 *
 * - Preserves meaningful embedded titles (including legitimate titles that
 *   merely contain words like "YouTube", e.g. "YouTube Rewind 2024").
 * - Falls back to the cleaned filename (without extension) when the embedded
 *   title is missing or an exact generic/uninformative tag (e.g. "YouTube").
 * - Never invents artists by splitting video filenames on hyphens.
 */
export function resolveVideoDisplayTitle(
  title?: string | null,
  filename?: string | null,
): string {
  const cleanTitle = title?.trim() || '';
  const cleanFilename = filename?.trim() || '';
  const meaningfulTitle =
    cleanTitle && (!isGenericMediaTag(cleanTitle) || !cleanFilename)
      ? cleanTitle
      : '';
  const raw = (meaningfulTitle || cleanFilename || cleanTitle).replace(
    MEDIA_EXTENSION_RE,
    '',
  );
  if (!raw) return 'Untitled video';
  return raw
    .replace(/_/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatVideoDisplayMetadata(input: {
  title?: string | null;
  artist?: string | null;
  filename?: string | null;
}): DisplayMetadata {
  const title = resolveVideoDisplayTitle(input.title, input.filename);
  const rawArtist = cleanKnownTag(input.artist);
  const artist =
    rawArtist &&
    !isGenericMediaTag(rawArtist) &&
    rawArtist.toLowerCase() !== title.toLowerCase()
      ? rawArtist
      : null;
  return {
    title,
    artist,
    album: null,
  };
}

export interface DisplayMetadataInput {
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  filename?: string | null;
  folderName?: string | null;
}

export interface DisplayMetadata {
  title: string;
  artist: string | null;
  album: string | null;
}

function normalizeWhitespace(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\[\s+/g, '[')
    .replace(/\s+\]/g, ']')
    .trim();
}

function cleanKnownTag(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = normalizeWhitespace(value);
  if (!trimmed || trimmed.toLowerCase() === '<unknown>') return null;
  return trimmed;
}

function isLikelyFolderName(
  candidate: string | null,
  folderName?: string | null,
): boolean {
  if (!candidate) return false;
  const lower = candidate.toLowerCase();
  if (GENERIC_FOLDER_NAMES.has(lower)) return true;
  if (folderName) {
    const folderLower = folderName.trim().toLowerCase();
    const lastSegment = folderLower.split('/').pop()?.split(':').pop()?.trim();
    if (
      (folderLower && lower === folderLower) ||
      (lastSegment && lower === lastSegment)
    ) {
      return true;
    }
  }
  return false;
}

function cleanPromoNoise(value: string): string {
  let result = value.replace(PURE_PROMO_BRACKET_RE, '');
  result = result.replace(MIXED_PROMO_LIVE_RE, (_match, descriptor: string) => {
    const formatted =
      descriptor.charAt(0).toUpperCase() + descriptor.slice(1).toLowerCase();
    return ` (${formatted})`;
  });
  // Clean trailing dangling separators left after stripping promo tags
  result = result.replace(/\s*[-–—|]+\s*$/, '');
  return normalizeWhitespace(result);
}

function cleanRawFilenameBase(raw: string): string {
  let base = raw.replace(MEDIA_EXTENSION_RE, '').trim();
  // Strip leading track numbers like "03_", "01 - ", "02. " before turning underscores into spaces
  base = base.replace(LEADING_TRACK_NUMBER_RE, '');
  // Replace filename-style underscores with readable spaces
  base = base.replace(/_+/g, ' ');
  return normalizeWhitespace(base);
}

function isValidInferredArtist(segment: string): boolean {
  if (!segment || segment.length < 2 || segment.length > 56) return false;
  // Purely numeric or date-like prefixes are not artists
  if (
    /^\d+$/.test(segment) ||
    /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(segment)
  ) {
    return false;
  }
  // Generated/recording filenames with dates or generic prefixes are not artists
  if (
    /^(?:track|audio|recording|voice|clip|video|file|generated\s+audio|screen\s+recording)\b/i.test(
      segment,
    )
  ) {
    return false;
  }
  if (
    /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s+\d{4}\b/i.test(
      segment,
    )
  ) {
    return false;
  }
  return true;
}

function isValidInferredTitle(segment: string): boolean {
  if (!segment) return false;
  // A standalone clock timestamp like "12 33AM" is not a song title
  if (/^\d{1,2}[:\s.]\d{2}\s*(?:am|pm)?$/i.test(segment)) return false;
  return true;
}

/**
 * Conservative, display-only metadata formatter.
 *
 * - Real embedded metadata always takes precedence.
 * - Never renames files, mutates tags, or invents metadata.
 * - Never promotes a folder name into an artist.
 */
export function formatDisplayMetadata(
  input: DisplayMetadataInput,
): DisplayMetadata {
  const rawArtist = cleanKnownTag(input.artist);
  const embeddedArtist =
    rawArtist && !isGenericMediaTag(rawArtist) ? rawArtist : null;
  const rawAlbum = cleanKnownTag(input.album);
  const cleanAlbum =
    isLikelyFolderName(rawAlbum, input.folderName) ||
    isGenericMediaTag(rawAlbum)
      ? null
      : rawAlbum;

  const candidateTitle = cleanKnownTag(input.title);
  const rawFilename = cleanKnownTag(input.filename);
  const rawTitle =
    candidateTitle &&
    (!isGenericMediaTag(candidateTitle) || !rawFilename) &&
    !(rawFilename && isLikelyFolderName(candidateTitle, input.folderName))
      ? candidateTitle
      : null;

  // Case 1: Reliable embedded metadata (both title and artist exist, and title isn't a raw file with extension)
  if (rawTitle && embeddedArtist && !MEDIA_EXTENSION_RE.test(rawTitle)) {
    return {
      title: rawTitle,
      artist: embeddedArtist,
      album: cleanAlbum,
    };
  }

  // Determine the working string to clean/parse
  const sourceText = rawTitle ?? rawFilename;
  if (!sourceText) {
    return {
      title: 'Untitled track',
      artist: embeddedArtist,
      album: cleanAlbum,
    };
  }

  const looksLikeFilename =
    !rawTitle ||
    MEDIA_EXTENSION_RE.test(sourceText) ||
    (!embeddedArtist &&
      (sourceText.includes('_') || /\s[-–—]\s/.test(sourceText)));

  if (!looksLikeFilename) {
    return {
      title: rawTitle,
      artist: embeddedArtist,
      album: cleanAlbum,
    };
  }

  const cleanedBase = cleanRawFilenameBase(sourceText);
  if (!cleanedBase) {
    return {
      title: sourceText,
      artist: embeddedArtist,
      album: cleanAlbum,
    };
  }

  // If we already have an embedded artist, only clean filename/promo noise from the title
  if (embeddedArtist) {
    const cleanedTitle = cleanPromoNoise(cleanedBase) || cleanedBase;
    return {
      title: cleanedTitle,
      artist: embeddedArtist,
      album: cleanAlbum,
    };
  }

  // Split ONLY on spaced dashes (" - ", " – ", " — ") so hyphenated words like
  // "Late-Night", "Hati-Hati", "Lo-Fi", or dates "2026-12-20" are never split.
  const parts = cleanedBase
    .split(/\s+[-–—]\s+/)
    .map(part => normalizeWhitespace(part))
    .filter(Boolean);

  if (parts.length === 2) {
    const [first, second] = parts;
    const cleanedSecond = cleanPromoNoise(second);
    if (isValidInferredArtist(first) && isValidInferredTitle(cleanedSecond)) {
      return {
        title: cleanedSecond,
        artist: first,
        album: cleanAlbum,
      };
    }
  } else if (parts.length === 3) {
    const [first, second, third] = parts;
    // Pattern: "01 - Artist - Title" (if track number wasn't stripped earlier)
    if (/^\d{1,3}$/.test(first) && isValidInferredArtist(second)) {
      const cleanedThird = cleanPromoNoise(third);
      if (isValidInferredTitle(cleanedThird)) {
        return {
          title: cleanedThird,
          artist: second,
          album: cleanAlbum,
        };
      }
    }
    // Pattern: "Artist - Title (Official Live Music) - Channel/Label"
    if (isValidInferredArtist(first) && CHANNEL_OR_PROMO_TAIL_RE.test(third)) {
      const cleanedSecond = cleanPromoNoise(second);
      if (isValidInferredTitle(cleanedSecond)) {
        return {
          title: cleanedSecond,
          artist: first,
          album: cleanAlbum,
        };
      }
    }
    // Otherwise conservative: if first is clearly an artist, keep remaining parts intact
    if (isValidInferredArtist(first)) {
      const combinedTitle = cleanPromoNoise(`${second} - ${third}`);
      if (isValidInferredTitle(combinedTitle)) {
        return {
          title: combinedTitle,
          artist: first,
          album: cleanAlbum,
        };
      }
    }
  }

  // Fallback when parsing confidence is insufficient: cleaned filename as title, no invented artist
  const fallbackTitle = cleanPromoNoise(cleanedBase) || cleanedBase;
  return {
    title: fallbackTitle,
    artist: null,
    album: cleanAlbum,
  };
}
