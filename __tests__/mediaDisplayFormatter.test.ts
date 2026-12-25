import { formatDisplayMetadata } from '../src/features/music/mediaDisplayFormatter';

describe('formatDisplayMetadata', () => {
  test('parses Indonesian real-world YouTube/download filename with promotional suffixes while preserving Live', () => {
    expect(
      formatDisplayMetadata({
        filename: 'DENNY CAKNAN - SANES (OFFICIAL LIVE MUSIC) - DC MUSIK.mp3',
      }),
    ).toEqual({
      title: 'SANES (Live)',
      artist: 'DENNY CAKNAN',
      album: null,
    });
  });

  test('parses clean Artist - Title filename', () => {
    expect(
      formatDisplayMetadata({
        filename: 'DENNY CAKNAN - SANES.mp3',
      }),
    ).toEqual({
      title: 'SANES',
      artist: 'DENNY CAKNAN',
      album: null,
    });
  });

  test('preserves embedded metadata without mangling', () => {
    expect(
      formatDisplayMetadata({
        title: 'Midnight Coastal Drive',
        artist: 'The Sunset Quartet',
        album: 'Pacific Route 1',
        filename: '01_raw_filename.mp3',
      }),
    ).toEqual({
      title: 'Midnight Coastal Drive',
      artist: 'The Sunset Quartet',
      album: 'Pacific Route 1',
    });
  });

  test('never splits hyphenated words or dates into fake artists', () => {
    expect(
      formatDisplayMetadata({
        filename: 'Late-Night-Drive.mp3',
      }),
    ).toEqual({
      title: 'Late-Night-Drive',
      artist: null,
      album: null,
    });

    expect(
      formatDisplayMetadata({
        filename: '2026-12-20_road_trip.wav',
      }),
    ).toEqual({
      title: '2026-12-20 road trip',
      artist: null,
      album: null,
    });
  });

  test('cleans underscores and leading track numbers cleanly', () => {
    expect(
      formatDisplayMetadata({
        filename: '03_Rainy_Evening_LoFi.mp3',
        album: 'TonsuMusicM3',
        folderName: 'Music/TonsuMusicM3',
      }),
    ).toEqual({
      title: 'Rainy Evening LoFi',
      artist: null,
      album: null,
    });

    expect(
      formatDisplayMetadata({
        filename: 'Tokyo_Night_Acoustic_Live.mp4',
        album: 'Live Sessions',
        folderName: 'Music/TonsuMusicM3/Live Sessions',
      }),
    ).toEqual({
      title: 'Tokyo Night Acoustic Live',
      artist: null,
      album: null,
    });
  });

  test('preserves meaningful version names and Unicode characters', () => {
    expect(
      formatDisplayMetadata({
        filename: 'Tulus - Hati-Hati di Jalan (Official Audio).mp3',
      }),
    ).toEqual({
      title: 'Hati-Hati di Jalan',
      artist: 'Tulus',
      album: null,
    });

    expect(
      formatDisplayMetadata({
        filename:
          '宇多田ヒカル - First Love (Acoustic Cover) [Official Video].flac',
      }),
    ).toEqual({
      title: 'First Love (Acoustic Cover)',
      artist: '宇多田ヒカル',
      album: null,
    });

    expect(
      formatDisplayMetadata({
        filename:
          'Nadin Amizah - Bertaut (Remix) feat. Sal Priadi (Lyrics).mp3',
      }),
    ).toEqual({
      title: 'Bertaut (Remix) feat. Sal Priadi',
      artist: 'Nadin Amizah',
      album: null,
    });
  });

  test('handles multiple hyphens conservatively without discarding meaningful parts', () => {
    expect(
      formatDisplayMetadata({
        filename: '01 - Daft Punk - Giorgio by Moroder.flac',
      }),
    ).toEqual({
      title: 'Giorgio by Moroder',
      artist: 'Daft Punk',
      album: null,
    });

    expect(
      formatDisplayMetadata({
        filename: 'Pink Floyd - Shine On You Crazy Diamond - Parts I-V.flac',
      }),
    ).toEqual({
      title: 'Shine On You Crazy Diamond - Parts I-V',
      artist: 'Pink Floyd',
      album: null,
    });
  });

  test('does not turn generic folder names or dated recordings into artists', () => {
    expect(
      formatDisplayMetadata({
        title: 'Generated Audio December 20, 2026 - 12_33AM',
        artist: null,
        album: 'Download',
        folderName: 'Download',
      }),
    ).toEqual({
      title: 'Generated Audio December 20, 2026 - 12 33AM',
      artist: null,
      album: null,
    });

    expect(
      formatDisplayMetadata({
        title: 'audio-test.mp3',
        artist: null,
        album: 'TonsuManualTest',
        folderName: 'TonsuManualTest',
      }),
    ).toEqual({
      title: 'audio-test',
      artist: null,
      album: null,
    });
  });
});
