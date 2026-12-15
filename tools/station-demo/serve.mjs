// Из корня рабочей копии: node tools/station-demo/serve.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';

const port = Number(process.env.PORT ?? 8146);
const files = new Map([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/scene.js', 'scene.js'],
    ['/style.css', 'style.css'],
    ['/trade-math.mjs', '../../js/trade-math.mjs'],
    ['/assets/mizulina.webp', '../../img/heroes/mizulina.webp'],
    ['/assets/gorilla.jpg', '../../img/heroes/gorilla.jpg'],
]);
for (const family of ['inter-tight', 'unbounded']) {
    for (const script of ['latin', 'cyrillic']) {
        const font = family + '-normal-' + script + '.woff2';
        files.set('/assets/' + font, '../../fonts/' + font);
    }
}
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
    }
    const file = files.get(req.url.split('?')[0]);
    if (!file) {
        res.writeHead(404).end();
        return;
    }
    try {
        const bytes = await readFile(fileURLToPath(new URL(file, import.meta.url)));
        res.writeHead(200, {
            'Content-Type': types[extname(file)], 'Content-Length': bytes.length,
            'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        });
        res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) {
        console.error('Cannot serve ' + file, error);
        res.writeHead(500).end('Could not load preview file.');
    }
}).listen(port, '0.0.0.0', () => console.log('Station preview listening on port ' + port));
