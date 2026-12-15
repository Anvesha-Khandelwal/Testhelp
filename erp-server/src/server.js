const os = require('os');
const { app } = require('./app');
const db = require('./db');
const backupManager = require('./db/backupManager');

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

const server = app.listen(PORT, HOST, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  const ips = getLanAddresses();
  for (const ip of ips) {
    console.log(`Mobile / LAN access: http://${ip}:${PORT}`);
  }
});

async function shutdown(signal) {
  console.log(`[server] Received ${signal}, syncing backup database before exit...`);
  try {
    await backupManager.syncMirror(db);
  } catch {}
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
