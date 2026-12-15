// Локальная сборка для телефона и ПК. Публикуются только игровые ассеты.
import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT ?? 8151);
const folders = new Set(['audio', 'css', 'fonts', 'img', 'js', 'models', 'scenes', 'textures', 'video']);
const types = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm',
    '.aac': 'audio/aac', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.mp4': 'video/mp4',
};

function findAsset(url) {
    let path;
    try { path = decodeURIComponent(new URL(url, 'http://localhost').pathname); }
    catch { return null; }
    if (path.endsWith('/')) path += 'index.html';
    const parts = path.slice(1).split('/');
    if (!parts.every(part => part && !part.startsWith('.') && !/[\\:\x00-\x1f]/.test(part))) return null;
    if (path !== '/index.html' && !folders.has(parts[0])) return null;
    return types[extname(path)] ? join(root, ...parts) : null;
}

function byteRange(header, size) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(header);
    if (!match || (!match[1] && !match[2])) return null;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    return start <= end && start < size ? { start, end } : null;
}

createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const file = findAsset(req.url);
    if (!file) return res.writeHead(404).end();
    try {
        const info = await stat(file);
        if (!info.isFile()) return res.writeHead(404).end();
        const headers = { 'Content-Type': types[extname(file)], 'Content-Length': info.size,
            'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
        const range = req.headers.range && byteRange(req.headers.range, info.size);
        if (req.headers.range && !range) return res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end();
        if (range) {
            headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
            headers['Content-Length'] = range.end - range.start + 1;
        }
        res.writeHead(range ? 206 : 200, headers);
        if (req.method === 'HEAD') return res.end();
        const stream = createReadStream(file, range || undefined);
        res.on('close', () => stream.destroy());
        stream.on('error', error => res.destroy(error)).pipe(res);
    } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return res.writeHead(404).end();
        console.error('Ошибка предпросмотра', error);
        res.writeHead(500).end();
    }
}).listen(port, '0.0.0.0', () => console.log('Локальная игра на порту ' + port));
