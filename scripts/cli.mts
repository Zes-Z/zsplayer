#!/usr/bin/env node
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { isRecord } from '../src/manifest.js';
import { countTracks, writeManifest } from './music.mjs';

const root = path.resolve('public/music');

async function createIfMissing(name: string, contents: object) {
  try {
    await writeFile(path.join(root, name), `${JSON.stringify(contents, null, 2)}\n`, { flag: 'wx' });
  } catch (error) {
    if (!isRecord(error) || error.code !== 'EEXIST') throw error;
  }
}

async function confirmDeletion(): Promise<boolean> {
  if (!stdin.isTTY) throw new Error('Deletion needs confirmation. Use --yes for non-interactive use.');
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await prompt.question(`Permanently delete ${root} and all its contents? Type yes to confirm: `);
    return answer.trim() === 'yes';
  } finally {
    prompt.close();
  }
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === 'init' && !args.length) {
    await mkdir(root, { recursive: true });
    await createIfMissing('setting.json', {});
    await createIfMissing('data.json', { playlists: [] });
    console.log(`Initialized ${root} (existing files preserved).`);
  } else if (command === 'cre' && !args.length) {
    const manifest = await writeManifest(root);
    console.log(`Indexed ${countTracks(manifest)} tracks in ${root}/data.json.`);
  } else if (command === 'dele' && (!args.length || (args.length === 1 && args[0] === '--yes'))) {
    if (args.length || await confirmDeletion()) {
      await rm(root, { recursive: true, force: true });
      console.log(`Removed ${root}.`);
    } else {
      console.log('Cancelled.');
    }
  } else {
    console.error('Usage: zsply init | cre | dele [--yes]');
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`zsply: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
