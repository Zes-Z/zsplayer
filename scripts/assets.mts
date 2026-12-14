import { readFile, writeFile } from 'node:fs/promises';

const [stylesheet, cover] = await Promise.all([
  readFile(new URL('../../src/zs-player.css', import.meta.url), 'utf8'),
  readFile(new URL('../../public/record.svg', import.meta.url), 'utf8'),
]);
const fallbackCover = `data:image/svg+xml,${encodeURIComponent(cover)}`;
const contents = [
  `export const stylesheet = ${JSON.stringify(stylesheet)};`,
  `export const fallbackCover = ${JSON.stringify(fallbackCover)};`,
  '',
].join('\n');
await writeFile(new URL('../src/player-assets.js', import.meta.url), contents);
