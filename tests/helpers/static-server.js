const fs = require('fs');
const path = require('path');
const { createServer } = require('http');

const rootDir = path.resolve(__dirname, '..', '..');
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject'
};

// Serve o próprio diretório do projeto por HTTP. Necessário porque os
// scripts do popup são módulos ES (import/export) e o Chrome bloqueia
// carregamento de módulos via file:// por política de CORS.
function createStaticServer() {
  const server = createServer((req, res) => {
    let normalizedPath = req.url.split('?')[0];
    if (normalizedPath === '/') normalizedPath = '/popup.html';

    const safePath = path.normalize(path.join(rootDir, normalizedPath));
    if (!safePath.startsWith(rootDir)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    fs.stat(safePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.statusCode = 404;
        res.end('Not Found');
        return;
      }

      const ext = path.extname(safePath).toLowerCase();
      res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
      fs.createReadStream(safePath).pipe(res);
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function baseUrlFor(server) {
  const address = server.address();
  return `http://${address.address}:${address.port}`;
}

module.exports = { createStaticServer, baseUrlFor };
