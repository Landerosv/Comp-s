// Servidor estático mínimo (sin dependencias) para abrir la interfaz web.
// Hace falta porque los módulos ES (import/export) NO funcionan abriendo el HTML con doble clic (file://).
// Uso: node servidor.mjs   ->   http://localhost:3000/web/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('.', import.meta.url));
const PUERTO = Number(process.env.PORT) || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.compas': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

createServer(async (req, res) => {
  try {
    let ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (ruta === '/') { res.writeHead(302, { Location: '/web/' }); return res.end(); }
    if (ruta.endsWith('/')) ruta += 'index.html';
    const archivo = resolve(join(RAIZ, normalize(ruta)));
    if (!archivo.startsWith(RAIZ)) { res.writeHead(403); return res.end('Prohibido'); }
    const datos = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': MIME[extname(archivo)] ?? 'application/octet-stream' });
    res.end(datos);
  } catch {
    res.writeHead(404); res.end('No encontrado');
  }
}).listen(PUERTO, () => console.log(`Abre http://localhost:${PUERTO}/web/`));
