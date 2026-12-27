export interface Track {
  id: string;
  title: string;
  artist: string;
  url: string;
  cover?: string;
  lrc?: string;
  source?: string;
  credit?: string;
  demoCaptions?: boolean;
  [key: string]: unknown;
}

export interface Playlist {
  id: string;
  title: string;
  tracks: Track[];
}

export interface Manifest {
  playlists: Playlist[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export const audioExtension = /\.(mp3|m4a|aac|ogg|opus|wav|flac|webm)$/i;

export function trackLabels(title: string, artist: string, url: string): Pick<Track, 'title' | 'artist'> {
  const original = { title, artist };
  if (artist || !title.includes(' - ')) return original;

  // Only split a scanner's default filename, never a separately edited title.
  const filename = url.split(/[?#]/, 1)[0]?.split('/').at(-1) ?? '';
  if (!audioExtension.test(filename)) return original;
  try {
    if (decodeURIComponent(filename).replace(audioExtension, '') !== title) return original;
  } catch {
    return original;
  }

  const [singer, song, extra] = title.split(' - ', 3).map(part => part.trim());
  if (!singer || !song || extra !== undefined || /^\d+$/.test(singer)) return original;
  return { title: song, artist: singer };
}

function parseTrack(value: unknown): Track | undefined {
  if (!isRecord(value) || typeof value.url !== 'string' || !value.url.trim()) return;
  return {
    ...value,
    id: asString(value.id) || value.url,
    ...trackLabels(asString(value.title) ?? '', asString(value.artist) ?? '', value.url),
    url: value.url,
    cover: asString(value.cover),
    lrc: asString(value.lrc),
    source: asString(value.source),
    credit: asString(value.credit),
    demoCaptions: typeof value.demoCaptions === 'boolean' ? value.demoCaptions : undefined,
  };
}

export function parseManifest(value: unknown): Manifest {
  const playlists: Playlist[] = [];
  if (isRecord(value) && Array.isArray(value.playlists)) {
    for (const [index, item] of value.playlists.entries()) {
      if (!isRecord(item) || !Array.isArray(item.tracks)) continue;
      const tracks = item.tracks.flatMap((entry: unknown) => {
        const track = parseTrack(entry);
        return track ? [track] : [];
      });
      if (tracks.length) {
        const title = asString(item.title) ?? '';
        playlists.push({ id: asString(item.id) || title || String(index), title, tracks });
      }
    }
  }
  return { playlists };
}
