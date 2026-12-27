// Save as api/manage-menu.js. Existing schema; no additional session/password prompt for GET.
// IMPORTANT: GET userId is MVP-only identification, not production authentication.
import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const failure = (status, message) => Object.assign(new Error(message), { status });
function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !/^[0-9a-f]{128}$/i.test(hash || '')) return false;
  return crypto.timingSafeEqual(crypto.scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
}
function validateItem(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const price = String(body.price ?? '');
  if (!name || name.length > 100) throw failure(400, 'Item name must be 1-100 characters');
  if (!uuid(body.categoryId)) throw failure(400, 'Valid food category required');
  if (!/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(price)) throw failure(400, 'Price must be nonnegative with at most two decimal places');
  if (typeof body.isAvailable !== 'boolean') throw failure(400, 'Availability must be true or false');
  return { name, categoryId: body.categoryId, price: Number(price).toFixed(2), isAvailable: body.isAvailable };
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const userId = req.method === 'GET' ? req.query?.userId : body.userId;
  if (!uuid(userId)) return res.status(400).json({ ok: false, error: 'Invalid user ID' });
  let pool, db, inTransaction = false;
  try {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    db = await pool.connect();
    const { rows: accounts } = await db.query(`
      SELECT u.vendorid, u.passwordhash, r.roletype
      FROM users u JOIN userroles ur ON ur.userid = u.id JOIN roles r ON r.id = ur.roleid
      WHERE u.id = $1 AND u.active = TRUE AND r.roletype IN ('Vendor', 'Admin')`, [userId]);
    if (!accounts.length) throw failure(403, 'Vendor or admin user required');
    const isAdmin = accounts.some(a => a.roletype === 'Admin');
    const requestedVendorId = req.method === 'GET' ? req.query?.vendorId : body.vendorId;
    // Vendor users always use their own association. Admins may specify a shop later via Search.
    const vendorId = isAdmin && requestedVendorId ? requestedVendorId : accounts.find(a => a.roletype === 'Vendor')?.vendorid;
    if (!uuid(vendorId)) throw failure(400, 'Shop could not be identified');
    if (req.method !== 'GET' && !verifyPassword(body.currentPassword, accounts[0].passwordhash))
      throw failure(401, 'Current password is incorrect');
    const { rows: vendors } = await db.query('SELECT businessname FROM vendors WHERE id = $1', [vendorId]);
    if (!vendors.length) throw failure(404, 'Shop not found');
    if (req.method !== 'GET') {
      const item = validateItem(body);
      await db.query('BEGIN'); inTransaction = true;
      const { rows: cats } = await db.query('SELECT id FROM menucategories WHERE id = $1', [item.categoryId]);
      if (!cats.length) throw failure(400, 'Food category not found');
      if (req.method === 'POST') {
        await db.query(`INSERT INTO menuitems (id, vendorid, menucategoryid, itemname, price, isavailable)
          VALUES ($1, $2, $3, $4, $5, $6)`, [crypto.randomUUID(), vendorId, item.categoryId, item.name, item.price, item.isAvailable]);
      } else {
        if (!uuid(body.itemId)) throw failure(400, 'Invalid item ID');
        const updated = await db.query(`UPDATE menuitems SET menucategoryid = $1, itemname = $2, price = $3, isavailable = $4
          WHERE id = $5 AND vendorid = $6 RETURNING id`, [item.categoryId, item.name, item.price, item.isAvailable, body.itemId, vendorId]);
        if (!updated.rows.length) throw failure(404, 'Menu item not found for this shop');
      }
      await db.query('COMMIT'); inTransaction = false;
    }
    const { rows: categories } = await db.query('SELECT id, categoryname AS name FROM menucategories ORDER BY categoryname');
    const { rows: items } = await db.query(`
      SELECT mi.id, mi.itemname AS name, mi.menucategoryid AS "categoryId",
        mc.categoryname AS "categoryName", mi.price, mi.isavailable AS "isAvailable"
      FROM menuitems mi JOIN menucategories mc ON mc.id = mi.menucategoryid
      WHERE mi.vendorid = $1 ORDER BY mi.itemname, mi.id`, [vendorId]);
    return res.status(200).json({ ok: true, vendorName: vendors[0].businessname, categories,
      items: items.map(i => ({ ...i, price: Number(i.price) })) });
  } catch (error) {
    if (inTransaction && db) { try { await db.query('ROLLBACK'); } catch {} }
    console.error('Manage Menu API', { status: error.status, message: error.message });
    return res.status(error.status || 500).json({ ok: false, error: error.status ? error.message : 'Unable to manage menu' });
  } finally { if (db) db.release(); if (pool) await pool.end(); }
}
