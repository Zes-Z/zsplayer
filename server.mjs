import http from 'node:http';
import { scanMusic } from './music.mjs';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const project = path.dirname(fileURLToPath(import.meta.url));
const root = process.argv.includes('--dist') ? path.join(project,'dist') : project;
const musicRoot = process.env.MUSIC_DIR || path.join(root, process.argv.includes('--dist') ? 'music' : 'public/music'); 
const port = Number(process.env.PORT || 5178);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg','.lrc':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
http.createServer(async(req,res)=>{
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if (pathname === '/music/data.json' && !process.argv.includes('--dist')) {
      res.writeHead(200, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-cache'}).end(JSON.stringify(await scanMusic(musicRoot))); return;
    }
    const isMusic=pathname.startsWith('/music/');
    const base=isMusic?musicRoot:root;
    const local=isMusic?pathname.slice(7):pathname==='/'?'index.html':pathname.slice(1);
    const file=path.resolve(base,local);
    if(!file.startsWith(base+path.sep)){res.writeHead(403).end();return;}
    const info=await stat(file);if(!info.isFile())throw new Error('Not a file');
    const headers={'Content-Type':types[path.extname(file)]||'application/octet-stream','Accept-Ranges':'bytes','Cache-Control':'no-cache'};
    if(req.headers.range){
      const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if(!match){res.writeHead(416,{'Content-Range':`bytes */${info.size}`}).end();return;}
      let start=match[1]?Number(match[1]):Math.max(0,info.size-Number(match[2]));
      let end=match[1]&&match[2]?Math.min(Number(match[2]),info.size-1):info.size-1;
      if(start> end || start>=info.size){res.writeHead(416,{'Content-Range':`bytes */${info.size}`}).end();return;}
      res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${info.size}`,'Content-Length':end-start+1});
      if(req.method==='HEAD')res.end();else createReadStream(file,{start,end}).pipe(res);
    }else{res.writeHead(200,{...headers,'Content-Length':info.size});if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res);}
  }catch{res.writeHead(404).end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`ZsPlayer: http://localhost:${port}\nMusic: ${musicRoot}`));
