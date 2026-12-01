// Optional local dev server for Solana Long-Tail Radar.
//
// Usage:
//   COINGECKO_API_KEY=<your Pro key> node server.mjs [port]
//   # or: node server.mjs (runs in Demo mode, no key)
//
// The server serves the static files in this folder and injects the Pro
// API configuration as a runtime `window.__CG__` object into index.html.
// The key is read from the COINGECKO_API_KEY environment variable ONLY —
// it is never written to any file in this repo and never leaves the server.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.argv[2] || '8080', 10);
const API_KEY = (process.env.COINGECKO_API_KEY || '').trim();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(__dirname, urlPath);
  if (!filePath.startsWith(__dirname) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  let body = fs.readFileSync(filePath);
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  if (urlPath === '/index.html' && API_KEY) {
    // Inject Pro config at runtime. The key lives only in this HTTP
    // response; it is never saved to disk.
    const inject = `<script>window.__CG__ = ${JSON.stringify({
      apiKey: API_KEY,
      baseUrl: 'https://pro-api.coingecko.com/api/v3',
    })};</script>\n`;
    body = Buffer.concat([Buffer.from(inject), body]);
  }
  res.end(body);
});

server.listen(PORT, () => {
  console.log(`Solana Long-Tail Radar dev server: http://localhost:${PORT}/`);
  console.log(`Mode: ${API_KEY ? 'PRO (key from COINGECKO_API_KEY env var)' : 'DEMO (no key)'}`);
});
