'use strict';

/**
 * Zero-dependency local UI preview server for agy-pitot renderer development.
 * Bound strictly to 127.0.0.1 and excluded from app.asar packaging.
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { RENDERER_FILES } = require('../src/main/inject-main');
const { buildPreviewHtml } = require('./preview/host-markup');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const RENDERER_LOAD_ORDER = RENDERER_FILES;
const PREVIEW_DIR = path.join(__dirname, 'preview');

function buildRendererBundle(projectRoot = PROJECT_ROOT) {
  return RENDERER_LOAD_ORDER.map((file) => {
    const full = path.join(projectRoot, 'src', 'renderer', file);
    return `// === src/renderer/${file} ===\n${fs.readFileSync(full, 'utf8')}`;
  }).join('\n\n');
}

function isAllowedLoopbackHost(hostHeader) {
  const raw = String(hostHeader || '').trim().toLowerCase();
  if (!raw) return false;
  const host = raw.replace(/:\d+$/, '');
  return host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
}

function createPreviewServer({ projectRoot = PROJECT_ROOT } = {}) {
  return http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }
    if (!isAllowedLoopbackHost(req.headers.host)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden Host');
      return;
    }
    const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (fetchSite === 'cross-site') {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Cross-site request blocked');
      return;
    }

    const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
    const secHeaders = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;"
    };

    if (urlObj.pathname === '/bundle/renderer.js') {
      const body = buildRendererBundle(projectRoot);
      res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    if (urlObj.pathname === '/preview-data.js') {
      const body = fs.readFileSync(path.join(PREVIEW_DIR, 'mock-data.js'), 'utf8');
      res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    if (urlObj.pathname === '/preview.js') {
      const body = fs.readFileSync(path.join(PREVIEW_DIR, 'client.js'), 'utf8');
      res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }

    const html = buildPreviewHtml();
    res.writeHead(200, { ...secHeaders, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(req.method === 'HEAD' ? undefined : html);
  });
}

if (require.main === module) {
  let port = 4399;
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === '--port' && process.argv[i + 1]) {
      port = Number(process.argv[++i]) || 4399;
    }
  }
  const server = createPreviewServer();
  server.listen(port, '127.0.0.1', () => {
    const addr = server.address();
    console.log(`agy-pitot preview listening at http://127.0.0.1:${addr.port}`);
  });
}

module.exports = {
  RENDERER_LOAD_ORDER,
  buildRendererBundle,
  createPreviewServer
};
