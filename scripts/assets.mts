import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export async function playerAssets(): Promise<string> {
  const [stylesheet, cover] = await Promise.all([
    readFile(new URL('../../src/zs-player.css', import.meta.url), 'utf8'),
    readFile(new URL('../../public/record.svg', import.meta.url), 'utf8'),
  ]);
  const fallbackCover = `data:image/svg+xml,${encodeURIComponent(cover)}`;
  return [
    `export const stylesheet = ${JSON.stringify(stylesheet)};`,
    `export const fallbackCover = ${JSON.stringify(fallbackCover)};`,
    '',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('../src/player-assets.js', import.meta.url), await playerAssets());
}
