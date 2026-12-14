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

function parseTrack(value: unknown): Track | undefined {
  if (!isRecord(value) || typeof value.url !== 'string' || !value.url.trim()) return;
  return {
    ...value,
    id: asString(value.id) || value.url,
    title: asString(value.title) ?? '',
    artist: asString(value.artist) ?? '',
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
