const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { handleApi } = require('./api');

const PUBLIC_FILES = new Set(['index.html', 'style.css', 'app.js', 'api-client.js', 'patient-portal.js', 'patient-portal.css', 'patient-portal.html', 'dashboard-sync.js', 'staff-login.html', 'staff-login.js']);
const PUBLIC_DIR = path.resolve(__dirname, '..', '..', 'frontend');

function createApp({ databaseReady = require('./db').isDatabaseConnected } = {}) {
  const handler = async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/api/health' && request.method === 'GET') {
      const connected = Boolean(databaseReady());
      response.writeHead(connected ? 200 : 503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      response.end(JSON.stringify(connected ? { status: 'ok', database: 'connected' } : { status: 'error', database: 'disconnected' }));
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      if (!databaseReady()) {
        response.writeHead(503, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store' });
        response.end(JSON.stringify({ error:'MongoDB is disconnected. Start MongoDB and restart PulsePoint.' }));
        return;
      }
      await handleApi(request,response,url);
      return;
    }
    if (request.method === 'GET') {
      const requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      if (PUBLIC_FILES.has(requested) && path.basename(requested) === requested) {
        const file = path.join(PUBLIC_DIR, requested);
        if (fs.existsSync(file) && fs.statSync(file).isFile()) {
          const contentType = requested.endsWith('.css') ? 'text/css; charset=utf-8' : requested.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8';
          response.writeHead(200, { 'content-type': contentType, 'x-content-type-options': 'nosniff' });
          fs.createReadStream(file).pipe(response);
          return;
        }
      }
    }
    response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: 'Not found' }));
  };
  handler.listen = (port, host, callback) => {
    if (typeof host === 'function') return http.createServer(handler).listen(port, '127.0.0.1', host);
    return http.createServer(handler).listen(port, host || '127.0.0.1', callback);
  };
  return handler;
}

module.exports = { createApp };
