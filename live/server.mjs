import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import handler from '../api/prem.mjs';
const root=fileURLToPath(new URL('../web/',import.meta.url));
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.ttf':'font/ttf','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
 try {
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/api/prem'){res.status=code=>{res.statusCode=code;return res;};res.json=data=>{res.setHeader('Content-Type','application/json');res.end(req.method==='HEAD'?undefined:JSON.stringify(data));};return await handler(req,res);}
  const route=['/','/prem-analysis','/prem-analysis/'].includes(pathname)?'/prem-analysis/index.html':pathname;
  const file=path.resolve(root,'.'+route);
  if(!file.startsWith(root)||!(await stat(file)).isFile())throw new Error('Not found');
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(req.method==='HEAD'?undefined:await readFile(file));
 }catch{res.writeHead(404);res.end('Not found');}
});
const port=Number(process.env.PORT||3000);
server.listen(port,'127.0.0.1',()=>console.log(`Premier League Lab: http://localhost:${port}/prem-analysis/`));
