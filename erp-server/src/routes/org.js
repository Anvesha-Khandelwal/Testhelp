const express = require('express');
const os = require('os');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware');
const { audit, wrap } = require('../helpers');

const router = express.Router();
router.use(requireAuth);

router.get('/network-info', wrap(async (req, res) => {
  const port = Number(process.env.PORT) || 4000;
  const nets = os.networkInterfaces();
  const lan_urls = [];
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        lan_urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  res.json({ port, lan_urls });
}));

router.get('/', wrap(async (req, res) => {
  const org = await db.get('SELECT id, name, address, created_at FROM organizations LIMIT 1');
  res.json({ organization: org });
}));

router.put('/', requireRole('admin'), wrap(async (req, res) => {
  const { name, address } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Organization name required' });
  const org = await db.get('SELECT id FROM organizations LIMIT 1');
  await db.run(
    'UPDATE organizations SET name = ?, address = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    String(name).trim(),
    address || '',
    org.id
  );
  audit(req.user.id, 'org.update', 'organization', org.id);
  res.json({ ok: true });
}));

module.exports = router;
