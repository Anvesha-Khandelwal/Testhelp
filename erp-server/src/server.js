const os = require('os');
const { app } = require('./app');
const db = require('./db');

const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || '0.0.0.0';

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

let server;

async function start() {
  await db.init();
  server = app.listen(PORT, HOST, () => {
    console.log(`Career Line Coaching server running on http://localhost:${PORT}`);
    for (const ip of getLanAddresses()) {
      console.log(`Mobile / LAN access: http://${ip}:${PORT}`);
    }
  });
}

start().catch(err => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});

async function shutdown(signal) {
  console.log(`[server] Received ${signal}, closing database cleanly...`);
  try { await db.close(); } catch {}
  if (server) {
    server.close(() => process.exit(0));
  } else {
    process.exit(0);
  }
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
