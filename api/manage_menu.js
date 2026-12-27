// api/manage-menu.js - CampusFoodLink Goal 5 menu management (existing schema)
import { Pool } from '@neondatabase/serverless';
import crypto from 'node:crypto';

const isUuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hex] = stored.split(':');
  if (!salt || !/^[0-9a-f]{128}$/i.test(hex || '')) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(actual, Buffer.from(hex, 'hex'));
}

async function authorizedVendor(db, userId, password, requestedVendorId) {
  const { rows } = await db.query(`
    SELECT u.vendorid, u.passwordhash, r.roletype
    FROM users u JOIN userroles ur ON ur.userid = u.id
    JOIN roles r ON r.id = ur.roleid
    WHERE u.id = $1 AND u.active = TRUE AND r.roletype IN ('Vendor', 'Admin')`, [userId]);
  if (!rows.length) throw fail(403, 'FORBIDDEN', 'Vendor or admin account required');
  if (!verifyPassword(password, rows[0].passwordhash)) throw fail(401, 'INVALID_CREDENTIALS', 'Valid credentials required');
  const admin = rows.some(r => r.roletype === 'Admin');
  const vendorId = admin && requestedVendorId ? requestedVendorId : rows.find(r => r.roletype === 'Vendor')?.vendorid;
  if (!isUuid(vendorId)) throw fail(400, 'VENDOR_REQUIRED', 'A valid vendor is required');
  const { rows: vendors } = await db.query('SELECT id, businessname FROM vendors WHERE id = $1', [vendorId]);
  if (!vendors.length) throw fail(404, 'VENDOR_NOT_FOUND', 'Vendor not found');
  return { vendorId, vendorName: vendors[0].businessname, admin };
}

function itemInput(body, partial = false) {
  const data = {};
  if (!partial || Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100)
      throw fail(400, 'INVALID_NAME', 'Name must be 1-100 characters');
    data.name = body.name.trim();
  }
  if (!partial || Object.hasOwn(body, 'categoryId')) {
    if (!isUuid(body.categoryId)) throw fail(400, 'INVALID_CATEGORY', 'Valid food category required');
    data.categoryId = body.categoryId;
  }
  if (!partial || Object.hasOwn(body, 'price')) {
    const value = String(body.price ?? '');
    if (!/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(value))
      throw fail(400, 'INVALID_PRICE', 'Price must be nonnegative with at most two decimal places');
    data.price = Number(value).toFixed(2);
  }
  if (Object.hasOwn(body, 'isAvailable')) {
    if (typeof body.isAvailable !== 'boolean') throw fail(400, 'INVALID_AVAILABILITY', 'Availability must be boolean');
    data.isAvailable = body.isAvailable;
  } else if (!partial) data.isAvailable = true;
  if (partial && !Object.keys(data).length) throw fail(400, 'EMPTY_UPDATE', 'No editable fields supplied');
  return data;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Allow', 'GET, POST, PATCH');
  if (!['GET', 'POST', 'PATCH'].includes(req.method))
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const userId = req.method === 'GET' ? req.query?.userId : body.userId;
  const requestedVendorId = req.method === 'GET' ? req.query?.vendorId : body.vendorId;
  if (!isUuid(userId)) return res.status(400).json({ ok: false, error: 'Invalid userId' });
  if (requestedVendorId != null && !isUuid(requestedVendorId))
    return res.status(400).json({ ok: false, error: 'Invalid vendorId' });
  let pool, db, transaction = false;
  try {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    db = await pool.connect();
    const { vendorId, vendorName } = await authorizedVendor(db, userId, req.headers['x-vendor-password'], requestedVendorId);
    if (req.method === 'GET') {
      const { rows: categories } = await db.query('SELECT id, categoryname AS name FROM menucategories ORDER BY categoryname');
      const { rows: items } = await db.query(`
        SELECT mi.id, mi.itemname AS name, mi.price, mi.menucategoryid AS "categoryId",
               mc.categoryname AS "categoryName", mi.isavailable AS "isAvailable"
        FROM menuitems mi JOIN menucategories mc ON mc.id = mi.menucategoryid
        WHERE mi.vendorid = $1 ORDER BY mi.itemname`, [vendorId]);
      return res.status(200).json({ ok: true, vendorId, vendorName, categories,
        items: items.map(i => ({ ...i, price: Number(i.price) })) });
    }
    if (req.method === 'POST') {
      const data = itemInput(body);
      await db.query('BEGIN'); transaction = true;
      const { rows: category } = await db.query('SELECT id FROM menucategories WHERE id = $1', [data.categoryId]);
      if (!category.length) throw fail(400, 'CATEGORY_NOT_FOUND', 'Food category does not exist');
      const { rows } = await db.query(`INSERT INTO menuitems (id, vendorid, menucategoryid, itemname, price, isavailable)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [crypto.randomUUID(), vendorId, data.categoryId, data.name, data.price, data.isAvailable]);
      await db.query('COMMIT'); transaction = false;
      return res.status(201).json({ ok: true, id: rows[0].id });
    }
    if (!isUuid(body.itemId)) throw fail(400, 'INVALID_ITEM', 'Valid itemId required');
    const data = itemInput(body, true);
    await db.query('BEGIN'); transaction = true;
    const { rows: existing } = await db.query('SELECT * FROM menuitems WHERE id = $1 AND vendorid = $2 FOR UPDATE', [body.itemId, vendorId]);
    if (!existing.length) throw fail(404, 'ITEM_NOT_FOUND', 'Item not found for this vendor');
    if (data.categoryId) {
      const { rows } = await db.query('SELECT id FROM menucategories WHERE id = $1', [data.categoryId]);
      if (!rows.length) throw fail(400, 'CATEGORY_NOT_FOUND', 'Food category does not exist');
    }
    const old = existing[0];
    await db.query(`UPDATE menuitems SET itemname = $1, menucategoryid = $2, price = $3, isavailable = $4
      WHERE id = $5 AND vendorid = $6`,
      [data.name ?? old.itemname, data.categoryId ?? old.menucategoryid,
       data.price ?? old.price, data.isAvailable ?? old.isavailable, body.itemId, vendorId]);
    await db.query('COMMIT'); transaction = false;
    return res.status(200).json({ ok: true, id: body.itemId });
  } catch (err) {
    if (transaction && db) { try { await db.query('ROLLBACK'); } catch {} }
    console.error('Manage menu API:', { code: err.code, message: err.message });
    return res.status(err.status || 500).json({ ok: false, code: err.status ? err.code : 'MANAGE_MENU_ERROR',
      error: err.status ? err.message : 'Unable to manage menu' });
  } finally {
    if (db) db.release();
    if (pool) await pool.end();
  }
}
