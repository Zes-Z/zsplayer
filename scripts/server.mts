import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { scanMusic } from './music.mjs';
import { playerAssets } from './assets.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const preview = process.argv.includes('--dist');
const root = preview ? path.join(project, 'dist') : project;
const musicRoot = path.resolve(preview ? path.join(root, 'music') : process.env.MUSIC_DIR || path.join(root, 'public/music'));
const port = Number(process.env.PORT || 5178);

const contentTypes: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
  '.lrc': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

function publicFile(pathname: string): string | undefined {
  if (pathname === '/') return path.join(root, 'index.html');
  const routes = [
    ['/music/', musicRoot],
    ['/public/', path.join(root, 'public')],
    ['/src/', path.join(root, !preview && pathname.endsWith('.js') ? '.build/src' : 'src')],
  ] as const;
  for (const [prefix, directory] of routes) {
    if (!pathname.startsWith(prefix)) continue;
    const name = pathname.slice(prefix.length);
    if (!name || name.split(/[\\/]/).some((part) => part.startsWith('.'))) return;
    const file = path.resolve(directory, name);
    if (file.startsWith(directory + path.sep)) return file;
  }
  if (pathname === '/index.html') return path.join(root, 'index.html');
  return undefined;
}

function readRange(header: string, size: number): { start: number; end: number } | undefined {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || !size) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start <= end) return { start, end };
}

http.createServer(async (request, response) => {
  const head = request.method === 'HEAD';
  if (!head && request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  try {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    // Development requests use the latest source assets; production keeps its self-contained build.
    if (!preview && pathname === '/src/player-assets.js') {
      const body = await playerAssets();
      response.writeHead(200, {
        'Content-Type': contentTypes['.js'] ?? 'text/javascript; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-cache',
      }).end(head ? undefined : body);
      return;
    }
    if (!preview && pathname === '/music/data.json') {
      const body = JSON.stringify(await scanMusic(musicRoot));
      response.writeHead(200, {
        'Content-Type': contentTypes['.json'] ?? 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-cache',
      }).end(head ? undefined : body);
      return;
    }
    const file = publicFile(pathname);
    if (!file) {
      response.writeHead(404).end(head ? undefined : 'Not found');
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) {
      response.writeHead(404).end(head ? undefined : 'Not found');
      return;
    }

    const headers = {
      'Content-Type': contentTypes[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    };
    const range = request.headers.range ? readRange(request.headers.range, info.size) : undefined;
    if (request.headers.range && !range) {
      response.writeHead(416, { ...headers, 'Content-Range': `bytes */${info.size}` }).end();
      return;
    }
    if (range) {
      response.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${range.start}-${range.end}/${info.size}`,
        'Content-Length': range.end - range.start + 1,
      });
    } else {
      response.writeHead(200, { ...headers, 'Content-Length': info.size });
    }
    if (head) response.end();
    else await pipeline(createReadStream(file, range), response);
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    if (error instanceof URIError) response.writeHead(400).end(head ? undefined : 'Bad request');
    else response.writeHead(404).end(head ? undefined : 'Not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`ZsPlayer: http://localhost:${port}\nMusic: ${musicRoot}`);
});
