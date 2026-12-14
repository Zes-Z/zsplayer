import { cp, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeManifest } from './music.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(project, 'dist');
const music = path.resolve(process.env.MUSIC_DIR || path.join(project, 'public/music'));
const staging = await mkdtemp(path.join(project, '.build/site-'));

try {
  await mkdir(path.join(staging, 'public'));
  await cp(path.join(project, 'index.html'), path.join(staging, 'index.html'));
  await cp(path.join(project, '.build/src'), path.join(staging, 'src'), { recursive: true });
  await cp(path.join(project, 'public/record.svg'), path.join(staging, 'public/record.svg'));
  await cp(music, path.join(staging, 'music'), { recursive: true });
  await cp(path.join(project, 'src/zs-player.css'), path.join(staging, 'src/zs-player.css'));
  await writeManifest(path.join(staging, 'music'));
  await rm(dist, { recursive: true, force: true });
  await rename(staging, dist);
  console.log('Built dist/.');
} finally {
  await rm(staging, { recursive: true, force: true });
}
