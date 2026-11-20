// Loopback-only backend for testing the Windows launcher without LED hardware.
const http = require('node:http');
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/test-quit') {
    res.end('ok', () => { server.close(); server.closeAllConnections(); });
    return;
  }
  if (req.url === '/api/health') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ pid: process.pid }));
    return;
  }
  res.end('<title>LED launcher smoke test</title>Launcher test');
}).listen(Number(process.env.PORT), '127.0.0.1');
