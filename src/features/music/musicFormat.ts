import type { MediaEntry, MediaSource } from '../media-library/mediaLibrary';
import type {
  PlaybackError,
  PlaybackState,
  QueueEntry,
} from '../playback/playback';
import {
  formatDisplayMetadata,
  formatVideoDisplayMetadata,
  type DisplayMetadata,
} from './mediaDisplayFormatter';

/** Format milliseconds as M:SS or H:MM:SS. Returns null if unknown/invalid. */
export function formatDurationMs(ms?: number | null): string | null {
  if (ms === undefined || ms === null || !Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(
      seconds,
    ).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Format playback position (0 is valid: "0:00"). */
export function formatPositionMs(ms?: number | null): string {
  if (ms === undefined || ms === null || !Number.isFinite(ms) || ms < 0) {
    return '0:00';
  }
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(
      seconds,
    ).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/** Clean display title using the conservative display-only metadata formatter. */
export function displayTrackTitle(
  title: string | null | undefined,
  filename?: string | null,
): string {
  return formatDisplayMetadata({ title, filename }).title;
}

/** Resolve formatted display metadata for a catalog MediaEntry. */
export function entryDisplayMetadata(entry: MediaEntry): DisplayMetadata {
  if (entry.kind === 'video') {
    return formatVideoDisplayMetadata({
      title: entry.title,
      artist: entry.artist,
      filename: entry.filename,
    });
  }
  return formatDisplayMetadata({
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    filename: entry.filename,
    folderName: entry.folderId,
  });
}

/** Resolve formatted display metadata for an active playback QueueEntry. */
export function queueDisplayMetadata(entry: QueueEntry): DisplayMetadata {
  if (entry.kind === 'video') {
    return formatVideoDisplayMetadata({
      title: entry.title,
      artist: entry.artist,
      filename: entry.filename,
    });
  }
  return formatDisplayMetadata({
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    filename: entry.filename,
  });
}

/** Secondary metadata line for library rows: omits folder names and unknown values cleanly. */
export function trackSubtitle(entry: MediaEntry): string | null {
  const formatted = entryDisplayMetadata(entry);
  const parts: string[] = [];
  if (formatted.artist) parts.push(formatted.artist);
  else if (formatted.album) parts.push(formatted.album);
  if (entry.kind === 'video') {
    parts.push(entry.hasAudio === false ? 'Video · No audio' : 'Video');
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** Concise, automotive-friendly source display name. */
export function friendlySourceName(source?: MediaSource | null): string | null {
  if (!source) return null;
  if (source.storageType === 'primary') return 'Internal Storage';
  if (source.storageType === 'removable') {
    const trimmed = source.name.trim();
    if (!trimmed || /^usb\b/i.test(trimmed)) return 'USB';
    return trimmed;
  }
  return source.name.trim() || 'Folder';
}

/** Calm, driver-friendly playback error message (no raw codes or technical jargon). */
export function friendlyPlaybackError(error?: PlaybackError): string | null {
  if (!error) return null;
  if (error.exhausted) return 'No playable media remaining.';
  switch (error.code) {
    case 'sourceUnavailable':
      return 'Media source unavailable. Reconnect your drive to resume.';
    case 'permissionDenied':
      return 'Storage access expired. Authorize this folder again in Folders.';
    case 'missingMedia':
      return 'This file is no longer available on storage.';
    case 'noPlayableAudioTrack':
      return 'This video does not contain a playable audio track.';
    case 'noPlayableVideoTrack':
      return 'This file does not contain a playable video track.';
    case 'videoDecoderError':
    case 'decoderError':
    case 'recoverableDecoder':
      return 'Unable to resume playback.';
    case 'decoderInitialization':
      return 'Unable to start playback on this device.';
    case 'temporaryIo':
      return 'Unable to read this file right now.';
    case 'malformedMedia':
      return 'This file could not be read.';
    case 'unrecognizedMedia':
      return 'This file is damaged or uses an unsupported format.';
    case 'surfaceUnavailable':
      return 'Open the video player to display video playback.';
    case 'unsupportedMedia':
      return 'Unsupported media format.';
    case 'backgroundStartDenied':
      return 'Tap Play to resume audio playback.';
    default:
      return 'Unable to play this track. Try another track.';
  }
}

/** Concise status caption for Now Playing when playback is non-normal. */
export function playbackStatusNote(state?: PlaybackState): string | null {
  if (!state) return null;
  if (state.error) return friendlyPlaybackError(state.error);
  if (state.status === 'sourceUnavailable') {
    return 'Storage disconnected. Reconnect to resume.';
  }
  if (state.status === 'ended') {
    return 'Playback finished';
  }
  return null;
}

/** Friendly source status label for automotive users. */
export function friendlySourceStatus(source: MediaSource): string {
  if (source.availability === 'offline') return 'Offline';
  if (source.access === 'revoked') return 'Access expired';
  if (source.access === 'unsupported') return 'Add folder to browse';
  if (source.access === 'denied') return 'Permission needed';
  if (source.access === 'partial') return 'Limited access';
  if (source.lastScan === null) return 'Ready to scan';
  return 'Ready';
}

export function sourceIconName(
  source: MediaSource,
): 'usb' | 'storage' | 'folder' {
  if (source.storageType === 'removable') return 'usb';
  if (source.storageType === 'folder') return 'folder';
  return 'storage';
}
