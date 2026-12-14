const express = require('express'), mysql = require('mysql2/promise'), path = require('path');
const app = express();
app.use(express.json());
const pool = mysql.createPool({
  host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'gamegrid', connectionLimit: 10
});
let meta = { instanceId: 'local', az: 'local' };
async function loadMeta() {
  try {
    const h = { 'X-aws-ec2-metadata-token-ttl-seconds': '300' }, sig = () => AbortSignal.timeout(1500);
    const t = await (await fetch('http://169.254.169.254/latest/api/token', { method: 'PUT', headers: h, signal: sig() })).text();
    const get = async p => (await fetch('http://169.254.169.254/latest/meta-data/' + p, { headers: { 'X-aws-ec2-metadata-token': t }, signal: sig() })).text();
    meta = { instanceId: await get('instance-id'), az: await get('placement/availability-zone') };
  } catch (e) { console.log('metadata unavailable (not on EC2?)'); }
}
async function initDb() {
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY, total DECIMAL(10,2) NOT NULL, items JSON NOT NULL,
      instance_id VARCHAR(32), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
    console.log('database ready');
  } catch (e) { console.log('database not ready:', e.code || e.message); }
}
app.get('/health', (q, r) => r.send('ok'));
app.get('/health/db', async (q, r) => { try { await pool.query('SELECT 1'); r.send('db ok'); } catch (e) { r.status(503).send('db down'); } });
app.get('/api/info', (q, r) => r.json(meta));
app.get('/api/burn', (q, r) => { const end = Date.now() + 300; while (Date.now() < end) Math.sqrt(Math.random()); r.json(meta); });
app.post('/api/orders', async (q, r) => {
  const { items, total } = q.body || {};
  if (!Array.isArray(items) || !items.length || typeof total !== 'number' || total <= 0) return r.status(400).json({ error: 'bad order' });
  try {
    const [res] = await pool.query('INSERT INTO orders (total, items, instance_id) VALUES (?,?,?)', [total, JSON.stringify(items), meta.instanceId]);
    r.json({ id: res.insertId, instanceId: meta.instanceId });
  } catch (e) { console.log(e.message); r.status(503).json({ error: 'database unavailable' }); }
});
app.get('/api/orders', async (q, r) => {
  try { const [rows] = await pool.query('SELECT id, total, instance_id, created_at FROM orders ORDER BY id DESC LIMIT 10'); r.json(rows); }
  catch (e) { r.status(503).json({ error: 'database unavailable' }); }
});
app.use(express.static(path.join(__dirname, 'public')));
loadMeta().then(initDb).then(() => app.listen(process.env.PORT || 3000, () => console.log('GameGrid up on', meta.instanceId)));
