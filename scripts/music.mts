#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isRecord, parseManifest, type Manifest, type Track } from '../src/manifest.js';

const audioExtension = /\.(mp3|m4a|aac|ogg|opus|wav|flac|webm)$/i;

function assetURL(relative: string): string {
  return `./${relative.split('/').map(encodeURIComponent).join('/')}`;
}

async function readPrevious(root: string): Promise<Map<string, Track>> {
  const tracks = new Map<string, Track>();
  let manifest: Manifest;
  try {
    manifest = parseManifest(JSON.parse(await readFile(path.join(root, 'data.json'), 'utf8')));
  } catch (error) {
    if (error instanceof SyntaxError || (isRecord(error) && error.code === 'ENOENT')) return tracks;
    throw error;
  }

  for (const list of manifest.playlists) {
    for (const track of list.tracks) {
      try {
        const relative = decodeURIComponent(track.url.replace(/^\.\//, ''));
        tracks.set(relative, track);
      } catch {
        // An invalid URL should not discard metadata from other tracks.
      }
    }
  }
  return tracks;
}

export async function scanMusic(root: string): Promise<Manifest> {
  const previousTracks = await readPrevious(root);
  const groups = new Map<string, Track[]>();
  async function walk(dir: string, relative = '') {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') return;
      throw error;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));

    for (const entry of entries) {
      const rel = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(path.join(dir, entry.name), rel);
        continue;
      }
      if (!entry.isFile() || !audioExtension.test(entry.name)) continue;

      const stem = entry.name.replace(audioExtension, '');
      const previous = previousTracks.get(rel);
      const track: Track = {
        ...previous,
        id: rel,
        title: previous?.title || stem,
        artist: previous?.artist || '',
        url: assetURL(rel),
      };
      const lrc = `${stem}.lrc`;
      const cover = [`${stem}.jpg`, `${stem}.png`, `${stem}.webp`, 'cover.jpg', 'cover.png', 'cover.webp', 'cover.svg']
        .find((file) => files.has(file));
      if (files.has(lrc)) track.lrc = assetURL(relative ? `${relative}/${lrc}` : lrc);
      if (cover) track.cover = assetURL(relative ? `${relative}/${cover}` : cover);

      const group = relative || '默认歌单';
      const tracks = groups.get(group);
      if (tracks) tracks.push(track);
      else groups.set(group, [track]);
    }
  }

  await walk(root);
  return { playlists: [...groups].map(([title, tracks]) => ({ id: title, title, tracks })) };
}

export function countTracks(manifest: Manifest): number {
  return manifest.playlists.reduce((total, list) => total + list.tracks.length, 0);
}

export async function writeManifest(root: string): Promise<Manifest> {
  const manifest = await scanMusic(root);
  const temporary = path.join(root, `.data-${randomUUID()}.tmp`);
  await mkdir(root, { recursive: true });
  try {
    await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, path.join(root, 'data.json'));
  } finally {
    await rm(temporary, { force: true });
  }
  return manifest;
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  try {
    const root = path.resolve(process.argv[2] || 'public/music');
    const manifest = await writeManifest(root);
    console.log(`ZsPlayer: ${countTracks(manifest)} tracks indexed in ${root}`);
  } catch (error) {
    console.error(`zsplayer-scan: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
